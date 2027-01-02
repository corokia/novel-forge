import { create } from 'zustand'

export type WorkspaceSection =
  'overview' | 'settings' | 'characters' | 'relationships' | 'events' | 'volumes'

export type SelectionTarget =
  | { type: 'setting'; id: number }
  | { type: 'character'; id: number }
  | { type: 'relationship'; id: number }
  | { type: 'event'; id: number }
  | { type: 'chapter'; id: number }
  | { type: 'volume'; id: number }

interface UiState {
  rightPanelOpen: boolean
  nav: WorkspaceSection
  selection: SelectionTarget | null
  /** 由概览等入口发起的“打开新建对话框”请求，由目标页面消费后清除 */
  pendingCreate: WorkspaceSection | null
  searchOpen: boolean
  dataDialogOpen: boolean
  settingsOpen: boolean
  /** Editor focus mode: dim paragraphs other than the active one. */
  editorFocusMode: boolean

  toggleRightPanel: () => void
  setRightPanelOpen: (open: boolean) => void
  setNav: (nav: WorkspaceSection) => void
  /** 搜索 / 概览跳转：同时切换栏目并选中目标 */
  focus: (nav: WorkspaceSection, selection: SelectionTarget | null) => void
  select: (selection: SelectionTarget | null) => void
  requestCreate: (section: WorkspaceSection) => void
  clearCreateRequest: () => void
  setSearchOpen: (open: boolean) => void
  setDataDialogOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setEditorFocusMode: (enabled: boolean) => void
  resetWorkspace: () => void
}

export const useUiStore = create<UiState>()((set) => ({
  rightPanelOpen: true,
  nav: 'overview',
  selection: null,
  pendingCreate: null,
  searchOpen: false,
  dataDialogOpen: false,
  settingsOpen: false,
  editorFocusMode: false,

  toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  setNav: (nav) => set({ nav, selection: null, pendingCreate: null }),
  focus: (nav, selection) => set({ nav, selection, pendingCreate: null }),
  select: (selection) => set({ selection }),
  requestCreate: (section) => set({ nav: section, pendingCreate: section, selection: null }),
  clearCreateRequest: () => set({ pendingCreate: null }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setDataDialogOpen: (open) => set({ dataDialogOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setEditorFocusMode: (enabled) => set({ editorFocusMode: enabled }),
  resetWorkspace: () =>
    set({ nav: 'overview', selection: null, pendingCreate: null, searchOpen: false }),
}))
