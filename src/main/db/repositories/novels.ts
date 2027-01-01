import { desc, eq } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { novels } from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type { NovelCreateInput, NovelDto, NovelStatus, NovelUpdateInput } from '../../../shared/ipc.ts'

type NovelRow = typeof novels.$inferSelect

function toDto(row: NovelRow): NovelDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    genre: row.genre,
    status: row.status as NovelStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function listNovels(db: AppDatabase): Promise<NovelDto[]> {
  const rows = await db.select().from(novels).orderBy(desc(novels.updatedAt))
  return rows.map(toDto)
}

export async function getNovel(db: AppDatabase, id: number): Promise<NovelDto> {
  const row = await db.select().from(novels).where(eq(novels.id, id)).limit(1)
  if (!row[0]) {
    throw new IpcError(IpcErrorCode.NotFound, `小说不存在（id=${id}）`)
  }
  return toDto(row[0])
}

export async function createNovel(db: AppDatabase, input: NovelCreateInput): Promise<NovelDto> {
  const now = Date.now()
  const inserted = await db
    .insert(novels)
    .values({
      title: input.title,
      description: input.description ?? '',
      genre: input.genre ?? '',
      status: input.status ?? 'planning',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  return toDto(inserted[0]!)
}

export async function updateNovel(db: AppDatabase, input: NovelUpdateInput): Promise<NovelDto> {
  await getNovel(db, input.id)

  const patch: Partial<typeof novels.$inferInsert> = { updatedAt: Date.now() }
  if (input.title !== undefined) patch.title = input.title
  if (input.description !== undefined) patch.description = input.description
  if (input.genre !== undefined) patch.genre = input.genre
  if (input.status !== undefined) patch.status = input.status

  const updated = await db.update(novels).set(patch).where(eq(novels.id, input.id)).returning()
  return toDto(updated[0]!)
}

export async function deleteNovel(db: AppDatabase, id: number): Promise<{ id: number }> {
  await getNovel(db, id)
  // 外键级联会同时清理该书的世界设定、人物、事件、卷章等全部关联数据。
  await db.delete(novels).where(eq(novels.id, id))
  return { id }
}
