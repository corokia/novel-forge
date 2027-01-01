// 数据库层冒烟测试：在临时目录应用迁移，覆盖全部业务仓储与级联约束。
// 直接使用业务代码路径（schema + repositories + migrator），不经过 Electron。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import * as schema from '../src/main/db/schema.ts'
import {
  createNovel,
  deleteNovel,
  getNovel,
  listNovels,
  updateNovel,
} from '../src/main/db/repositories/novels.ts'
import { getPreferences, setPreferences } from '../src/main/db/repositories/preferences.ts'
import {
  createWorldSetting,
  deleteWorldSetting,
  listWorldSettings,
  updateWorldSetting,
} from '../src/main/db/repositories/world-settings.ts'
import {
  createCharacter,
  deleteCharacter,
  listCharacters,
  updateCharacter,
} from '../src/main/db/repositories/characters.ts'
import {
  createRelationship,
  deleteRelationship,
  listRelationships,
  updateRelationship,
} from '../src/main/db/repositories/relationships.ts'
import {
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
} from '../src/main/db/repositories/events.ts'
import {
  createChapter,
  createVolume,
  deleteChapter,
  deleteVolume,
  getChapter,
  listChapters,
  listVolumes,
  reorderChapters,
  reorderVolumes,
  updateChapter,
  updateVolume,
} from '../src/main/db/repositories/volumes.ts'
import {
  createRevision,
  listRevisions,
  restoreRevision,
} from '../src/main/db/repositories/revisions.ts'
import { searchNovel } from '../src/main/db/repositories/search.ts'
import {
  createBackup,
  deleteBackup,
  listBackups,
} from '../src/main/db/repositories/backup.ts'
import { CharacterUpdateSchema } from '../src/main/ipc/schemas.ts'

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

