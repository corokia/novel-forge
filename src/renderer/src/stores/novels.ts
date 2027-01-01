import { create } from 'zustand'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { useUiStore } from '@/stores/ui.ts'
import type { NovelCreateInput, NovelDto, NovelUpdateInput } from '@shared/ipc.ts'

interface NovelsState {
  novels: NovelDto[]
  /** 当前进入创作工作台的小说；null 表示在书库页 */
  currentNovelId: number | null
  /** 首次列表加载是否完成 */
  loaded: boolean
  loading: boolean
  load: () => Promise<void>
  setCurrent: (id: number | null) => void
  create: (input: NovelCreateInput) => Promise<NovelDto>
  update: (input: NovelUpdateInput) => Promise<NovelDto>
  remove: (id: number) => Promise<void>
}

export const useNovelsStore = create<NovelsState>()((set, get) => ({
  novels: [],
  currentNovelId: null,
  loaded: false,
  loading: false,

  load: async () => {
    if (get().loading) return
    set({ loading: true })
    try {
      const novels = await unwrap(window.api.novels.list())
      set({ novels, loaded: true, loading: false })
    } catch (err) {
      set({ loading: false })
      toast.error('加载小说列表失败', { description: err instanceof Error ? err.message : String(err) })
    }
  },

  setCurrent: (id) => {
    if (get().currentNovelId !== id) {
      useUiStore.getState().resetWorkspace()
    }
    set({ currentNovelId: id })
    // 返回书库时刷新列表，让最近创作时间与排序保持准确
    if (id === null) void get().load()
  },

  create: async (input) => {
    const novel = await unwrap(window.api.novels.create(input))
    set((state) => ({ novels: [novel, ...state.novels] }))
    return novel
  },

  update: async (input) => {
    const novel = await unwrap(window.api.novels.update(input))
    set((state) => ({
      novels: state.novels.map((n) => (n.id === novel.id ? novel : n)),
    }))
    return novel
  },

  remove: async (id) => {
    const target = get().novels.find((n) => n.id === id)
    await unwrap(window.api.novels.remove(id))
    set((state) => ({
      novels: state.novels.filter((n) => n.id !== id),
      currentNovelId: state.currentNovelId === id ? null : state.currentNovelId,
    }))
    toast.success(`已删除《${target?.title ?? '未命名小说'}》`)
  },
}))
