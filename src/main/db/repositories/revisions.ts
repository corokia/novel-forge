import { and, desc, eq } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { chapters, revisions, settings } from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  RevisionCreateInput,
  RevisionCreateResult,
  RevisionDto,
  RevisionEntityType,
  RevisionListInput,
  RevisionRestoreResult,
} from '../../../shared/ipc.ts'
import { countWords, touchNovel } from './helpers.ts'

type RevisionRow = typeof revisions.$inferSelect

function toDto(row: RevisionRow): RevisionDto {
  return {
    id: row.id,
    novelId: row.novelId,
    entityType: row.entityType as RevisionEntityType,
    entityId: row.entityId,
    content: row.content,
    wordCount: row.wordCount,
    createdAt: row.createdAt,
  }
}

async function getCurrentEntity(
  db: AppDatabase,
  entityType: RevisionEntityType,
  entityId: number,
): Promise<{ novelId: number; content: string; wordCount: number }> {
  if (entityType === 'chapter') {
    const rows = await db.select().from(chapters).where(eq(chapters.id, entityId)).limit(1)
    if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `章节不存在（id=${entityId}）`)
    return { novelId: rows[0].novelId, content: rows[0].content, wordCount: rows[0].wordCount }
  }
  const rows = await db.select().from(settings).where(eq(settings.id, entityId)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `世界设定不存在（id=${entityId}）`)
  return { novelId: rows[0].novelId, content: rows[0].content, wordCount: countWords(rows[0].content) }
}

async function latestRevision(
  db: AppDatabase,
  entityType: RevisionEntityType,
  entityId: number,
): Promise<RevisionRow | null> {
  const rows = await db
    .select()
    .from(revisions)
    .where(and(eq(revisions.entityType, entityType), eq(revisions.entityId, entityId)))
    .orderBy(desc(revisions.createdAt), desc(revisions.id))
    .limit(1)
  return rows[0] ?? null
}

/**
 * 在覆盖正文之前保存旧内容的快照。
 * minIntervalMs 用于自动保存场景，避免高频产生大量版本；手动保存不受限制。
 */
export async function snapshotBeforeChange(
  db: AppDatabase,
  novelId: number,
  entityType: RevisionEntityType,
  entityId: number,
  previousContent: string,
  previousWordCount: number,
  minIntervalMs = 0,
): Promise<void> {
  if (!previousContent.trim()) return
  const now = Date.now()
  const latest = await latestRevision(db, entityType, entityId)
  if (latest && latest.content === previousContent) return
  if (minIntervalMs > 0 && latest && now - latest.createdAt < minIntervalMs) return
  await db.insert(revisions).values({
    novelId,
    entityType,
    entityId,
    content: previousContent,
    wordCount: previousWordCount,
    createdAt: now,
  })
}

export async function listRevisions(db: AppDatabase, input: RevisionListInput): Promise<RevisionDto[]> {
  await getCurrentEntity(db, input.entityType, input.entityId)
  const rows = await db
    .select()
    .from(revisions)
    .where(
      and(
        eq(revisions.entityType, input.entityType),
        eq(revisions.entityId, input.entityId),
      ),
    )
    .orderBy(desc(revisions.createdAt), desc(revisions.id))
  return rows.map(toDto)
}

export async function createRevision(
  db: AppDatabase,
  input: RevisionCreateInput,
): Promise<RevisionCreateResult> {
  const entity = await getCurrentEntity(db, input.entityType, input.entityId)
  if (entity.novelId !== input.novelId) {
    throw new IpcError(IpcErrorCode.NotFound, '目标内容不属于当前小说')
  }
  if (!entity.content.trim()) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '当前内容为空，无需保存版本')
  }
  const latest = await latestRevision(db, input.entityType, input.entityId)
  if (latest && latest.content === entity.content) {
    return { created: false, revision: toDto(latest) }
  }
  const now = Date.now()
  const wordCount = input.entityType === 'chapter' ? entity.wordCount : countWords(entity.content)
  const inserted = await db
    .insert(revisions)
    .values({
      novelId: input.novelId,
      entityType: input.entityType,
      entityId: input.entityId,
      content: entity.content,
      wordCount,
      createdAt: now,
    })
    .returning()
  return { created: true, revision: toDto(inserted[0]!) }
}

export async function restoreRevision(db: AppDatabase, id: number): Promise<RevisionRestoreResult> {
  const rows = await db.select().from(revisions).where(eq(revisions.id, id)).limit(1)
  const revision = rows[0]
  if (!revision) throw new IpcError(IpcErrorCode.NotFound, `历史版本不存在（id=${id}）`)

  const entityType = revision.entityType as RevisionEntityType
  if (entityType !== 'chapter' && entityType !== 'setting') {
    throw new IpcError(IpcErrorCode.ValidationFailed, '未知的历史版本类型')
  }
  const entity = await getCurrentEntity(db, entityType, revision.entityId)
  if (entity.content === revision.content) {
    throw new IpcError(IpcErrorCode.Conflict, '当前内容已经与该版本一致')
  }

  const now = Date.now()
  // 恢复前先保存当前内容，避免误操作导致丢失
  await snapshotBeforeChange(
    db,
    entity.novelId,
    entityType,
    revision.entityId,
    entity.content,
    entity.wordCount,
  )

  const wordCount =
    entityType === 'chapter' ? countWords(revision.content) : countWords(revision.content)
  if (entityType === 'chapter') {
    await db
      .update(chapters)
      .set({ content: revision.content, wordCount, updatedAt: now })
      .where(eq(chapters.id, revision.entityId))
  } else {
    await db
      .update(settings)
      .set({ content: revision.content, updatedAt: now })
      .where(eq(settings.id, revision.entityId))
  }
  await touchNovel(db, entity.novelId, now)
  return { entityType, entityId: revision.entityId }
}
