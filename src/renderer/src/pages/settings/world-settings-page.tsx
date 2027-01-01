import { useMemo, useState } from 'react'
import {
  CalendarClock,
  Globe,
  History,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { formatDateTime, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { WorldSettingDto } from '@shared/ipc.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'
import { RevisionHistoryDialog } from '@/components/revisions/revision-history-dialog.tsx'
import { SettingFormDialog, type SettingFormState } from './setting-form-dialog.tsx'
import { cn } from '@/lib/utils.ts'

/** 世界设定：分类筛选、搜索、卡片列表与增删改、关联、历史版本。 */
export function WorldSettingsPage() {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const settings = useWorkspaceDataStore((s) => s.settings)
  const refreshSettings = useWorkspaceDataStore((s) => s.refreshSettings)
  const refreshCharacters = useWorkspaceDataStore((s) => s.refreshCharacters)
  const refreshEvents = useWorkspaceDataStore((s) => s.refreshEvents)
  const selection = useUiStore((s) => s.selection)
  const select = useUiStore((s) => s.select)
  const pendingCreate = useUiStore((s) => s.pendingCreate)
  const clearCreateRequest = useUiStore((s) => s.clearCreateRequest)

  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [formState, setFormState] = useState<SettingFormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<WorldSettingDto | null>(null)
  const [historyTarget, setHistoryTarget] = useState<WorldSettingDto | null>(null)

  const effectiveFormState: SettingFormState =
    formState ?? (pendingCreate === 'settings' ? { mode: 'create' } : null)

  function closeForm() {
    setFormState(null)
    if (pendingCreate === 'settings') clearCreateRequest()
  }

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of settings) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
  }, [settings])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return settings.filter((item) => {
      if (category !== 'all' && item.category !== category) return false
      if (!q) return true
      return [item.name, item.category, item.summary, item.content, ...item.tags]
        .join('\n')
        .toLowerCase()
        .includes(q)
    })
  }, [settings, keyword, category])

  async function handleDelete() {
    if (!deleteTarget) return
    await unwrap(window.api.worldSettings.remove(deleteTarget.id))
    toast.success(`已删除设定《${deleteTarget.name}》`)
    if (selection?.type === 'setting' && selection.id === deleteTarget.id) select(null)
    await Promise.all([refreshSettings(), refreshCharacters(), refreshEvents()])
  }

  const isFiltering = keyword.trim() !== '' || category !== 'all'

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        icon={Globe}
        title="世界设定"
        description="把世界观拆成可检索、可关联的设定条目，写作时随时查证。"
        actions={
          <Button onClick={() => setFormState({ mode: 'create' })}>
            <Plus className="size-4" />
            新建设定
          </Button>
        }
      />

      <div className="flex-1 px-8 py-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs transition-colors',
                category === 'all'
                  ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              全部 {settings.length}
            </button>
            {categories.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setCategory(name)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs transition-colors',
                  category === name
                    ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {name} {count}
              </button>
            ))}
          </div>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索名称、简述、标签…"
              className="pl-8"
            />
          </div>
        </div>

        {settings.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="还没有世界设定"
            description="先从一个世界背景、一座城或一个组织开始，让故事拥有可以落脚的世界。"
            className="pt-20"
          >
            <Button className="mt-2" onClick={() => setFormState({ mode: 'create' })}>
              <Plus className="size-4" />
              新建第一条设定
            </Button>
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="没有匹配的设定"
            description="换一个关键词，或清除当前的分类筛选。"
            className="pt-20"
          >
            {isFiltering ? (
              <Button
                variant="outline"
                className="mt-2"
                onClick={() => {
                  setKeyword('')
                  setCategory('all')
                }}
              >
                清除筛选
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            {filtered.map((item) => {
              const active = selection?.type === 'setting' && selection.id === item.id
              return (
                <article
                  key={item.id}
                  onClick={() => select({ type: 'setting', id: item.id })}
                  className={cn(
                    'group flex cursor-pointer flex-col rounded-lg border bg-card p-4 transition-all',
                    active
                      ? 'border-primary/60 shadow-sm ring-1 ring-primary/20'
                      : 'border-border hover:border-primary/40 hover:shadow-sm',
                  )}
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Badge variant="outline" className="mb-1.5">
                        {item.category}
                      </Badge>
                      <h3 className="truncate text-base font-semibold leading-snug">{item.name}</h3>
                    </div>
                    <div
                      className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        title="历史版本"
                        onClick={() => setHistoryTarget(item)}
                      >
                        <History className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        title="编辑"
                        onClick={() => setFormState({ mode: 'edit', setting: item })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        title="删除"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <p className="mb-3 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
                    {item.summary || '暂无简述，点击编辑补充详细内容。'}
                  </p>

                  {item.tags.length > 0 ? (
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                      <Tags className="size-3 text-muted-foreground/70" />
                      {item.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="text-xs text-primary/80">
                          #{tag}
                        </span>
                      ))}
                      {item.tags.length > 4 ? (
                        <span className="text-xs text-muted-foreground">+{item.tags.length - 4}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" />
                        {item.characterIds.length} 人物
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3.5" />
                        {item.eventIds.length} 事件
                      </span>
                    </div>
                    <span className="truncate">{formatDateTime(item.updatedAt)}</span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <SettingFormDialog
        novelId={novelId}
        state={effectiveFormState}
        onClose={closeForm}
        onSaved={(saved) => select({ type: 'setting', id: saved.id })}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除世界设定"
        description={
          <>
            即将删除设定《{deleteTarget?.name}》。它与人物、事件之间的关联以及保存的历史版本会一并移除，且无法恢复。
          </>
        }
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await handleDelete()
          } catch (err) {
            toast.error('删除设定失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />

      <RevisionHistoryDialog
        open={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        entityType="setting"
        entityId={historyTarget?.id ?? null}
        entityTitle={historyTarget?.name ?? ''}
        onRestored={async () => {
          await refreshSettings()
        }}
      />
    </div>
  )
}