let failures = 0
function check(label, condition) {
  if (condition) {
    console.log(`  ✓ ${label}`)
  } else {
    failures++
    console.error(`  ✗ ${label}`)
  }
}
async function expectError(label, fn, pattern) {
  try {
    await fn()
    check(label, false)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    check(`${label}（${message}）`, pattern ? pattern.test(message) : true)
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novelforge-smoke-'))
const dbPath = path.join(tmpDir, 'test.db')
const dataDir = path.join(tmpDir, 'data')
const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')
sqlite.pragma('foreign_keys = ON')

try {
  console.log('== 迁移 ==')
  migrate(drizzle(sqlite), { migrationsFolder: path.join(projectRoot, 'drizzle/migrations') })
  const tableCount = sqlite
    .prepare("select count(*) as c from sqlite_master where type='table' and name not like 'sqlite_%'")
    .get().c
  check(`全部数据表已创建（${tableCount} 张）`, tableCount >= 15)

  const db = drizzle(sqlite, { schema })

  console.log('\n== novels 增删改查 ==')
  let novels = await listNovels(db)
  check('初始列表为空', novels.length === 0)
  const novel = await createNovel(db, { title: '星陨大陆', description: '一个关于流放者的故事', genre: '奇幻' })
  check('创建小说返回 id', Number.isInteger(novel.id) && novel.id > 0)
  check('默认状态为 planning', novel.status === 'planning')
  await getNovel(db, novel.id)
  check('按 id 查询成功', true)
  const updatedNovel = await updateNovel(db, { id: novel.id, status: 'writing', title: '星陨大陆·流放者' })
  check('更新标题与状态生效', updatedNovel.title === '星陨大陆·流放者' && updatedNovel.status === 'writing')
  const novel2 = await createNovel(db, { title: '第二部作品' })
  await updateNovel(db, { id: novel.id, description: '再次编辑，成为最近更新' })
  novels = await listNovels(db)
  check('列表按更新时间倒序', novels.length === 2 && novels[0].id === novel.id)
  await deleteNovel(db, novel2.id)
  await expectError('查询已删除小说抛出 NotFound', () => getNovel(db, novel2.id), /不存在/)

  console.log('\n== 软件设置 ==')
  const defaults = await getPreferences(db)
  check('默认编辑器为衬线体 17px', defaults.editorFontFamily === 'serif' && defaults.editorFontSize === 17)
  const prefs = await setPreferences(db, { editorFontSize: 20, autosaveDelayMs: 1200 })
  check('更新字号与自动保存延迟生效', prefs.editorFontSize === 20 && prefs.autosaveDelayMs === 1200)
  check('其他偏好保持默认', prefs.editorFontFamily === 'serif')
  const forbidden = sqlite.prepare("select count(*) c from app_settings where key not in ('editorFontFamily','editorFontSize','autosaveDelayMs')").get().c
  check('未知配置不会被写入', forbidden === 0)

  console.log('\n== 人物档案 ==')
  const alice = await createCharacter(db, {
    novelId: novel.id,
    name: '沈青梧',
    aliases: '青梧、守夜人',
    gender: '女',
    age: '二十七岁',
    identity: '北境守将',
    faction: '观星台',
    personality: '沉静果决',
    tags: ['主角', '#主角', ' 北境 '],
  })
  check('创建人物成功并规范化标签', alice.tags.length === 2 && alice.tags.includes('北境'))
  const bob = await createCharacter(db, { novelId: novel.id, name: '顾长风', identity: '游方医者' })
  const carol = await createCharacter(db, { novelId: novel.id, name: '谢停云', currentState: '失踪' })
  const updatedAlice = await updateCharacter(db, { id: alice.id, currentState: '失踪', notes: '第一章后失联' })
  check('更新人物状态与备注', updatedAlice.currentState === '失踪' && updatedAlice.notes === '第一章后失联')
  check('IPC 输入校验拒绝不存在的状态值', !CharacterUpdateSchema.safeParse({ id: alice.id, currentState: '成仙' }).success)

  console.log('\n== 世界设定与人物关联 ==')
  const setting1 = await createWorldSetting(db, {
    novelId: novel.id,
    category: '地理区域',
    name: '永冬长城',
    summary: '横贯北境的古老防线',
    content: '城墙以北终年积雪，传说埋着旧王朝的星铁。',
    characterIds: [alice.id, bob.id],
    tags: ['北境', '防线'],
  })
  check('创建设定并关联人物', setting1.characterIds.length === 2 && setting1.characterIds.includes(alice.id))
  const setting2 = await createWorldSetting(db, {
    novelId: novel.id,
    category: '势力组织',
    name: '观星台',
    summary: '观测星象、培养术士的组织',
    content: '观星台独立于王庭，只向星象负责。',
  })
  check('第二条设定关联为空', setting2.characterIds.length === 0)
  const aliceWithSetting = await updateCharacter(db, { id: alice.id, settingIds: [setting1.id, setting2.id] })
  check('从人物端同步关联设定', aliceWithSetting.settingIds.length === 2)
  let settings = await listWorldSettings(db, novel.id)
  check('设定端能查到刚关联的人物', settings.find((s) => s.id === setting1.id)?.characterIds.includes(alice.id))
  settings = [await updateWorldSetting(db, { id: setting2.id, content: '观星台独立于王庭，只向星象负责。内部又分三阁。' })]
  const revsAfterSettingEdit = await listRevisions(db, { entityType: 'setting', entityId: setting2.id })
  check('修改重要设定自动保留旧版本', revsAfterSettingEdit.length === 1 && revsAfterSettingEdit[0].content.includes('只向星象负责。'))
  settings = await listWorldSettings(db, novel.id)
  check('设定新正文已保存', settings.find((s) => s.id === setting2.id)?.content.includes('三阁'))
  await expectError('拒绝跨小说关联不存在的人物', () =>
    updateWorldSetting(db, { id: setting1.id, characterIds: [99999] }), /不存在|不属于/)

  console.log('\n== 人物关系 ==')
  const rel = await createRelationship(db, {
    novelId: novel.id,
    sourceId: alice.id,
    targetId: bob.id,
    type: '朋友',
    description: '戍边时结识的旧友',
  })
  check('创建人物关系成功', rel.sourceId === alice.id && rel.type === '朋友')
  await expectError('拒绝人物与自己的关系', () =>
    createRelationship(db, { novelId: novel.id, sourceId: alice.id, targetId: alice.id, type: '其他' }), /自己/)
  await expectError('拒绝重复的同向同类型关系', () =>
    createRelationship(db, { novelId: novel.id, sourceId: alice.id, targetId: bob.id, type: '朋友' }), /已存在/)
  const updatedRel = await updateRelationship(db, { id: rel.id, type: '师徒', description: '亦师亦友' })
  check('更新关系类型与描述', updatedRel.type === '师徒' && updatedRel.description === '亦师亦友')
  const reverse = await createRelationship(db, { novelId: novel.id, sourceId: bob.id, targetId: carol.id, type: '亲属' })
  check('可创建反向关系', reverse.sourceId === bob.id)
  check('关系列表为 2 条', (await listRelationships(db, novel.id)).length === 2)

  console.log('\n== 卷章与正文 ==')
  const volume1 = await createVolume(db, { novelId: novel.id, title: '第一卷 流放者' })
  const volume2 = await createVolume(db, { novelId: novel.id, title: '第二卷 观星' })
  let volumes = await listVolumes(db, novel.id)
  check('分卷按创建顺序排列', volumes.map((v) => v.id).join() === `${volume1.id},${volume2.id}`)
  await reorderVolumes(db, { id: novel.id, orderedIds: [volume2.id, volume1.id] })
  volumes = await listVolumes(db, novel.id)
  check('调整分卷顺序生效', volumes.map((v) => v.id).join() === `${volume2.id},${volume1.id}`)
  const renamedVolume = await updateVolume(db, { id: volume2.id, title: '第二卷 星坠之夜' })
  check('重命名分卷生效', renamedVolume.title === '第二卷 星坠之夜')

  const ch1 = await createChapter(db, { novelId: novel.id, volumeId: volume1.id, title: '第一章 雪落永冬关', content: '<p>霜落长城，雪满北境。</p>' })
  check('章节字数统计去除 HTML 标签（应为 10 字）', ch1.wordCount === 10)
  const ch2 = await createChapter(db, { novelId: novel.id, volumeId: volume1.id, title: '第二章 故人来' })
  const ch3 = await createChapter(db, { novelId: novel.id, volumeId: null, title: '番外 未归人' })
  let chapters = await listChapters(db, novel.id)
  check('章节列表包含三章且未加载正文', chapters.length === 3 && !('content' in chapters[0]))
  await reorderChapters(db, { id: novel.id, volumeId: volume1.id, orderedIds: [ch2.id, ch1.id] })
  chapters = await listChapters(db, novel.id)
  check('章内顺序调整生效', chapters.filter((c) => c.volumeId === volume1.id)[0].id === ch2.id)
  await expectError('拒绝不完整的重排列表', () =>
    reorderChapters(db, { id: novel.id, volumeId: volume1.id, orderedIds: [ch1.id] }), /不一致/)
  const moved = await updateChapter(db, { id: ch3.id, volumeId: volume1.id })
  check('移动未分卷章节进入分卷', moved.volumeId === volume1.id)
  const editedCh1 = await updateChapter(db, { id: ch1.id, content: '<p>霜落长城，雪满北境。</p><p>新的段落。</p>' })
  check('更新正文后字数重算', editedCh1.wordCount > ch1.wordCount)
  await deleteVolume(db, volume2.id)
  chapters = await listChapters(db, novel.id)
  check('删除分卷不会删除章节', chapters.length === 3)

  console.log('\n== 历史版本 ==')
  const rev1 = await createRevision(db, { novelId: novel.id, entityType: 'chapter', entityId: ch1.id })
  check('手动保存章节版本成功', rev1.created === true && rev1.revision.wordCount === editedCh1.wordCount)
  const revAgain = await createRevision(db, { novelId: novel.id, entityType: 'chapter', entityId: ch1.id })
  check('内容未变时避免重复版本', revAgain.created === false)
  const changedCh1 = await updateChapter(db, { id: ch1.id, content: '<p>改写后的正文。</p>' })
  check('再次修改正文', changedCh1.wordCount === 7)
  const revs = await listRevisions(db, { entityType: 'chapter', entityId: ch1.id })
  check('历史版本列表包含至少两个版本', revs.length >= 2)
  const oldRevision = revs.find((r) => r.content.includes('新的段落'))
  check('旧版本正文被完整保留', !!oldRevision)
  await restoreRevision(db, oldRevision.id)
  const restored = await getChapter(db, ch1.id)
  check('恢复版本后正文与字数同步更新', restored.content.includes('新的段落') && restored.wordCount === oldRevision.wordCount)
  const revsAfterRestore = await listRevisions(db, { entityType: 'chapter', entityId: ch1.id })
  check('恢复前自动保存当前内容为版本', revsAfterRestore.some((r) => r.content.includes('改写后的正文')))

  console.log('\n== 剧情事件 ==')
  const eventLate = await createEvent(db, {
    novelId: novel.id,
    name: '永冬关失守',
    storyTime: '玄历三百年 冬',
    timeOrder: 20,
    location: '永冬关',
    description: '北境防线被攻破，沈青梧失踪。',
    characterIds: [alice.id, bob.id],
    settingIds: [setting1.id, setting2.id],
    chapterIds: [ch1.id],
    tags: ['主线', '转折'],
  })
  const eventEarly = await createEvent(db, {
    novelId: novel.id,
    name: '星坠之夜',
    storyTime: '玄历三百年 秋',
    timeOrder: 10,
    description: '星铁坠入北境。',
  })
  let events = await listEvents(db, novel.id)
  check('事件按时间顺序值升序排列', events[0].id === eventEarly.id && events[1].id === eventLate.id)
  check('事件关联人物/设定/章节完整返回', eventLate.characterIds.length === 2 && eventLate.settingIds.length === 2 && eventLate.chapterIds.length === 1)
  const updatedEvent = await updateEvent(db, { id: eventEarly.id, timeOrder: 30, characterIds: [carol.id], tags: ['序章'] })
  events = await listEvents(db, novel.id)
  check('修改顺序值后重新排序', events[0].id === eventLate.id && events[1].id === eventEarly.id)
  check('事件关联人物被替换且标签更新', updatedEvent.characterIds.join() === String(carol.id) && updatedEvent.tags.join() === '序章')
  check('人物 DTO 同步包含参与事件', (await listCharacters(db, novel.id)).find((c) => c.id === carol.id)?.eventIds.includes(eventEarly.id))

  console.log('\n== 全局搜索 ==')
  const s1 = await searchNovel(db, novel.id, '永冬')
  check('可同时命中设定与事件', s1.items.some((i) => i.type === 'setting') && s1.items.some((i) => i.type === 'event'))
  const s2 = await searchNovel(db, novel.id, '新的段落')
  check('章节历史恢复后可搜索正文关键词', s2.items.some((i) => i.type === 'chapter' && i.id === ch1.id))
  const s3 = await searchNovel(db, novel.id, '玄历')
  check('按虚构时间搜索事件', s3.items.some((i) => i.type === 'event' && i.id === eventLate.id))
  const s4 = await searchNovel(db, novel.id, '师徒')
  check('按关系类型搜索人物关系', s4.items.some((i) => i.type === 'relationship' && i.id === rel.id))
  check('空关键词返回空结果', (await searchNovel(db, novel.id, '   ')).items.length === 0)

  console.log('\n== 删除与级联 ==')
  await deleteEvent(db, eventLate.id)
  settings = await listWorldSettings(db, novel.id)
  check('删除事件后设定不再关联该事件', settings.find((s) => s.id === setting1.id)?.eventIds.length === 0)
  await deleteRelationship(db, reverse.id)
  check('删除关系后列表只剩 1 条', (await listRelationships(db, novel.id)).length === 1)
  await deleteCharacter(db, alice.id)
  check('删除人物后相关关系级联清理', (await listRelationships(db, novel.id)).length === 0)
  events = await listEvents(db, novel.id)
  check('删除人物后事件参与人同步清理', events.every((e) => !e.characterIds.includes(alice.id)))
  settings = await listWorldSettings(db, novel.id)
  check('删除人物后设定关联人物同步清理', settings.every((s) => !s.characterIds.includes(alice.id)))
  await deleteChapter(db, ch1.id)
  check('删除章节后历史版本一并清理', sqlite.prepare("select count(*) c from revisions where entity_type='chapter' and entity_id=?").get(ch1.id).c === 0)
  await deleteWorldSetting(db, setting1.id)
  const settingRevs = sqlite.prepare("select count(*) c from revisions where entity_type='setting' and entity_id=?").get(setting1.id).c
  check('删除设定后历史版本一并清理', settingRevs === 0)

  console.log('\n== 数据备份 ==')
  const context = { sqlite, drizzle: db, dbPath }
  check('初始备份列表为空', listBackups(dataDir).length === 0)
  const backup = createBackup(context, dataDir)
  check('创建备份生成 .db 文件', backup.filename.endsWith('.db') && fs.existsSync(path.join(dataDir, 'backups', backup.filename)))
  check('备份文件为有效 SQLite 且可打开', (() => {
    const checkDb = new Database(path.join(dataDir, 'backups', backup.filename), { readonly: true })
    const title = checkDb.prepare('select title from novels where id=?').get(novel.id)?.title
    checkDb.close()
    return title === updatedNovel.title
  })())
  check('备份列表返回 1 条', listBackups(dataDir).length === 1)
  deleteBackup(dataDir, backup.filename)
  check('删除备份后列表为空', listBackups(dataDir).length === 0)
  await expectError('拒绝路径穿越的备份文件名', async () => deleteBackup(dataDir, '../novelforge.db'))

  console.log('\n== 外键级联（删除整部小说） ==')
  await deleteNovel(db, novel.id)
  const counts = ['volumes', 'chapters', 'settings', 'characters', 'relationships', 'events', 'revisions', 'tags', 'entity_tags', 'event_characters', 'event_settings', 'event_chapters', 'character_settings']
  for (const table of counts) {
    const c = sqlite.prepare(`select count(*) c from ${table} where novel_id = ?`).get(novel.id).c
    check(`删除小说后 ${table} 清零`, c === 0)
  }

  console.log(failures === 0 ? '\n冒烟测试全部通过 ✓' : `\n${failures} 项检查失败 ✗`)
  process.exitCode = failures === 0 ? 0 : 1
} catch (err) {
  console.error('冒烟测试异常:', err)
  process.exitCode = 1
} finally {
  try {
    sqlite.close()
  } catch {}
  fs.rmSync(tmpDir, { recursive: true, force: true })
}

