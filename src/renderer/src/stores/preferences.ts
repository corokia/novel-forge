import { create } from 'zustand'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { DefaultPreferences, type AppPreferences } from '@shared/ipc.ts'

interface PreferencesState {
  preferences: AppPreferences
  loaded: boolean
  load: () => Promise<void>
  update: (patch: Partial<AppPreferences>) => Promise<AppPreferences>
}

/** 软件设置（编辑器字体、字号、自动保存延迟），持久化在主进程的 app_settings 表。 */
export const usePreferencesStore = create<PreferencesState>()((set) => ({
  preferences: { ...DefaultPreferences },
  loaded: false,

  load: async () => {
    try {
      const preferences = await unwrap(window.api.preferences.get())
      set({ preferences, loaded: true })
    } catch (err) {
      set({ loaded: true })
      toast.error('加载软件设置失败', {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  },

  update: async (patch) => {
    const preferences = await unwrap(window.api.preferences.set(patch))
    set({ preferences })
    return preferences
  },
}))
