import { and, desc, eq, inArray } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import {
  characterSettings,
  characters,
  entityTags,
  eventCharacters,
  settings,
  tags,
} from '../schema.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type {
  CharacterCreateInput,
  CharacterDto,
  CharacterState,
  CharacterUpdateInput,
} from '../../../shared/ipc.ts'
import { normalizeIds, touchNovel } from './helpers.ts'
import { syncEntityTags } from './world-settings.ts'
import { getNovel } from './novels.ts'

type CharacterRow = typeof characters.$inferSelect

async function assertSettingsBelong(db: AppDatabase, novelId: number, ids: number[]): Promise<void> {
  if (!ids.length) return
  const rows = await db
    .select({ id: settings.id })
    .from(settings)
    .where(and(eq(settings.novelId, novelId), inArray(settings.id, ids)))
  if (rows.length !== ids.length) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '关联的世界设定不存在或不属于当前小说')
  }
}

async function syncCharacterSettings(
  db: AppDatabase,
  characterId: number,
  novelId: number,
  ids: number[],
): Promise<void> {
  await db.delete(characterSettings).where(eq(characterSettings.characterId, characterId))
  for (const settingId of normalizeIds(ids)) {
    await db.insert(characterSettings).values({ characterId, settingId, novelId })
  }
}

export async function listCharacters(db: AppDatabase, novelId: number): Promise<CharacterDto[]> {
  await getNovel(db, novelId)
  const rows = await db
    .select()
    .from(characters)
    .where(eq(characters.novelId, novelId))
    .orderBy(desc(characters.updatedAt), desc(characters.id))

  const settingLinks = await db
    .select({ characterId: characterSettings.characterId, settingId: characterSettings.settingId })
    .from(characterSettings)
    .where(eq(characterSettings.novelId, novelId))
  const eventLinks = await db
    .select({ characterId: eventCharacters.characterId, eventId: eventCharacters.eventId })
    .from(eventCharacters)
    .where(eq(eventCharacters.novelId, novelId))
  const tagRows = await db
    .select({ entityId: entityTags.entityId, name: tags.name })
    .from(entityTags)
    .innerJoin(tags, eq(entityTags.tagId, tags.id))
    .where(and(eq(entityTags.novelId, novelId), eq(entityTags.entityType, 'character')))

  const settingMap = new Map<number, number[]>()
  for (const link of settingLinks) {
    const list = settingMap.get(link.characterId) ?? []
    list.push(link.settingId)
    settingMap.set(link.characterId, list)
  }
  const eventMap = new Map<number, number[]>()
  for (const link of eventLinks) {
    const list = eventMap.get(link.characterId) ?? []
    list.push(link.eventId)
    eventMap.set(link.characterId, list)
  }
  const tagMap = new Map<number, string[]>()
  for (const row of tagRows) {
    const list = tagMap.get(row.entityId) ?? []
    list.push(row.name)
    tagMap.set(row.entityId, list)
  }

  return rows.map((row: CharacterRow) => ({
    id: row.id,
    novelId: row.novelId,
    name: row.name,
    aliases: row.aliases,
    gender: row.gender,
    age: row.age,
    identity: row.identity,
    faction: row.faction,
    appearance: row.appearance,
    personality: row.personality,
    background: row.background,
    abilities: row.abilities,
    possessions: row.possessions,
    currentState: row.currentState as CharacterState,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    settingIds: settingMap.get(row.id) ?? [],
    eventIds: eventMap.get(row.id) ?? [],
    tags: tagMap.get(row.id) ?? [],
  }))
}

async function getCharacterRow(db: AppDatabase, id: number): Promise<CharacterRow> {
  const rows = await db.select().from(characters).where(eq(characters.id, id)).limit(1)
  if (!rows[0]) throw new IpcError(IpcErrorCode.NotFound, `人物不存在（id=${id}）`)
  return rows[0]
}

async function getCharacterDto(db: AppDatabase, id: number): Promise<CharacterDto> {
  const row = await getCharacterRow(db, id)
  const list = await listCharacters(db, row.novelId)
  const dto = list.find((item) => item.id === id)
  if (!dto) throw new IpcError(IpcErrorCode.NotFound, `人物不存在（id=${id}）`)
  return dto
}

export async function createCharacter(
  db: AppDatabase,
  input: CharacterCreateInput,
): Promise<CharacterDto> {
  await getNovel(db, input.novelId)
  const settingIds = normalizeIds(input.settingIds)
  await assertSettingsBelong(db, input.novelId, settingIds)

  const now = Date.now()
  const inserted = await db
    .insert(characters)
    .values({
      novelId: input.novelId,
      name: input.name,
      aliases: input.aliases ?? '',
      gender: input.gender ?? '',
      age: input.age ?? '',
      identity: input.identity ?? '',
      faction: input.faction ?? '',
      appearance: input.appearance ?? '',
      personality: input.personality ?? '',
      background: input.background ?? '',
      abilities: input.abilities ?? '',
      possessions: input.possessions ?? '',
      currentState: input.currentState ?? '正常',
      notes: input.notes ?? '',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  const id = inserted[0]!.id
  await syncCharacterSettings(db, id, input.novelId, settingIds)
  await syncEntityTags(db, input.novelId, 'character', id, input.tags ?? [])
  await touchNovel(db, input.novelId, now)
  return getCharacterDto(db, id)
}

export async function updateCharacter(
  db: AppDatabase,
  input: CharacterUpdateInput,
): Promise<CharacterDto> {
  const current = await getCharacterRow(db, input.id)
  const settingIds = input.settingIds === undefined ? null : normalizeIds(input.settingIds)
  if (settingIds) await assertSettingsBelong(db, current.novelId, settingIds)

  const now = Date.now()
  const patch: Partial<typeof characters.$inferInsert> = { updatedAt: now }
  const fields = [
    'name',
    'aliases',
    'gender',
    'age',
    'identity',
    'faction',
    'appearance',
    'personality',
    'background',
    'abilities',
    'possessions',
    'currentState',
    'notes',
  ] as const
  for (const field of fields) {
    if (input[field] !== undefined) {
      ;(patch as Record<string, unknown>)[field] = input[field]
    }
  }
  await db.update(characters).set(patch).where(eq(characters.id, input.id))
  if (settingIds) await syncCharacterSettings(db, current.id, current.novelId, settingIds)
  if (input.tags !== undefined) {
    await syncEntityTags(db, current.novelId, 'character', current.id, input.tags)
  }
  await touchNovel(db, current.novelId, now)
  return getCharacterDto(db, input.id)
}

export async function deleteCharacter(db: AppDatabase, id: number): Promise<{ id: number }> {
  const current = await getCharacterRow(db, id)
  await db
    .delete(entityTags)
    .where(and(eq(entityTags.entityType, 'character'), eq(entityTags.entityId, id)))
  await db.delete(characters).where(eq(characters.id, id))
  await touchNovel(db, current.novelId)
  return { id }
}
