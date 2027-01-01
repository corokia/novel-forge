import { z } from 'zod'
import { CharacterStates } from '../../shared/ipc.ts'

/** 小说创作状态，与 shared/ipc.ts 中的 NovelStatus 保持一致。 */
export const NovelStatusSchema = z.enum(['planning', 'writing', 'paused', 'finished'])

export const NovelCreateSchema = z.object({
  title: z.string().trim().min(1, '小说名称不能为空').max(100, '小说名称过长（最多 100 字）'),
  description: z.string().max(2000, '简介过长（最多 2000 字）').optional(),
  genre: z.string().trim().max(50, '题材过长（最多 50 字）').optional(),
  status: NovelStatusSchema.optional(),
})

export const NovelUpdateSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().trim().min(1, '小说名称不能为空').max(100, '小说名称过长（最多 100 字）').optional(),
  description: z.string().max(2000, '简介过长（最多 2000 字）').optional(),
  genre: z.string().trim().max(50, '题材过长（最多 50 字）').optional(),
  status: NovelStatusSchema.optional(),
})

const positiveId = z.number().int().positive()
const idList = z.array(positiveId).max(500)
const tagList = z.array(z.string().trim().min(1).max(30, '标签过长（最多 30 字）')).max(30)

export const IdSchema = z.object({ id: positiveId })
export const NovelIdSchema = z.object({ novelId: positiveId })

// ============ 软件设置 ============

export const PreferencesPatchSchema = z.object({
  editorFontFamily: z.enum(['serif', 'sans']).optional(),
  editorFontSize: z.number().int().min(12).max(28).optional(),
  autosaveDelayMs: z.number().int().min(300).max(3000).optional(),
})

// ============ 世界设定 ============

export const WorldSettingCreateSchema = z.object({
  novelId: positiveId,
  category: z.string().trim().min(1, '请选择或填写分类').max(30, '分类名称过长（最多 30 字）'),
  name: z.string().trim().min(1, '设定名称不能为空').max(100, '设定名称过长（最多 100 字）'),
  summary: z.string().max(1000, '简述过长（最多 1000 字）').optional(),
  content: z.string().max(200000, '设定正文过长（最多 20 万字）').optional(),
  characterIds: idList.optional(),
  eventIds: idList.optional(),
  tags: tagList.optional(),
})

export const WorldSettingUpdateSchema = z.object({
  id: positiveId,
  category: z.string().trim().min(1, '请选择或填写分类').max(30, '分类名称过长（最多 30 字）').optional(),
  name: z.string().trim().min(1, '设定名称不能为空').max(100, '设定名称过长（最多 100 字）').optional(),
  summary: z.string().max(1000, '简述过长（最多 1000 字）').optional(),
  content: z.string().max(200000, '设定正文过长（最多 20 万字）').optional(),
  characterIds: idList.optional(),
  eventIds: idList.optional(),
  tags: tagList.optional(),
})

// ============ 人物档案 ============

const characterFields = {
  name: z.string().trim().min(1, '人物姓名不能为空').max(80, '姓名过长（最多 80 字）'),
  aliases: z.string().max(300, '别名过长（最多 300 字）'),
  gender: z.string().max(30, '性别字段过长'),
  age: z.string().max(50, '年龄字段过长'),
  identity: z.string().max(120, '身份过长（最多 120 字）'),
  faction: z.string().max(100, '所属势力过长（最多 100 字）'),
  appearance: z.string().max(3000, '外貌描写过长（最多 3000 字）'),
  personality: z.string().max(3000, '性格描写过长（最多 3000 字）'),
  background: z.string().max(5000, '人物经历过长（最多 5000 字）'),
  abilities: z.string().max(3000, '能力特长过长（最多 3000 字）'),
  possessions: z.string().max(3000, '持有物品过长（最多 3000 字）'),
  currentState: z.enum(CharacterStates),
  notes: z.string().max(5000, '备注过长（最多 5000 字）'),
}

export const CharacterCreateSchema = z.object({
  novelId: positiveId,
  name: characterFields.name,
  aliases: characterFields.aliases.optional(),
  gender: characterFields.gender.optional(),
  age: characterFields.age.optional(),
  identity: characterFields.identity.optional(),
  faction: characterFields.faction.optional(),
  appearance: characterFields.appearance.optional(),
  personality: characterFields.personality.optional(),
  background: characterFields.background.optional(),
  abilities: characterFields.abilities.optional(),
  possessions: characterFields.possessions.optional(),
  currentState: characterFields.currentState.optional(),
  notes: characterFields.notes.optional(),
  settingIds: idList.optional(),
  tags: tagList.optional(),
})

