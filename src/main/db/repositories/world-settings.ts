import { and, desc, eq, inArray } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import {
  characterSettings,
  characters,
  entityTags,
  eventSettings,
  events,
  revisions,
  settings,
  tags,
} from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  WorldSettingCreateInput,
  WorldSettingDto,
  WorldSettingUpdateInput,
} from '../../../shared/ipc.ts'
import { countWords, normalizeIds, normalizeTags, touchNovel } from './helpers.ts'
import { snapshotBeforeChange } from './revisions.ts'
import { getNovel } from './novels.ts'

type SettingRow = typeof settings.$inferSelect

async function assertCharactersBelong(db: AppDatabase, novelId: number, ids: number[]): Promise<void> {
  if (!ids.length) return
  const rows = await db
    .select({ id: characters.id })
    .from(characters)
    .where(and(eq(characters.novelId, novelId), inArray(characters.id, ids)))
  if (rows.length !== ids.length) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '关联的人物不存在或不属于当前小说')
  }
}

async function assertEventsBelong(db: AppDatabase, novelId: number, ids: number[]): Promise<void> {
  if (!ids.length) return
  const rows = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.novelId, novelId), inArray(events.id, ids)))
  if (rows.length !== ids.length) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '关联的事件不存在或不属于当前小说')
  }
}

export async function syncEntityTags(
  db: AppDatabase,
  novelId: number,
  entityType: 'setting' | 'character' | 'event',
  entityId: number,
  rawTags: string[],
): Promise<void> {
  await db
    .delete(entityTags)
    .where(and(eq(entityTags.entityType, entityType), eq(entityTags.entityId, entityId)))
  for (const name of normalizeTags(rawTags)) {
    let tag = (
      await db
        .select()
        .from(tags)
        .where(and(eq(tags.novelId, novelId), eq(tags.name, name)))
        .limit(1)
    )[0]
    if (!tag) {
      tag = (await db.insert(tags).values({ novelId, name }).returning())[0]!
    }
    await db.insert(entityTags).values({ novelId, tagId: tag.id, entityType, entityId })
  }
}

async function syncSettingCharacters(db: AppDatabase, settingId: number, novelId: number, ids: number[]) {
  await db.delete(characterSettings).where(eq(characterSettings.settingId, settingId))
  for (const characterId of normalizeIds(ids)) {
    await db.insert(characterSettings).values({ characterId, settingId, novelId })
  }
}

async function syncSettingEvents(db: AppDatabase, settingId: number, novelId: number, ids: number[]) {
  await db.delete(eventSettings).where(eq(eventSettings.settingId, settingId))
  for (const eventId of normalizeIds(ids)) {
    await db.insert(eventSettings).values({ eventId, settingId, novelId })
  }
}

export async function listWorldSettings(db: AppDatabase, novelId: number): Promise<WorldSettingDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.novelId, novelId))
    .orderBy(desc(settings.updatedAt), desc(settings.id))

  const characterLinks = await db
    .select({ settingId: characterSettings.settingId, characterId: characterSettings.characterId })
    .from(characterSettings)
    .where(eq(characterSettings.novelId, novelId))
  const eventLinks = await db
    .select({ settingId: eventSettings.settingId, eventId: eventSettings.eventId })
    .from(eventSettings)
    .where(eq(eventSettings.novelId, novelId))
  const tagRows = await db
    .select({ entityId: entityTags.entityId, name: tags.name })
    .from(entityTags)
    .innerJoin(tags, eq(entityTags.tagId, tags.id))
    .where(and(eq(entityTags.novelId, novelId), eq(entityTags.entityType, 'setting')))

  const characterMap = new Map<number, number[]>()
  for (const link of characterLinks) {
    const list = characterMap.get(link.settingId) ?? []
    list.push(link.characterId)
    characterMap.set(link.settingId, list)
  }
  const eventMap = new Map<number, number[]>()
  for (const link of eventLinks) {
    const list = eventMap.get(link.settingId) ?? []
    list.push(link.eventId)
    eventMap.set(link.settingId, list)
  }
  const tagMap = new Map<number, string[]>()
  for (const row of tagRows) {
    const list = tagMap.get(row.entityId) ?? []
    list.push(row.name)
    tagMap.set(row.entityId, list)
  }

  return rows.map((row: SettingRow) => ({
    id: row.id,
    novelId: row.novelId,
    category: row.category,
    name: row.name,
    summary: row.summary,
    content: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    characterIds: characterMap.get(row.id) ?? [],
    eventIds: eventMap.get(row.id) ?? [],
    tags: tagMap.get(row.id) ?? [],
  }))
}

