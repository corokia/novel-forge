import { and, asc, eq, isNull, desc } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { chapters, eventChapters, revisions, volumes } from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  ChapterCreateInput,
  ChapterDto,
  ChapterSummaryDto,
  ChapterUpdateInput,
  ReorderInput,
  VolumeCreateInput,
  VolumeDto,
  VolumeUpdateInput,
} from '../../../shared/ipc.ts'
import type { ChapterReorderInput } from '../../../shared/ipc.ts'
import { countWords, touchNovel } from './helpers.ts'
import { snapshotBeforeChange } from './revisions.ts'
import { getNovel } from './novels.ts'

const AUTO_SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000

// ============ 分卷 ============

function volumeToDto(row: typeof volumes.$inferSelect): VolumeDto {
  return {
    id: row.id,
    novelId: row.novelId,
    title: row.title,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function listVolumes(db: AppDatabase, novelId: number): Promise<VolumeDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(volumes)
    .where(eq(volumes.novelId, novelId))
    .orderBy(asc(volumes.sortOrder), asc(volumes.id))
  return rows.map(volumeToDto)
}

async function getVolumeRow(db: AppDatabase, id: number): Promise<typeof volumes.$inferSelect> {
  const rows = await db.select().from(volumes).where(eq(volumes.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `分卷不存在（id=${id}）`)
  return rows[0]
}

async function assertVolumeBelongs(db: AppDatabase, novelId: number, volumeId: number): Promise<void> {
  const rows = await db
    .select({ id: volumes.id })
    .from(volumes)
    .where(and(eq(volumes.id, volumeId), eq(volumes.novelId, novelId)))
    .limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.ValidationFailed, '目标分卷不存在或不属于当前小说')
}

export async function createVolume(db: AppDatabase, input: VolumeCreateInput): Promise<VolumeDto> {
  await getNovel(db, input.novelId)
  const existing = await db.select().from(volumes).where(eq(volumes.novelId, input.novelId))
  const nextOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1
  const now = Date.now()
  const inserted = await db
    .insert(volumes)
    .values({
      novelId: input.novelId,
      title: input.title,
      sortOrder: nextOrder,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  await touchNovel(db, input.novelId, now)
  return volumeToDto(inserted[0]!)
}

export async function updateVolume(db: AppDatabase, input: VolumeUpdateInput): Promise<VolumeDto> {
  const current = await getVolumeRow(db, input.id)
  const now = Date.now()
  const updated = await db
    .update(volumes)
    .set({ title: input.title, updatedAt: now })
    .where(eq(volumes.id, input.id))
    .returning()
  await touchNovel(db, current.novelId, now)
  return volumeToDto(updated[0]!)
}

export async function deleteVolume(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getVolumeRow(db, id)
  // chapters.volume_id 外键为 ON DELETE SET NULL：分卷删除后章节保留为“未分卷”。
  await db.delete(volumes).where(eq(volumes.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}

export async function reorderVolumes(db: AppDatabase, input: ReorderInput): Promise<{ id: number }> {
  await getNovel(db, input.id)
  const rows = await db.select().from(volumes).where(eq(volumes.novelId, input.id))
  const existingIds = new Set(rows.map((row) => row.id))
  const incomingIds = new Set(input.orderedIds)
  if (
    existingIds.size !== incomingIds.size ||
    input.orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '分卷排序列表与当前数据不一致，请刷新后重试')
  }
  const now = Date.now()
  for (let index = 0; index < input.orderedIds.length; index++) {
    await db
      .update(volumes)
      .set({ sortOrder: index, updatedAt: now })
      .where(eq(volumes.id, input.orderedIds[index]!))
  }
  await touchNovel(db, input.id, now)
  return { id: input.id }
}

// ============ 章节 ============

function chapterToSummary(row: typeof chapters.$inferSelect): ChapterSummaryDto {
  return {
    id: row.id,
    novelId: row.novelId,
    volumeId: row.volumeId,
    title: row.title,
    wordCount: row.wordCount,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function chapterToDto(row: typeof chapters.$inferSelect): ChapterDto {
  return { ...chapterToSummary(row), content: row.content }
}

export async function listChapters(db: AppDatabase, novelId: number): Promise<ChapterSummaryDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.novelId, novelId))
    .orderBy(asc(chapters.sortOrder), asc(chapters.id))
  return rows.map(chapterToSummary)
}

async function getChapterRow(db: AppDatabase, id: number): Promise<typeof chapters.$inferSelect> {
  const rows = await db.select().from(chapters).where(eq(chapters.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `章节不存在（id=${id}）`)
  return rows[0]
}

export async function getChapter(db: AppDatabase, id: number): Promise<ChapterDto> {
  return chapterToDto(await getChapterRow(db, id))
}

async function nextChapterOrder(
  db: AppDatabase,
  novelId: number,
  volumeId: number | null,
): Promise<number> {
  const scope = volumeId === null ? isNull(chapters.volumeId) : eq(chapters.volumeId, volumeId)
  const rows = await db
    .select({ sortOrder: chapters.sortOrder })
    .from(chapters)
    .where(and(eq(chapters.novelId, novelId), scope))
  return rows.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1
}

export async function createChapter(
  db: AppDatabase,
  input: ChapterCreateInput,
): Promise<ChapterDto> {
  await getNovel(db, input.novelId)
  const volumeId = input.volumeId ?? null
  if (volumeId !== null) await assertVolumeBelongs(db, input.novelId, volumeId)
  const content = input.content ?? ''
  const now = Date.now()
  const inserted = await db
    .insert(chapters)
    .values({
      novelId: input.novelId,
      volumeId,
      title: input.title,
      content,
      wordCount: countWords(content),
      sortOrder: await nextChapterOrder(db, input.novelId, volumeId),
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  await touchNovel(db, input.novelId, now)
  return chapterToDto(inserted[0]!)
}

export async function updateChapter(
  db: AppDatabase,
  input: ChapterUpdateInput,
): Promise<ChapterDto> {
  const current = await getChapterRow(db, input.id)
  const now = Date.now()
  const patch: Partial<typeof chapters.$inferInsert> = { updatedAt: now }

  if (input.title !== undefined) patch.title = input.title

  let contentChanged = false
  if (input.content !== undefined && input.content !== current.content) {
    contentChanged = true
    patch.content = input.content
    patch.wordCount = countWords(input.content)
    // 自动保存时最多每 10 分钟保留一个自动快照；手动“保存版本”走 revisions:create。
    await snapshotBeforeChange(
      db,
      current.novelId,
      'chapter',
      current.id,
      current.content,
      current.wordCount,
      AUTO_SNAPSHOT_INTERVAL_MS,
    )
  }

  if (input.volumeId !== undefined && input.volumeId !== current.volumeId) {
    if (input.volumeId !== null) await assertVolumeBelongs(db, current.novelId, input.volumeId)
    patch.volumeId = input.volumeId
    patch.sortOrder = await nextChapterOrder(db, current.novelId, input.volumeId)
  }

  const updated = await db.update(chapters).set(patch).where(eq(chapters.id, input.id)).returning()
  await touchNovel(db, current.novelId, now)
  void contentChanged
  return chapterToDto(updated[0]!)
}

export async function deleteChapter(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getChapterRow(db, id)
  await db
    .delete(revisions)
    .where(and(eq(revisions.entityType, 'chapter'), eq(revisions.entityId, id)))
  await db.delete(eventChapters).where(eq(eventChapters.chapterId, id))
  await db.delete(chapters).where(eq(chapters.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}

export async function reorderChapters(
  db: AppDatabase,
  input: ChapterReorderInput,
): Promise<{ novelId: number }> {
  await getNovel(db, input.id)
  if (input.volumeId !== null) await assertVolumeBelongs(db, input.id, input.volumeId)
  const scope = input.volumeId === null ? isNull(chapters.volumeId) : eq(chapters.volumeId, input.volumeId)
  const rows = await db
    .select({ id: chapters.id })
    .from(chapters)
    .where(and(eq(chapters.novelId, input.id), scope))
  const existingIds = new Set(rows.map((row) => row.id))
  const incomingIds = new Set(input.orderedIds)
  if (
    existingIds.size !== incomingIds.size ||
    input.orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '章节排序列表与当前数据不一致，请刷新后重试')
  }
  const now = Date.now()
  for (let index = 0; index < input.orderedIds.length; index++) {
    await db
      .update(chapters)
      .set({ sortOrder: index, updatedAt: now })
      .where(eq(chapters.id, input.orderedIds[index]!))
  }
  await touchNovel(db, input.id, now)
  return { novelId: input.id }
}

/** 最近编辑的章节（供概览使用走 listChapters 后前端排序即可，此函数保留给其它后端调用）。 */
export async function recentChapters(db: AppDatabase, novelId: number, limit = 5): Promise<ChapterSummaryDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(chapters)
    .where(eq(chapters.novelId, novelId))
    .orderBy(desc(chapters.updatedAt))
    .limit(limit)
  return rows.map(chapterToSummary)
}
