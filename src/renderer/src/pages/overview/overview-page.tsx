import {
  BookOpen,
  BookText,
  CalendarClock,
  FilePlus2,
  Globe,
  Hourglass,
  LayoutDashboard,
  Network,
  Plus,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore, type WorkspaceSection } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { formatDateTime, formatWordCount } from '@/lib/utils.ts'

/** 创作概览：当前小说的数据总览、快捷创建入口、最近编辑与最近更新的设定。 */
export function OverviewPage() {
  const novel = useNovelsStore((s) => s.novels.find((n) => n.id === s.currentNovelId) ?? null)
  const { settings, characters, relationships, events, volumes, chapters, loading } =
    useWorkspaceDataStore()
  const focus = useUiStore((s) => s.focus)
  const requestCreate = useUiStore((s) => s.requestCreate)

  if (!novel) return null

  const totalWords = chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0)
  const recentChapters = [...chapters].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5)
  const recentSettings = [...settings].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5)

  const stats: { label: string; value: string; hint: string; icon: LucideIcon }[] = [
    {
      label: '总字数',
      value: formatWordCount(totalWords),
      hint: `${volumes.length} 卷 · ${chapters.length} 章`,
      icon: BookOpen,
    },
    { label: '章节', value: String(chapters.length), hint: '已创建的章节', icon: BookText },
    { label: '人物', value: String(characters.length), hint: '人物档案', icon: Users },
    { label: '世界设定', value: String(settings.length), hint: '设定条目', icon: Globe },
    { label: '剧情事件', value: String(events.length), hint: '时间线事件', icon: CalendarClock },
    { label: '人物关系', value: String(relationships.length), hint: '已记录的关系', icon: Network },
  ]

  const quickCreate: { label: string; section: WorkspaceSection; icon: LucideIcon }[] = [
    { label: '新建人物', section: 'characters', icon: UserPlus },
    { label: '新建设定', section: 'settings', icon: Globe },
    { label: '新建事件', section: 'events', icon: CalendarClock },
    { label: '新建章节', section: 'volumes', icon: FilePlus2 },
  ]

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        icon={LayoutDashboard}
        title="创作概览"
        description={`《${novel.title}》的创作全貌，一眼掌握字数、资料与最近动态。`}
      />

      <div className="flex-1 space-y-6 px-8 py-6">
        {loading && chapters.length === 0 && characters.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <Hourglass className="size-4 animate-pulse" />
            正在加载创作数据…
          </div>
        ) : null}

        {/* 统计卡片 */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
          {stats.map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="rounded-lg border border-border bg-card px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{stat.label}</span>
                  <Icon className="size-4 text-primary/70" />
                </div>
                <div className="mt-2 font-serif text-2xl font-semibold tracking-tight tabular-nums">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">{stat.hint}</div>
              </div>
            )
          })}
        </section>

        {/* 快捷创建 */}
        <section className="rounded-lg border border-border bg-card px-4 py-4">
          <div className="mb-3 flex items-center gap-2">
            <Plus className="size-4 text-primary" />
            <h2 className="text-sm font-semibold">快速开始</h2>
            <span className="text-xs text-muted-foreground">直接创建常用内容</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {quickCreate.map((item) => {
              const Icon = item.icon
              return (
                <Button
                  key={item.section}
                  variant="outline"
                  className="gap-2 bg-background"
                  onClick={() => requestCreate(item.section)}
                >
                  <Icon className="size-4 text-primary" />
                  {item.label}
                </Button>
              )
            })}
          </div>
        </section>

        {/* 最近动态 */}
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <BookText className="size-4 text-primary" />
                <h2 className="text-sm font-semibold">最近编辑的章节</h2>
              </div>
              <Button size="sm" variant="ghost" onClick={() => focus('volumes', null)}>
                查看全部
              </Button>
            </div>
            {recentChapters.length === 0 ? (
              <EmptyState
                icon={BookText}
                title="还没有章节"
                description="创建分卷与第一章，开始把故事写下来。"
                className="px-6 py-10"
              >
                <Button size="sm" variant="outline" onClick={() => requestCreate('volumes')}>
                  <Plus className="size-3.5" />
                  新建章节
                </Button>
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentChapters.map((chapter) => (
                  <li key={chapter.id}>
                    <button
                      type="button"
                      onClick={() => focus('volumes', { type: 'chapter', id: chapter.id })}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/45"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{chapter.title}</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {formatWordCount(chapter.wordCount)} 字 · {formatDateTime(chapter.updatedAt)}
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {chapter.wordCount > 0 ? '写作中' : '待落笔'}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Globe className="size-4 text-primary" />
                <h2 className="text-sm font-semibold">最近更新的设定</h2>
              </div>
              <Button size="sm" variant="ghost" onClick={() => focus('settings', null)}>
                查看全部
              </Button>
            </div>
            {recentSettings.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="还没有世界设定"
                description="从世界背景、地理区域或势力组织开始搭建舞台。"
                className="px-6 py-10"
              >
                <Button size="sm" variant="outline" onClick={() => requestCreate('settings')}>
                  <Plus className="size-3.5" />
                  新建设定
                </Button>
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentSettings.map((setting) => (
                  <li key={setting.id}>
                    <button
                      type="button"
                      onClick={() => focus('settings', { type: 'setting', id: setting.id })}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/45"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{setting.name}</div>
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {setting.summary || '暂无简述'} · {formatDateTime(setting.updatedAt)}
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {setting.category}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
