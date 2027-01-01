import { app, shell } from 'electron'
import type { DatabaseContext } from '../db/index.ts'
import type { AppDatabase } from '../db/index.ts'
import { ipcHandle } from './register.ts'
import {
  BackupFilenameSchema,
  ChapterCreateSchema,
  ChapterReorderSchema,
  ChapterUpdateSchema,
  CharacterCreateSchema,
  CharacterUpdateSchema,
  EventCreateSchema,
  EventUpdateSchema,
  IdSchema,
  NovelCreateSchema,
  NovelIdSchema,
  NovelUpdateSchema,
  PreferencesPatchSchema,
  RelationshipCreateSchema,
  RelationshipUpdateSchema,
  RevisionCreateSchema,
  RevisionListSchema,
  SearchQuerySchema,
  VolumeCreateSchema,
  VolumeReorderSchema,
  VolumeUpdateSchema,
  WorldSettingCreateSchema,
  WorldSettingUpdateSchema,
} from './schemas.ts'
import {
  createNovel,
  deleteNovel,
  getNovel,
  listNovels,
  updateNovel,
} from '../db/repositories/novels.ts'
import { getPreferences, setPreferences } from '../db/repositories/preferences.ts'
import {
  createWorldSetting,
  deleteWorldSetting,
  listWorldSettings,
  updateWorldSetting,
} from '../db/repositories/world-settings.ts'
import {
  createCharacter,
  deleteCharacter,
  listCharacters,
  updateCharacter,
} from '../db/repositories/characters.ts'
import {
  createRelationship,
  deleteRelationship,
  listRelationships,
  updateRelationship,
} from '../db/repositories/relationships.ts'
import {
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
} from '../db/repositories/events.ts'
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
} from '../db/repositories/volumes.ts'
import {
  createRevision,
  listRevisions,
  restoreRevision,
} from '../db/repositories/revisions.ts'
import { searchNovel } from '../db/repositories/search.ts'
import {
  backupDirectory,
  createBackup,
  deleteBackup,
  listBackups,
  restoreBackup,
} from '../db/repositories/backup.ts'
import { IpcChannel } from '../../shared/ipc.ts'

export interface IpcRegistration {
  db: AppDatabase
  context: DatabaseContext
  dataDir: string
}

