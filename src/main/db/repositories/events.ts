import { and, asc, eq, inArray } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import {
  chapters,
  characters,
  entityTags,
  eventChapters,
  eventCharacters,
  eventSettings,
  events,
  settings,
  tags,
} from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  EventCreateInput,
  EventDto,
  EventUpdateInput,
} from '../../../shared/ipc.ts'
import { normalizeIds, touchNovel } from './helpers.ts'
import { syncEntityTags } from './world-settings.ts'
import { getNovel } from './novels.ts'

type EventRow = typeof events.$inferSelect

async function assertOwned(
  db: AppDatabase,
  table: typeof characters | typeof settings | typeof chapters,
  novelId: number,
  ids: number[],
  label: string,
): Promise<void> {
  if (!ids.length) return
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.novelId, novelId), inArray(table.id, ids)))
  if (rows.length !== ids.length) {
    throw new IpcError(IpcErrorCode.ValidationFailed, `关联的${label}不存在或不属于当前小说`)
  }
}

async function syncEventCharacters(db: AppDatabase, eventId: number, novelId: number, ids: number[]) {
  await db.delete(eventCharacters).where(eq(eventCharacters.eventId, eventId))
  for (const characterId of normalizeIds(ids)) {
    await db.insert(eventCharacters).values({ eventId, characterId, novelId })
  }
}

async function syncEventSettings(db: AppDatabase, eventId: number, novelId: number, ids: number[]) {
  await db.delete(eventSettings).where(eq(eventSettings.eventId, eventId))
  for (const settingId of normalizeIds(ids)) {
    await db.insert(eventSettings).values({ eventId, settingId, novelId })
  }
}

async function syncEventChapters(db: AppDatabase, eventId: number, novelId: number, ids: number[]) {
  await db.delete(eventChapters).where(eq(eventChapters.eventId, eventId))
  for (const chapterId of normalizeIds(ids)) {
    await db.insert(eventChapters).values({ eventId, chapterId, novelId })
  }
}

export async function listEvents(db: AppDatabase, novelId: number): Promise<EventDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(events)
    .where(eq(events.novelId, novelId))
    .orderBy(asc(events.timeOrder), asc(events.id))

  const characterLinks = await db
    .select({ eventId: eventCharacters.eventId, characterId: eventCharacters.characterId })
    .from(eventCharacters)
    .where(eq(eventCharacters.novelId, novelId))
  const settingLinks = await db
    .select({ eventId: eventSettings.eventId, settingId: eventSettings.settingId })
    .from(eventSettings)
    .where(eq(eventSettings.novelId, novelId))
  const chapterLinks = await db
    .select({ eventId: eventChapters.eventId, chapterId: eventChapters.chapterId })
    .from(eventChapters)
    .where(eq(eventChapters.novelId, novelId))
  const tagRows = await db
    .select({ entityId: entityTags.entityId, name: tags.name })
    .from(entityTags)
    .innerJoin(tags, eq(entityTags.tagId, tags.id))
    .where(and(eq(entityTags.novelId, novelId), eq(entityTags.entityType, 'event')))

  const characterMap = new Map<number, number[]>()
  for (const link of characterLinks) {
    const list = characterMap.get(link.eventId) ?? []
    list.push(link.characterId)
    characterMap.set(link.eventId, list)
  }
  const settingMap = new Map<number, number[]>()
  for (const link of settingLinks) {
    const list = settingMap.get(link.eventId) ?? []
    list.push(link.settingId)
    settingMap.set(link.eventId, list)
  }
  const chapterMap = new Map<number, number[]>()
  for (const link of chapterLinks) {
    const list = chapterMap.get(link.eventId) ?? []
    list.push(link.chapterId)
    chapterMap.set(link.eventId, list)
  }
  const tagMap = new Map<number, string[]>()
  for (const row of tagRows) {
    const list = tagMap.get(row.entityId) ?? []
    list.push(row.name)
    tagMap.set(row.entityId, list)
  }

  return rows.map((row: EventRow) => ({
    id: row.id,
    novelId: row.novelId,
    name: row.name,
    storyTime: row.storyTime,
    timeOrder: row.timeOrder,
    location: row.location,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    characterIds: characterMap.get(row.id) ?? [],
    settingIds: settingMap.get(row.id) ?? [],
    chapterIds: chapterMap.get(row.id) ?? [],
    tags: tagMap.get(row.id) ?? [],
  }))
}

