import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core'

// ============ 小说 ============

export const novels = sqliteTable('novels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  genre: text('genre').notNull().default(''),
  /** planning | writing | paused | finished */
  status: text('status').notNull().default('planning'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

// ============ 卷章 ============

export const volumes = sqliteTable(
  'volumes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('idx_volumes_novel').on(t.novelId)],
)

export const chapters = sqliteTable(
  'chapters',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    /** 可为空：允许创建未分卷的章节 */
    volumeId: integer('volume_id').references(() => volumes.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    content: text('content').notNull().default(''),
    wordCount: integer('word_count').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_chapters_novel').on(t.novelId),
    index('idx_chapters_volume').on(t.volumeId),
    index('idx_chapters_novel_sort').on(t.novelId, t.sortOrder),
  ],
)

// ============ 世界设定 ============

export const settings = sqliteTable(
  'settings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    /** 分类：世界背景 / 地理区域 / 势力组织 等 */
    category: text('category').notNull().default('其他'),
    name: text('name').notNull(),
    summary: text('summary').notNull().default(''),
    content: text('content').notNull().default(''),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_settings_novel').on(t.novelId),
    index('idx_settings_novel_category').on(t.novelId, t.category),
  ],
)

// ============ 人物 ============

export const characters = sqliteTable(
  'characters',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    aliases: text('aliases').notNull().default(''),
    gender: text('gender').notNull().default(''),
    /** 文本存储，支持虚构年龄 / 纪元 */
    age: text('age').notNull().default(''),
    identity: text('identity').notNull().default(''),
    faction: text('faction').notNull().default(''),
    appearance: text('appearance').notNull().default(''),
    personality: text('personality').notNull().default(''),
    background: text('background').notNull().default(''),
    abilities: text('abilities').notNull().default(''),
    possessions: text('possessions').notNull().default(''),
    /** 正常 | 失踪 | 死亡 | 其他 */
    currentState: text('current_state').notNull().default('正常'),
    notes: text('notes').notNull().default(''),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_characters_novel').on(t.novelId),
    index('idx_characters_novel_state').on(t.novelId, t.currentState),
  ],
)

// ============ 人物关系 ============

export const relationships = sqliteTable(
  'relationships',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    sourceId: integer('source_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    targetId: integer('target_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** 亲属 / 师徒 / 朋友 / 敌对 / 合作 / 恋爱 / 主从 / 其他 */
    type: text('type').notNull().default('其他'),
    description: text('description').notNull().default(''),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_relationships_novel').on(t.novelId),
    index('idx_relationships_source').on(t.sourceId),
    index('idx_relationships_target').on(t.targetId),
  ],
)

// ============ 剧情事件 ============

export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** 小说内部虚构时间，如 "玄历三百年 春" */
    storyTime: text('story_time').notNull().default(''),
    /** 用于排序的时间顺序值，作者自行维护 */
    timeOrder: integer('time_order').notNull().default(0),
    location: text('location').notNull().default(''),
    description: text('description').notNull().default(''),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_events_novel').on(t.novelId),
    index('idx_events_novel_order').on(t.novelId, t.timeOrder),
  ],
)

/** 事件 ↔ 参与人物 */
export const eventCharacters = sqliteTable(
  'event_characters',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.characterId] }),
    index('idx_event_characters_character').on(t.characterId),
    index('idx_event_characters_novel').on(t.novelId),
  ],
)

/** 事件 ↔ 相关设定 */
export const eventSettings = sqliteTable(
  'event_settings',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    settingId: integer('setting_id')
      .notNull()
      .references(() => settings.id, { onDelete: 'cascade' }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.settingId] }),
    index('idx_event_settings_setting').on(t.settingId),
    index('idx_event_settings_novel').on(t.novelId),
  ],
)

/** 事件 ↔ 关联章节 */
export const eventChapters = sqliteTable(
  'event_chapters',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    chapterId: integer('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.chapterId] }),
    index('idx_event_chapters_chapter').on(t.chapterId),
    index('idx_event_chapters_novel').on(t.novelId),
  ],
)

/** 人物 ↔ 世界设定 */
export const characterSettings = sqliteTable(
  'character_settings',
  {
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    settingId: integer('setting_id')
      .notNull()
      .references(() => settings.id, { onDelete: 'cascade' }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.characterId, t.settingId] }),
    index('idx_character_settings_setting').on(t.settingId),
    index('idx_character_settings_novel').on(t.novelId),
  ],
)

// ============ 历史版本 ============

/** 重要内容的历史版本（章节正文、设定正文等）。entityType: chapter | setting */
export const revisions = sqliteTable(
  'revisions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: integer('entity_id').notNull(),
    content: text('content').notNull().default(''),
    wordCount: integer('word_count').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('idx_revisions_entity').on(t.entityType, t.entityId),
    index('idx_revisions_novel').on(t.novelId),
  ],
)

// ============ 标签 ============

export const tags = sqliteTable(
  'tags',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
  },
  (t) => [uniqueIndex('idx_tags_novel_name').on(t.novelId, t.name)],
)

/** 任意实体 ↔ 标签。entityType: setting | character | event */
export const entityTags = sqliteTable(
  'entity_tags',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    novelId: integer('novel_id')
      .notNull()
      .references(() => novels.id, { onDelete: 'cascade' }),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: integer('entity_id').notNull(),
  },
  (t) => [
    uniqueIndex('idx_entity_tags_unique').on(t.tagId, t.entityType, t.entityId),
    index('idx_entity_tags_entity').on(t.entityType, t.entityId),
    index('idx_entity_tags_novel').on(t.novelId),
  ],
)

// ============ 应用设置 ============

/** 应用级键值配置（软件设置、最近打开等），与业务数据隔离。 */
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})
