// IPC 通道与渲染进程 / 主进程共享的数据契约。
// 该文件只允许包含类型与常量；preload 以 type-only 方式引用其中的类型。

export const IpcChannel = {
  MetaInfo: 'meta:info',

  NovelsList: 'novels:list',
  NovelsGet: 'novels:get',
  NovelsCreate: 'novels:create',
  NovelsUpdate: 'novels:update',
  NovelsDelete: 'novels:delete',

  PreferencesGet: 'preferences:get',
  PreferencesSet: 'preferences:set',

  WorldSettingsList: 'world-settings:list',
  WorldSettingsCreate: 'world-settings:create',
  WorldSettingsUpdate: 'world-settings:update',
  WorldSettingsDelete: 'world-settings:delete',

  CharactersList: 'characters:list',
  CharactersCreate: 'characters:create',
  CharactersUpdate: 'characters:update',
  CharactersDelete: 'characters:delete',

  RelationshipsList: 'relationships:list',
  RelationshipsCreate: 'relationships:create',
  RelationshipsUpdate: 'relationships:update',
  RelationshipsDelete: 'relationships:delete',

  EventsList: 'events:list',
  EventsCreate: 'events:create',
  EventsUpdate: 'events:update',
  EventsDelete: 'events:delete',

  VolumesList: 'volumes:list',
  VolumesCreate: 'volumes:create',
  VolumesUpdate: 'volumes:update',
  VolumesDelete: 'volumes:delete',
  VolumesReorder: 'volumes:reorder',

  ChaptersList: 'chapters:list',
  ChaptersGet: 'chapters:get',
  ChaptersCreate: 'chapters:create',
  ChaptersUpdate: 'chapters:update',
  ChaptersDelete: 'chapters:delete',
  ChaptersReorder: 'chapters:reorder',

  RevisionsList: 'revisions:list',
  RevisionsCreate: 'revisions:create',
  RevisionsRestore: 'revisions:restore',

  SearchQuery: 'search:query',

  BackupsList: 'backups:list',
  BackupsCreate: 'backups:create',
  BackupsRestore: 'backups:restore',
  BackupsDelete: 'backups:delete',
  BackupsReveal: 'backups:reveal',
} as const

/** 统一的 IPC 响应封装：所有 handler 返回该结构，避免跨进程 Error 序列化信息丢失。 */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }

// ============ 小说 ============

export type NovelStatus = 'planning' | 'writing' | 'paused' | 'finished'

export const NovelStatusLabels: Record<NovelStatus, string> = {
  planning: '构思中',
  writing: '连载中',
  paused: '暂停',
  finished: '已完结',
}

export interface NovelDto {
  id: number
  title: string
  description: string
  genre: string
  status: NovelStatus
  createdAt: number
  updatedAt: number
}

export interface NovelCreateInput {
  title: string
  description?: string
  genre?: string
  status?: NovelStatus
}

export interface NovelUpdateInput {
  id: number
  title?: string
  description?: string
  genre?: string
  status?: NovelStatus
}

export interface AppInfoDto {
  name: string
  version: string
  dataDir: string
  dbPath: string
  platform: string
}

// ============ 世界设定 ============

/** 内置设定分类；作者也可以使用任意自定义分类。 */
export const DefaultSettingCategories = [
  '世界背景',
  '地理区域',
  '势力组织',
  '历史年表',
  '规则体系',
  '物品道具',
  '其他',
] as const

export interface WorldSettingDto {
  id: number
  novelId: number
  category: string
  name: string
  summary: string
  content: string
  createdAt: number
  updatedAt: number
  characterIds: number[]
  eventIds: number[]
  tags: string[]
}

export interface WorldSettingCreateInput {
  novelId: number
  category: string
  name: string
  summary?: string
  content?: string
  characterIds?: number[]
  eventIds?: number[]
  tags?: string[]
}

export interface WorldSettingUpdateInput {
  id: number
  category?: string
  name?: string
  summary?: string
  content?: string
  characterIds?: number[]
  eventIds?: number[]
  tags?: string[]
}

// ============ 人物档案 ============

export const CharacterStates = ['正常', '失踪', '死亡', '其他'] as const
export type CharacterState = (typeof CharacterStates)[number]