export function registerIpc({ db, context, dataDir }: IpcRegistration): void {
  ipcHandle(IpcChannel.MetaInfo, null, () => ({
    name: 'NovelForge',
    version: app.getVersion(),
    dataDir,
    dbPath: context.dbPath,
    platform: process.platform,
  }))

  // ============ 小说 ============
  ipcHandle(IpcChannel.NovelsList, null, () => listNovels(db))
  ipcHandle(IpcChannel.NovelsGet, IdSchema, ({ id }) => getNovel(db, id))
  ipcHandle(IpcChannel.NovelsCreate, NovelCreateSchema, (input) => createNovel(db, input))
  ipcHandle(IpcChannel.NovelsUpdate, NovelUpdateSchema, (input) => updateNovel(db, input))
  ipcHandle(IpcChannel.NovelsDelete, IdSchema, ({ id }) => deleteNovel(db, id))

  // ============ 软件设置 ============
  ipcHandle(IpcChannel.PreferencesGet, null, () => getPreferences(db))
  ipcHandle(IpcChannel.PreferencesSet, PreferencesPatchSchema, (patch) => setPreferences(db, patch))

  // ============ 世界设定 ============
  ipcHandle(IpcChannel.WorldSettingsList, NovelIdSchema, ({ novelId }) => listWorldSettings(db, novelId))
  ipcHandle(IpcChannel.WorldSettingsCreate, WorldSettingCreateSchema, (input) =>
    createWorldSetting(db, input),
  )
  ipcHandle(IpcChannel.WorldSettingsUpdate, WorldSettingUpdateSchema, (input) =>
    updateWorldSetting(db, input),
  )
  ipcHandle(IpcChannel.WorldSettingsDelete, IdSchema, ({ id }) => deleteWorldSetting(db, id))

  // ============ 人物档案 ============
  ipcHandle(IpcChannel.CharactersList, NovelIdSchema, ({ novelId }) => listCharacters(db, novelId))
  ipcHandle(IpcChannel.CharactersCreate, CharacterCreateSchema, (input) => createCharacter(db, input))
  ipcHandle(IpcChannel.CharactersUpdate, CharacterUpdateSchema, (input) => updateCharacter(db, input))
  ipcHandle(IpcChannel.CharactersDelete, IdSchema, ({ id }) => deleteCharacter(db, id))

  // ============ 人物关系 ============
  ipcHandle(IpcChannel.RelationshipsList, NovelIdSchema, ({ novelId }) => listRelationships(db, novelId))
  ipcHandle(IpcChannel.RelationshipsCreate, RelationshipCreateSchema, (input) =>
    createRelationship(db, input),
  )
  ipcHandle(IpcChannel.RelationshipsUpdate, RelationshipUpdateSchema, (input) =>
    updateRelationship(db, input),
  )
  ipcHandle(IpcChannel.RelationshipsDelete, IdSchema, ({ id }) => deleteRelationship(db, id))

  // ============ 剧情事件 ============
  ipcHandle(IpcChannel.EventsList, NovelIdSchema, ({ novelId }) => listEvents(db, novelId))
  ipcHandle(IpcChannel.EventsCreate, EventCreateSchema, (input) => createEvent(db, input))
  ipcHandle(IpcChannel.EventsUpdate, EventUpdateSchema, (input) => updateEvent(db, input))
  ipcHandle(IpcChannel.EventsDelete, IdSchema, ({ id }) => deleteEvent(db, id))

  // ============ 卷章 ============
  ipcHandle(IpcChannel.VolumesList, NovelIdSchema, ({ novelId }) => listVolumes(db, novelId))
  ipcHandle(IpcChannel.VolumesCreate, VolumeCreateSchema, (input) => createVolume(db, input))
  ipcHandle(IpcChannel.VolumesUpdate, VolumeUpdateSchema, (input) => updateVolume(db, input))
  ipcHandle(IpcChannel.VolumesDelete, IdSchema, ({ id }) => deleteVolume(db, id))
  ipcHandle(IpcChannel.VolumesReorder, VolumeReorderSchema, (input) => reorderVolumes(db, input))

  ipcHandle(IpcChannel.ChaptersList, NovelIdSchema, ({ novelId }) => listChapters(db, novelId))
  ipcHandle(IpcChannel.ChaptersGet, IdSchema, ({ id }) => getChapter(db, id))
  ipcHandle(IpcChannel.ChaptersCreate, ChapterCreateSchema, (input) => createChapter(db, input))
  ipcHandle(IpcChannel.ChaptersUpdate, ChapterUpdateSchema, (input) => updateChapter(db, input))
  ipcHandle(IpcChannel.ChaptersDelete, IdSchema, ({ id }) => deleteChapter(db, id))
  ipcHandle(IpcChannel.ChaptersReorder, ChapterReorderSchema, (input) => reorderChapters(db, input))

  // ============ 历史版本 ============
  ipcHandle(IpcChannel.RevisionsList, RevisionListSchema, (input) => listRevisions(db, input))
  ipcHandle(IpcChannel.RevisionsCreate, RevisionCreateSchema, (input) => createRevision(db, input))
  ipcHandle(IpcChannel.RevisionsRestore, IdSchema, ({ id }) => restoreRevision(db, id))

  // ============ 全局搜索 ============
  ipcHandle(IpcChannel.SearchQuery, SearchQuerySchema, ({ novelId, query }) =>
    searchNovel(db, novelId, query),
  )

  // ============ 数据备份 ============
  ipcHandle(IpcChannel.BackupsList, null, () => listBackups(dataDir))
  ipcHandle(IpcChannel.BackupsCreate, null, () => createBackup(context, dataDir))
  ipcHandle(IpcChannel.BackupsRestore, BackupFilenameSchema, ({ filename }) => {
    restoreBackup(context, dataDir, filename)
    // 数据库文件已被替换，延迟重启应用以重新打开恢复后的数据。
    setTimeout(() => {
      app.relaunch()
      app.exit(0)
    }, 500)
    return { restarting: true }
  })
  ipcHandle(IpcChannel.BackupsDelete, BackupFilenameSchema, ({ filename }) => {
    if (filename.startsWith('.')) {
      return deleteBackup(dataDir, filename)
    }
    return deleteBackup(dataDir, filename)
  })
  ipcHandle(IpcChannel.BackupsReveal, null, async () => {
    const dir = backupDirectory(dataDir)
    const error = await shell.openPath(dir)
    return { opened: !error }
  })
}