async function getSettingRow(db: AppDatabase, id: number): Promise<SettingRow> {
  const rows = await db.select().from(settings).where(eq(settings.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `世界设定不存在（id=${id}）`)
  return rows[0]
}

async function getSettingDto(db: AppDatabase, id: number): Promise<WorldSettingDto> {
  const row = await getSettingRow(db, id)
  const list = await listWorldSettings(db, row.novelId)
  const dto = list.find((item) => item.id === id)
  if (!dto) throw new IpcError(IpcErrorCode.NotFound, `世界设定不存在（id=${id}）`)
  return dto
}

export async function createWorldSetting(
  db: AppDatabase,
  input: WorldSettingCreateInput,
): Promise<WorldSettingDto> {
  await getNovel(db, input.novelId)
  const characterIds = normalizeIds(input.characterIds)
  const eventIds = normalizeIds(input.eventIds)
  await assertCharactersBelong(db, input.novelId, characterIds)
  await assertEventsBelong(db, input.novelId, eventIds)

  const now = Date.now()
  const inserted = await db
    .insert(settings)
    .values({
      novelId: input.novelId,
      category: input.category,
      name: input.name,
      summary: input.summary ?? '',
      content: input.content ?? '',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  const id = inserted[0]!.id
  await syncSettingCharacters(db, id, input.novelId, characterIds)
  await syncSettingEvents(db, id, input.novelId, eventIds)
  await syncEntityTags(db, input.novelId, 'setting', id, input.tags ?? [])
  await touchNovel(db, input.novelId, now)
  return getSettingDto(db, id)
}

export async function updateWorldSetting(
  db: AppDatabase,
  input: WorldSettingUpdateInput,
): Promise<WorldSettingDto> {
  const current = await getSettingRow(db, input.id)
  const characterIds = input.characterIds === undefined ? null : normalizeIds(input.characterIds)
  const eventIds = input.eventIds === undefined ? null : normalizeIds(input.eventIds)
  if (characterIds) await assertCharactersBelong(db, current.novelId, characterIds)
  if (eventIds) await assertEventsBelong(db, current.novelId, eventIds)

  const now = Date.now()
  if (input.content !== undefined && input.content !== current.content) {
    await snapshotBeforeChange(
      db,
      current.novelId,
      'setting',
      current.id,
      current.content,
      countWords(current.content),
    )
  }

  const patch: Partial<typeof settings.$inferInsert> = { updatedAt: now }
  if (input.category !== undefined) patch.category = input.category
  if (input.name !== undefined) patch.name = input.name
  if (input.summary !== undefined) patch.summary = input.summary
  if (input.content !== undefined) patch.content = input.content
  await db.update(settings).set(patch).where(eq(settings.id, input.id))

  if (characterIds) await syncSettingCharacters(db, current.id, current.novelId, characterIds)
  if (eventIds) await syncSettingEvents(db, current.id, current.novelId, eventIds)
  if (input.tags !== undefined) {
    await syncEntityTags(db, current.novelId, 'setting', current.id, input.tags)
  }
  await touchNovel(db, current.novelId, now)
  return getSettingDto(db, input.id)
}

export async function deleteWorldSetting(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getSettingRow(db, id)
  await db
    .delete(revisions)
    .where(and(eq(revisions.entityType, 'setting'), eq(revisions.entityId, id)))
  await db
    .delete(entityTags)
    .where(and(eq(entityTags.entityType, 'setting'), eq(entityTags.entityId, id)))
  await db.delete(settings).where(eq(settings.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}