export interface CharacterDto {
  id: number
  novelId: number
  name: string
  aliases: string
  gender: string
  age: string
  identity: string
  faction: string
  appearance: string
  personality: string
  background: string
  abilities: string
  possessions: string
  currentState: CharacterState
  notes: string
  createdAt: number
  updatedAt: number
  settingIds: number[]
  eventIds: number[]
  tags: string[]
}

export interface CharacterCreateInput {
  novelId: number
  name: string
  aliases?: string
  gender?: string
  age?: string
  identity?: string
  faction?: string
  appearance?: string
  personality?: string
  background?: string
  abilities?: string
  possessions?: string
  currentState?: CharacterState
  notes?: string
  settingIds?: number[]
  tags?: string[]
}

export interface CharacterUpdateInput {
  id: number
  name?: string
  aliases?: string
  gender?: string
  age?: string
  identity?: string
  faction?: string
  appearance?: string
  personality?: string
  background?: string
  abilities?: string
  possessions?: string
  currentState?: CharacterState
  notes?: string
  settingIds?: number[]
  tags?: string[]
}

// ============ 人物关系 ============

export const DefaultRelationshipTypes = [
  '亲属',
  '师徒',
  '朋友',
  '敌对',
  '合作',
  '恋爱',
  '主从',
  '其他',
] as const

export interface RelationshipDto {
  id: number
  novelId: number
  sourceId: number
  targetId: number
  type: string
  description: string
  createdAt: number
  updatedAt: number
}

export interface RelationshipCreateInput {
  novelId: number
  sourceId: number
  targetId: number
  type: string
  description?: string
}

export interface RelationshipUpdateInput {
  id: number
  sourceId?: number
  targetId?: number
  type?: string
  description?: string
}

// ============ 剧情事件 ============

export interface EventDto {
  id: number
  novelId: number
  name: string
  storyTime: string
  timeOrder: number
  location: string
  description: string
  createdAt: number
  updatedAt: number
  characterIds: number[]
  settingIds: number[]
  chapterIds: number[]
  tags: string[]
}

export interface EventCreateInput {
  novelId: number
  name: string
  storyTime?: string
  timeOrder?: number
  location?: string
  description?: string
  characterIds?: number[]
  settingIds?: number[]
  chapterIds?: number[]
  tags?: string[]
}

export interface EventUpdateInput {
  id: number
  name?: string
  storyTime?: string
  timeOrder?: number
  location?: string
  description?: string
  characterIds?: number[]
  settingIds?: number[]
  chapterIds?: number[]
  tags?: string[]
}

// ============ 卷章 ============

