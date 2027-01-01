import { and, desc, eq } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { characters, relationships } from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  RelationshipCreateInput,
  RelationshipDto,
  RelationshipUpdateInput,
} from '../../../shared/ipc.ts'
import { touchNovel } from './helpers.ts'
import { getNovel } from './novels.ts'

type RelationshipRow = typeof relationships.$inferSelect

function toDto(row: RelationshipRow): RelationshipDto {
  return {
    id: row.id,
    novelId: row.novelId,
    sourceId: row.sourceId,
    targetId: row.targetId,
    type: row.type,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function getRow(db: AppDatabase, id: number): Promise<RelationshipRow> {
  const rows = await db.select().from(relationships).where(eq(relationships.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `人物关系不存在（id=${id}）`)
  return rows[0]
}

async function assertCharactersBelong(db: AppDatabase, novelId: number, ids: number[]): Promise<void> {
  for (const id of ids) {
    const rows = await db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.id, id), eq(characters.novelId, novelId)))
      .limit(1)
    if (!rows[0]) {
      throw new IpcError(IpcErrorCode.ValidationFailed, '关系涉及的人物不存在或不属于当前小说')
    }
  }
}

async function assertNotDuplicate(
  db: AppDatabase,
  novelId: number,
  sourceId: number,
  targetId: number,
  type: string,
  excludeId?: number,
): Promise<void> {
  const rows = await db
    .select({ id: relationships.id })
    .from(relationships)
    .where(
      and(
        eq(relationships.novelId, novelId),
        eq(relationships.sourceId, sourceId),
        eq(relationships.targetId, targetId),
        eq(relationships.type, type),
      ),
    )
    .limit(1)
  if (rows[0] && rows[0].id !== excludeId) {
    throw new IpcError(IpcErrorCode.Conflict, '这两位人物之间已存在相同类型的关系')
  }
}

export async function listRelationships(db: AppDatabase, novelId: number): Promise<RelationshipDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(relationships)
    .where(eq(relationships.novelId, novelId))
    .orderBy(desc(relationships.updatedAt), desc(relationships.id))
  return rows.map(toDto)
}

export async function createRelationship(
  db: AppDatabase,
  input: RelationshipCreateInput,
): Promise<RelationshipDto> {
  await getNovel(db, input.novelId)
  if (input.sourceId === input.targetId) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '不能为人物建立与自己的关系')
  }
  await assertCharactersBelong(db, input.novelId, [input.sourceId, input.targetId])
  await assertNotDuplicate(db, input.novelId, input.sourceId, input.targetId, input.type)

  const now = Date.now()
  const inserted = await db
    .insert(relationships)
    .values({
      novelId: input.novelId,
      sourceId: input.sourceId,
      targetId: input.targetId,
      type: input.type,
      description: input.description ?? '',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  await touchNovel(db, input.novelId, now)
  return toDto(inserted[0]!)
}

export async function updateRelationship(
  db: AppDatabase,
  input: RelationshipUpdateInput,
): Promise<RelationshipDto> {
  const current = await getRow(db, input.id)
  const sourceId = input.sourceId ?? current.sourceId
  const targetId = input.targetId ?? current.targetId
  const type = input.type ?? current.type
  if (sourceId === targetId) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '不能为人物建立与自己的关系')
  }
  await assertCharactersBelong(db, current.novelId, [sourceId, targetId])
  await assertNotDuplicate(db, current.novelId, sourceId, targetId, type, current.id)

  const now = Date.now()
  const patch: Partial<typeof relationships.$inferInsert> = {
    sourceId,
    targetId,
    type,
    updatedAt: now,
  }
  if (input.description !== undefined) patch.description = input.description
  const updated = await db
    .update(relationships)
    .set(patch)
    .where(eq(relationships.id, input.id))
    .returning()
  await touchNovel(db, current.novelId, now)
  return toDto(updated[0]!)
}

export async function deleteRelationship(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getRow(db, id)
  await db.delete(relationships).where(eq(relationships.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}
