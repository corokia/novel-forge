import {
  BookMarked,
  BookText,
  CalendarClock,
  DatabaseBackup,
  Globe,
  LayoutDashboard,
  Network,
  Search,
  Settings,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore, type WorkspaceSection } from '@/stores/ui.ts'
import { NovelStatusLabels } from '@shared/ipc.ts'
import { Badge } from '@/components/ui/badge.tsx'

export type WorkspaceNavId = WorkspaceSection

export const WorkspaceNavItems: { id: WorkspaceSection; label: string; icon: typeof Globe }[] = [
  { id: 'overview', label: '创作概览', icon: LayoutDashboard },
  { id: 'settings', label: '世界设定', icon: Globe },
  { id: 'characters', label: '人物档案', icon: Users },
  { id: 'relationships', label: '人物关系', icon: Network },
  { id: 'events', label: '剧情事件', icon: CalendarClock },
  { id: 'volumes', label: '卷章管理', icon: BookText },
]

interface WorkspaceSidebarProps {
  active: WorkspaceNavId
  onNavigate: (id: WorkspaceNavId) => void
}

/** 左侧导航栏：品牌、当前小说、导航菜单与底部工具入口。 */
export function WorkspaceSidebar({ active, onNavigate }: WorkspaceSidebarProps) {
  const currentNovel = useNovelsStore((s) =>
    s.currentNovelId ? s.novels.find((n) => n.id === s.currentNovelId) : null,
  )
  const setCurrent = useNovelsStore((s) => s.setCurrent)
  const setSearchOpen = useUiStore((s) => s.setSearchOpen)
  const setDataDialogOpen = useUiStore((s) => s.setDataDialogOpen)
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen)

  return (
    <aside className="flex w-[220px] shrink-0 flex-col border-r border-border bg-sidebar">
      {/* 品牌区 */}
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <div className="flex size-8 items-center justify-center rounded-md bg-accent">
          <BookMarked className="size-4.5 text-primary" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-wide">NovelForge</div>
          <div className="text-[10px] text-muted-foreground">小说创作工作台</div>
        </div>
      </div>

      {/* 当前小说 + 切换入口（点击返回书库） */}
      <div className="px-3 pt-2">
        <button
          className={cn(
            'w-full rounded-md border border-border/80 bg-card px-3 py-2.5 text-left transition-colors',
            'hover:border-primary/40 hover:bg-accent/60',
          )}
          title="点击返回书库，切换小说"
          onClick={() => setCurrent(null)}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium">
              {currentNovel?.title ?? '未选择小说'}
            </span>
            <Badge variant="default" className="shrink-0 text-[10px]">
              {currentNovel ? NovelStatusLabels[currentNovel.status] : '—'}
            </Badge>
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {currentNovel?.genre ? currentNovel.genre : '点击切换小说'}
          </div>
        </button>
      </div>

      {/* 导航菜单 */}
      <nav className="mt-4 flex-1 space-y-0.5 px-3">
        {WorkspaceNavItems.map((item) => {
          const Icon = item.icon
          const isActive = active === item.id
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={cn(
                'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
                isActive
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-foreground/75 hover:bg-secondary hover:text-foreground',
              )}
            >
              <Icon className={cn('size-4', isActive ? 'text-primary' : 'text-muted-foreground')} />
              {item.label}
            </button>
          )
        })}
      </nav>

      {/* 底部工具入口 */}
      <div className="space-y-0.5 border-t border-border px-3 py-3">
        {[
          { label: '全局搜索', icon: Search, hint: 'Ctrl+K', onClick: () => setSearchOpen(true) },
          {
            label: '数据管理',
            icon: DatabaseBackup,
            hint: '备份与恢复',
            onClick: () => setDataDialogOpen(true),
          },
          { label: '软件设置', icon: Settings, hint: '写作偏好', onClick: () => setSettingsOpen(true) },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              onClick={item.onClick}
              title={`${item.label}（${item.hint}）`}
              className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-foreground/75 transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Icon className="size-4 text-muted-foreground" />
              {item.label}
            </button>
          )
        })}
      </div>
    </aside>
  )
}