export const CharacterUpdateSchema = z.object({
  id: positiveId,
  name: characterFields.name.optional(),
  aliases: characterFields.aliases.optional(),
  gender: characterFields.gender.optional(),
  age: characterFields.age.optional(),
  identity: characterFields.identity.optional(),
  faction: characterFields.faction.optional(),
  appearance: characterFields.appearance.optional(),
  personality: characterFields.personality.optional(),
  background: characterFields.background.optional(),
  abilities: characterFields.abilities.optional(),
  possessions: characterFields.possessions.optional(),
  currentState: characterFields.currentState.optional(),
  notes: characterFields.notes.optional(),
  settingIds: idList.optional(),
  tags: tagList.optional(),
})

// ============ 人物关系 ============

export const RelationshipCreateSchema = z.object({
  novelId: positiveId,
  sourceId: positiveId,
  targetId: positiveId,
  type: z.string().trim().min(1, '请选择关系类型').max(30, '关系类型过长（最多 30 字）'),
  description: z.string().max(2000, '关系描述过长（最多 2000 字）').optional(),
})

export const RelationshipUpdateSchema = z.object({
  id: positiveId,
  sourceId: positiveId.optional(),
  targetId: positiveId.optional(),
  type: z.string().trim().min(1, '请选择关系类型').max(30, '关系类型过长（最多 30 字）').optional(),
  description: z.string().max(2000, '关系描述过长（最多 2000 字）').optional(),
})

// ============ 剧情事件 ============

const eventFields = {
  name: z.string().trim().min(1, '事件名称不能为空').max(120, '事件名称过长（最多 120 字）'),
  storyTime: z.string().max(100, '虚构时间过长（最多 100 字）'),
  timeOrder: z.number().int().min(-1_000_000_000).max(1_000_000_000),
  location: z.string().max(120, '发生地点过长（最多 120 字）'),
  description: z.string().max(10000, '事件描述过长（最多 10000 字）'),
}

export const EventCreateSchema = z.object({
  novelId: positiveId,
  name: eventFields.name,
  storyTime: eventFields.storyTime.optional(),
  timeOrder: eventFields.timeOrder.optional(),
  location: eventFields.location.optional(),
  description: eventFields.description.optional(),
  characterIds: idList.optional(),
  settingIds: idList.optional(),
  chapterIds: idList.optional(),
  tags: tagList.optional(),
})

export const EventUpdateSchema = z.object({
  id: positiveId,
  name: eventFields.name.optional(),
  storyTime: eventFields.storyTime.optional(),
  timeOrder: eventFields.timeOrder.optional(),
  location: eventFields.location.optional(),
  description: eventFields.description.optional(),
  characterIds: idList.optional(),
  settingIds: idList.optional(),
  chapterIds: idList.optional(),
  tags: tagList.optional(),
})

// ============ 卷章 ============

export const VolumeCreateSchema = z.object({
  novelId: positiveId,
  title: z.string().trim().min(1, '分卷名称不能为空').max(100, '分卷名称过长（最多 100 字）'),
})

export const VolumeUpdateSchema = z.object({
  id: positiveId,
  title: z.string().trim().min(1, '分卷名称不能为空').max(100, '分卷名称过长（最多 100 字）'),
})

export const VolumeReorderSchema = z.object({
  id: positiveId,
  orderedIds: idList.min(1, '排序列表不能为空'),
})

export const ChapterCreateSchema = z.object({
  novelId: positiveId,
  volumeId: positiveId.nullable().optional(),
  title: z.string().trim().min(1, '章节标题不能为空').max(150, '章节标题过长（最多 150 字）'),
  content: z.string().max(5_000_000, '章节正文过长').optional(),
})

export const ChapterUpdateSchema = z.object({
  id: positiveId,
  title: z.string().trim().min(1, '章节标题不能为空').max(150, '章节标题过长（最多 150 字）').optional(),
  content: z.string().max(5_000_000, '章节正文过长').optional(),
  volumeId: positiveId.nullable().optional(),
})

export const ChapterReorderSchema = z.object({
  id: positiveId,
  volumeId: positiveId.nullable(),
  orderedIds: idList.min(1, '排序列表不能为空'),
})

// ============ 历史版本 ============

export const RevisionEntityTypeSchema = z.enum(['chapter', 'setting'])

export const RevisionListSchema = z.object({
  entityType: RevisionEntityTypeSchema,
  entityId: positiveId,
})

export const RevisionCreateSchema = z.object({
  novelId: positiveId,
  entityType: RevisionEntityTypeSchema,
  entityId: positiveId,
})

// ============ 搜索 / 备份 ============

export const SearchQuerySchema = z.object({
  novelId: positiveId,
  query: z.string().max(100, '搜索词过长（最多 100 字）'),
})

export const BackupFilenameSchema = z.object({
  filename: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[A-Za-z0-9._-]+\.db$/, '备份文件名不合法'),
})
