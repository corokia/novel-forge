import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel } from '../shared/ipc.ts'
import type {
  AppPreferences,
  ChapterCreateInput,
  ChapterReorderInput,
  ChapterUpdateInput,
  CharacterCreateInput,
  CharacterUpdateInput,
  EventCreateInput,
  EventUpdateInput,
  NovelforgeApi,
  NovelCreateInput,
  NovelUpdateInput,
  RelationshipCreateInput,
  RelationshipUpdateInput,
  RevisionCreateInput,
  RevisionListInput,
  VolumeCreateInput,
  VolumeUpdateInput,
  WorldSettingCreateInput,
  WorldSettingUpdateInput,
} from '../shared/ipc.ts'

/**
 * 渲染进程桥接层：仅透传 IPC 调用，不包含任何业务逻辑。
 * sandbox 模式下 preload 只能使用 electron 的受控 API（contextBridge / ipcRenderer）。
 */
const api: NovelforgeApi = {
  meta: {
    info: () => ipcRenderer.invoke(IpcChannel.MetaInfo),
  },
  novels: {
    list: () => ipcRenderer.invoke(IpcChannel.NovelsList),
    get: (id: number) => ipcRenderer.invoke(IpcChannel.NovelsGet, { id }),
    create: (input: NovelCreateInput) => ipcRenderer.invoke(IpcChannel.NovelsCreate, input),
    update: (input: NovelUpdateInput) => ipcRenderer.invoke(IpcChannel.NovelsUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.NovelsDelete, { id }),
  },
  preferences: {
    get: () => ipcRenderer.invoke(IpcChannel.PreferencesGet),
    set: (patch: Partial<AppPreferences>) => ipcRenderer.invoke(IpcChannel.PreferencesSet, patch),
  },
  worldSettings: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.WorldSettingsList, { novelId }),
    create: (input: WorldSettingCreateInput) =>
      ipcRenderer.invoke(IpcChannel.WorldSettingsCreate, input),
    update: (input: WorldSettingUpdateInput) =>
      ipcRenderer.invoke(IpcChannel.WorldSettingsUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.WorldSettingsDelete, { id }),
  },
  characters: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.CharactersList, { novelId }),
    create: (input: CharacterCreateInput) => ipcRenderer.invoke(IpcChannel.CharactersCreate, input),
    update: (input: CharacterUpdateInput) => ipcRenderer.invoke(IpcChannel.CharactersUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.CharactersDelete, { id }),
  },
  relationships: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.RelationshipsList, { novelId }),
    create: (input: RelationshipCreateInput) =>
      ipcRenderer.invoke(IpcChannel.RelationshipsCreate, input),
    update: (input: RelationshipUpdateInput) =>
      ipcRenderer.invoke(IpcChannel.RelationshipsUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.RelationshipsDelete, { id }),
  },
  events: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.EventsList, { novelId }),
    create: (input: EventCreateInput) => ipcRenderer.invoke(IpcChannel.EventsCreate, input),
    update: (input: EventUpdateInput) => ipcRenderer.invoke(IpcChannel.EventsUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.EventsDelete, { id }),
  },
  volumes: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.VolumesList, { novelId }),
    create: (input: VolumeCreateInput) => ipcRenderer.invoke(IpcChannel.VolumesCreate, input),
    update: (input: VolumeUpdateInput) => ipcRenderer.invoke(IpcChannel.VolumesUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.VolumesDelete, { id }),
    reorder: (input: { id: number; orderedIds: number[] }) =>
      ipcRenderer.invoke(IpcChannel.VolumesReorder, input),
  },
  chapters: {
    list: (novelId: number) => ipcRenderer.invoke(IpcChannel.ChaptersList, { novelId }),
    get: (id: number) => ipcRenderer.invoke(IpcChannel.ChaptersGet, { id }),
    create: (input: ChapterCreateInput) => ipcRenderer.invoke(IpcChannel.ChaptersCreate, input),
    update: (input: ChapterUpdateInput) => ipcRenderer.invoke(IpcChannel.ChaptersUpdate, input),
    remove: (id: number) => ipcRenderer.invoke(IpcChannel.ChaptersDelete, { id }),
    reorder: (input: ChapterReorderInput) => ipcRenderer.invoke(IpcChannel.ChaptersReorder, input),
  },
  revisions: {
    list: (input: RevisionListInput) => ipcRenderer.invoke(IpcChannel.RevisionsList, input),
    create: (input: RevisionCreateInput) => ipcRenderer.invoke(IpcChannel.RevisionsCreate, input),
    restore: (id: number) => ipcRenderer.invoke(IpcChannel.RevisionsRestore, { id }),
  },
  search: {
    query: (novelId: number, query: string) =>
      ipcRenderer.invoke(IpcChannel.SearchQuery, { novelId, query }),
  },
  backups: {
    list: () => ipcRenderer.invoke(IpcChannel.BackupsList),
    create: () => ipcRenderer.invoke(IpcChannel.BackupsCreate),
    restore: (filename: string) => ipcRenderer.invoke(IpcChannel.BackupsRestore, { filename }),
    remove: (filename: string) => ipcRenderer.invoke(IpcChannel.BackupsDelete, { filename }),
    reveal: () => ipcRenderer.invoke(IpcChannel.BackupsReveal),
  },
}

contextBridge.exposeInMainWorld('api', api)