export interface VolumeDto {
  id: number
  novelId: number
  title: string
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface VolumeCreateInput {
  novelId: number
  title: string
}

export interface VolumeUpdateInput {
  id: number
  title: string
}

export interface ChapterSummaryDto {
  id: number
  novelId: number
  volumeId: number | null
  title: string
  wordCount: number
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface ChapterDto extends ChapterSummaryDto {
  content: string
}

export interface ChapterCreateInput {
  novelId: number
  volumeId?: number | null
  title: string
  content?: string
}

export interface ChapterUpdateInput {
  id: number
  title?: string
  content?: string
  volumeId?: number | null
}

export interface ReorderInput {
  id: number
  orderedIds: number[]
}

// ============ 历史版本 ============

export type RevisionEntityType = 'chapter' | 'setting'

export interface RevisionDto {
  id: number
  novelId: number
  entityType: RevisionEntityType
  entityId: number
  content: string
  wordCount: number
  createdAt: number
}

export interface RevisionListInput {
  entityType: RevisionEntityType
  entityId: number
}

export interface RevisionCreateInput {
  novelId: number
  entityType: RevisionEntityType
  entityId: number
}

export interface RevisionCreateResult {
  created: boolean
  revision: RevisionDto
}

export interface RevisionRestoreResult {
  entityType: RevisionEntityType
  entityId: number
}

// ============ 全局搜索 ============

export type SearchResultType = 'setting' | 'character' | 'event' | 'chapter' | 'relationship'

export interface SearchResultItem {
  type: SearchResultType
  id: number
  title: string
  subtitle: string
  snippet: string
}

export interface SearchResponse {
  query: string
  items: SearchResultItem[]
}

// ============ 数据备份 ============

export interface BackupDto {
  filename: string
  size: number
  createdAt: number
}

export interface RestoreResult {
  restarting: boolean
}

// ============ 软件设置 ============

export interface AppPreferences {
  /** 正文编辑器字体：衬线（阅读 / 写作感）或系统默认无衬线 */
  editorFontFamily: 'serif' | 'sans'
  /** 正文字号（px） */
  editorFontSize: number
  /** 正文自动保存延迟（毫秒） */
  autosaveDelayMs: number
}

export const DefaultPreferences: AppPreferences = {
  editorFontFamily: 'serif',
  editorFontSize: 17,
  autosaveDelayMs: 800,
}

/** 渲染进程可用的完整 API 面（由 preload 通过 contextBridge 暴露）。 */
export interface NovelforgeApi {
  meta: {
    info(): Promise<ApiResult<AppInfoDto>>
  }
  novels: {
    list(): Promise<ApiResult<NovelDto[]>>
    get(id: number): Promise<ApiResult<NovelDto>>
    create(input: NovelCreateInput): Promise<ApiResult<NovelDto>>
    update(input: NovelUpdateInput): Promise<ApiResult<NovelDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
  }
  preferences: {
    get(): Promise<ApiResult<AppPreferences>>
    set(patch: Partial<AppPreferences>): Promise<ApiResult<AppPreferences>>
  }
  worldSettings: {
    list(novelId: number): Promise<ApiResult<WorldSettingDto[]>>
    create(input: WorldSettingCreateInput): Promise<ApiResult<WorldSettingDto>>
    update(input: WorldSettingUpdateInput): Promise<ApiResult<WorldSettingDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
  }
  characters: {
    list(novelId: number): Promise<ApiResult<CharacterDto[]>>
    create(input: CharacterCreateInput): Promise<ApiResult<CharacterDto>>
    update(input: CharacterUpdateInput): Promise<ApiResult<CharacterDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
  }
  relationships: {
    list(novelId: number): Promise<ApiResult<RelationshipDto[]>>
    create(input: RelationshipCreateInput): Promise<ApiResult<RelationshipDto>>
    update(input: RelationshipUpdateInput): Promise<ApiResult<RelationshipDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
  }
  events: {
    list(novelId: number): Promise<ApiResult<EventDto[]>>
    create(input: EventCreateInput): Promise<ApiResult<EventDto>>
    update(input: EventUpdateInput): Promise<ApiResult<EventDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
  }
  volumes: {
    list(novelId: number): Promise<ApiResult<VolumeDto[]>>
    create(input: VolumeCreateInput): Promise<ApiResult<VolumeDto>>
    update(input: VolumeUpdateInput): Promise<ApiResult<VolumeDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
    reorder(input: ReorderInput): Promise<ApiResult<{ id: number }>>
  }
  chapters: {
    list(novelId: number): Promise<ApiResult<ChapterSummaryDto[]>>
    get(id: number): Promise<ApiResult<ChapterDto>>
    create(input: ChapterCreateInput): Promise<ApiResult<ChapterDto>>
    update(input: ChapterUpdateInput): Promise<ApiResult<ChapterDto>>
    remove(id: number): Promise<ApiResult<{ id: number }>>
    reorder(input: ChapterReorderInput): Promise<ApiResult<{ novelId: number }>>
  }
  revisions: {
    list(input: RevisionListInput): Promise<ApiResult<RevisionDto[]>>
    create(input: RevisionCreateInput): Promise<ApiResult<RevisionCreateResult>>
    restore(id: number): Promise<ApiResult<RevisionRestoreResult>>
  }
  search: {
    query(novelId: number, query: string): Promise<ApiResult<SearchResponse>>
  }
  backups: {
    list(): Promise<ApiResult<BackupDto[]>>
    create(): Promise<ApiResult<BackupDto>>
    restore(filename: string): Promise<ApiResult<RestoreResult>>
    remove(filename: string): Promise<ApiResult<{ filename: string }>>
    reveal(): Promise<ApiResult<{ opened: boolean }>>
  }
}

export interface ChapterReorderInput {
  id: number
  volumeId: number | null
  orderedIds: number[]
}
