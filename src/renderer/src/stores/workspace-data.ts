import { create } from 'zustand'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import type {
  ChapterSummaryDto,
  CharacterDto,
  EventDto,
  RelationshipDto,
  VolumeDto,
  WorldSettingDto,
} from '@shared/ipc.ts'

interface WorkspaceDataState {
  novelId: number | null
  loading: boolean
  error: string | null
  settings: WorldSettingDto[]
  characters: CharacterDto[]
  relationships: RelationshipDto[]
  events: EventDto[]
  volumes: VolumeDto[]
  chapters: ChapterSummaryDto[]

  load: (novelId: number) => Promise<void>
  refreshSettings: () => Promise<void>
  refreshCharacters: () => Promise<void>
  refreshRelationships: () => Promise<void>
  refreshEvents: () => Promise<void>
  refreshVolumes: () => Promise<void>
  refreshChapters: () => Promise<void>
  refreshAll: () => Promise<void>
  patchChapter: (chapter: ChapterSummaryDto) => void
}

let loadToken = 0

function reportError(title: string, err: unknown): void {
  toast.error(title, { description: err instanceof Error ? err.message : String(err) })
}

/** 当前小说的全部业务数据缓存：各页面与右侧详情面板共享，修改后按需刷新。 */
export const useWorkspaceDataStore = create<WorkspaceDataState>()((set, get) => ({
  novelId: null,
  loading: false,
  error: null,
  settings: [],
  characters: [],
  relationships: [],
  events: [],
  volumes: [],
  chapters: [],

  load: async (novelId) => {
    const token = ++loadToken
    if (get().novelId !== novelId) {
      set({
        novelId,
        loading: true,
        error: null,
        settings: [],
        characters: [],
        relationships: [],
        events: [],
        volumes: [],
        chapters: [],
      })
    } else {
      set({ loading: true, error: null })
    }

    try {
      const [settings, characters, relationships, events, volumes, chapters] = await Promise.all([
        unwrap(window.api.worldSettings.list(novelId)),
        unwrap(window.api.characters.list(novelId)),
        unwrap(window.api.relationships.list(novelId)),
        unwrap(window.api.events.list(novelId)),
        unwrap(window.api.volumes.list(novelId)),
        unwrap(window.api.chapters.list(novelId)),
      ])
      if (token !== loadToken) return
      set({
        loading: false,
        settings,
        characters,
        relationships,
        events,
        volumes,
        chapters,
      })
    } catch (err) {
      if (token !== loadToken) return
      set({ loading: false, error: err instanceof Error ? err.message : String(err) })
      reportError('加载创作数据失败', err)
    }
  },

  refreshSettings: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const settings = await unwrap(window.api.worldSettings.list(novelId))
      if (get().novelId === novelId) set({ settings })
    } catch (err) {
      reportError('刷新世界设定失败', err)
    }
  },

  refreshCharacters: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const characters = await unwrap(window.api.characters.list(novelId))
      if (get().novelId === novelId) set({ characters })
    } catch (err) {
      reportError('刷新人物档案失败', err)
    }
  },

  refreshRelationships: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const relationships = await unwrap(window.api.relationships.list(novelId))
      if (get().novelId === novelId) set({ relationships })
    } catch (err) {
      reportError('刷新人物关系失败', err)
    }
  },

  refreshEvents: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const events = await unwrap(window.api.events.list(novelId))
      if (get().novelId === novelId) set({ events })
    } catch (err) {
      reportError('刷新剧情事件失败', err)
    }
  },

  refreshVolumes: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const volumes = await unwrap(window.api.volumes.list(novelId))
      if (get().novelId === novelId) set({ volumes })
    } catch (err) {
      reportError('刷新分卷失败', err)
    }
  },

  refreshChapters: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    try {
      const chapters = await unwrap(window.api.chapters.list(novelId))
      if (get().novelId === novelId) set({ chapters })
    } catch (err) {
      reportError('刷新章节列表失败', err)
    }
  },

  refreshAll: async () => {
    const novelId = get().novelId
    if (novelId === null) return
    await Promise.all([
      get().refreshSettings(),
      get().refreshCharacters(),
      get().refreshRelationships(),
      get().refreshEvents(),
      get().refreshVolumes(),
      get().refreshChapters(),
    ])
  },

  patchChapter: (chapter) =>
    set((state) => ({
      chapters: state.chapters.map((c) => (c.id === chapter.id ? { ...c, ...chapter } : c)),
    })),
}))
