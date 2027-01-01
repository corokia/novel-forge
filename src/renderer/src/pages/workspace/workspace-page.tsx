import { useEffect } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import { WorkspaceSidebar } from '@/components/layout/workspace-sidebar.tsx'
import { RightPanel } from '@/components/layout/right-panel.tsx'
import { Button } from '@/components/ui/button.tsx'
import { SearchDialog } from '@/components/search/search-dialog.tsx'
import { OverviewPage } from '@/pages/overview/overview-page.tsx'
import { WorldSettingsPage } from '@/pages/settings/world-settings-page.tsx'
import { CharactersPage } from '@/pages/characters/characters-page.tsx'
import { RelationshipsPage } from '@/pages/relationships/relationships-page.tsx'
import { EventsPage } from '@/pages/events/events-page.tsx'
import { VolumesPage } from '@/pages/volumes/volumes-page.tsx'

/** 三栏工作台：左侧导航 + 主工作区 + 右侧上下文详情面板。 */
export function WorkspacePage() {
  const currentNovelId = useNovelsStore((s) => s.currentNovelId)
  const novels = useNovelsStore((s) => s.novels)
  const loaded = useNovelsStore((s) => s.loaded)
  const setCurrent = useNovelsStore((s) => s.setCurrent)

  const nav = useUiStore((s) => s.nav)
  const setNav = useUiStore((s) => s.setNav)
  const setRightPanelOpen = useUiStore((s) => s.setRightPanelOpen)
  const setSearchOpen = useUiStore((s) => s.setSearchOpen)

  const loadData = useWorkspaceDataStore((s) => s.load)
  const loading = useWorkspaceDataStore((s) => s.loading)
  const error = useWorkspaceDataStore((s) => s.error)

  const novel = novels.find((n) => n.id === currentNovelId)

  // 当前小说可能已被删除：安全兜底，回到书库
  useEffect(() => {
    if (loaded && currentNovelId !== null && !novel) {
      setCurrent(null)
    }
  }, [loaded, currentNovelId, novel, setCurrent])

  // 进入工作台或切换小说时加载全部业务数据
  useEffect(() => {
    if (currentNovelId !== null) void loadData(currentNovelId)
  }, [currentNovelId, loadData])

  // 写作页面为编辑区让出空间，进入卷章管理时默认收起右侧面板
  useEffect(() => {
    if (nav === 'volumes') setRightPanelOpen(false)
  }, [nav, setRightPanelOpen])

  // 全局快捷键 Ctrl/Cmd + K 打开全局搜索
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setSearchOpen])

  if (!novel) return null

  return (
    <div className="flex h-full">
      <WorkspaceSidebar active={nav} onNavigate={setNav} />
      <main
        className={
          nav === 'volumes'
            ? 'min-w-0 flex-1 overflow-hidden'
            : 'min-w-0 flex-1 overflow-y-auto'
        }
      >
        {error && !loading ? (
          <div className="flex h-full items-center justify-center p-8">
            <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
              <AlertCircle className="mx-auto mb-3 size-6 text-destructive" />
              <h2 className="mb-1.5 text-base font-semibold">创作数据加载失败</h2>
              <p className="mb-4 text-sm break-words text-muted-foreground">{error}</p>
              <Button onClick={() => void loadData(novel.id)}>
                <RefreshCw className="size-4" />
                重新加载
              </Button>
            </div>
          </div>
        ) : nav === 'overview' ? (
          <OverviewPage />
        ) : nav === 'settings' ? (
          <WorldSettingsPage />
        ) : nav === 'characters' ? (
          <CharactersPage />
        ) : nav === 'relationships' ? (
          <RelationshipsPage />
        ) : nav === 'events' ? (
          <EventsPage />
        ) : (
          <VolumesPage />
        )}
      </main>
      <RightPanel />
      <SearchDialog />
    </div>
  )
}