async function getEventRow(db: AppDatabase, id: number): Promise<EventRow> {
  const rows = await db.select().from(events).where(eq(events.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `剧情事件不存在（id=${id}）`)
  return rows[0]
}

async function getEventDto(db: AppDatabase, id: number): Promise<EventDto> {
  const row = await getEventRow(db, id)
  const list = await listEvents(db, row.novelId)
  const dto = list.find((item) => item.id === id)
  if (!dto) throw new IpcError(IpcErrorCode.NotFound, `剧情事件不存在（id=${id}）`)
  return dto
}

export async function createEvent(db: AppDatabase, input: EventCreateInput): Promise<EventDto> {
  await getNovel(db, input.novelId)
  const characterIds = normalizeIds(input.characterIds)
  const settingIds = normalizeIds(input.settingIds)
  const chapterIds = normalizeIds(input.chapterIds)
  await assertOwned(db, characters, input.novelId, characterIds, '人物')
  await assertOwned(db, settings, input.novelId, settingIds, '世界设定')
  await assertOwned(db, chapters, input.novelId, chapterIds, '章节')

  const now = Date.now()
  const inserted = await db
    .insert(events)
    .values({
      novelId: input.novelId,
      name: input.name,
      storyTime: input.storyTime ?? '',
      timeOrder: input.timeOrder ?? 0,
      location: input.location ?? '',
      description: input.description ?? '',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  const id = inserted[0]!.id
  await syncEventCharacters(db, id, input.novelId, characterIds)
  await syncEventSettings(db, id, input.novelId, settingIds)
  await syncEventChapters(db, id, input.novelId, chapterIds)
  await syncEntityTags(db, input.novelId, 'event', id, input.tags ?? [])
  await touchNovel(db, input.novelId, now)
  return getEventDto(db, id)
}

export async function updateEvent(db: AppDatabase, input: EventUpdateInput): Promise<EventDto> {
  const current = await getEventRow(db, input.id)
  const characterIds = input.characterIds === undefined ? null : normalizeIds(input.characterIds)
  const settingIds = input.settingIds === undefined ? null : normalizeIds(input.settingIds)
  const chapterIds = input.chapterIds === undefined ? null : normalizeIds(input.chapterIds)
  if (characterIds) await assertOwned(db, characters, current.novelId, characterIds, '人物')
  if (settingIds) await assertOwned(db, settings, current.novelId, settingIds, '世界设定')
  if (chapterIds) await assertOwned(db, chapters, current.novelId, chapterIds, '章节')

  const now = Date.now()
  const patch: Partial<typeof events.$inferInsert> = { updatedAt: now }
  if (input.name !== undefined) patch.name = input.name
  if (input.storyTime !== undefined) patch.storyTime = input.storyTime
  if (input.timeOrder !== undefined) patch.timeOrder = input.timeOrder
  if (input.location !== undefined) patch.location = input.location
  if (input.description !== undefined) patch.description = input.description
  await db.update(events).set(patch).where(eq(events.id, input.id))

  if (characterIds) await syncEventCharacters(db, current.id, current.novelId, characterIds)
  if (settingIds) await syncEventSettings(db, current.id, current.novelId, settingIds)
  if (chapterIds) await syncEventChapters(db, current.id, current.novelId, chapterIds)
  if (input.tags !== undefined) {
    await syncEntityTags(db, current.novelId, 'event', current.id, input.tags)
  }
  await touchNovel(db, current.novelId, now)
  return getEventDto(db, input.id)
}

export async function deleteEvent(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getEventRow(db, id)
  await db
    .delete(entityTags)
    .where(and(eq(entityTags.entityType, 'event'), eq(entityTags.entityId, id)))
  await db.delete(events).where(eq(events.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}
