import { useMemo, useState } from 'react'
import {
  BookOpen,
  CalendarClock,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { cn, formatDateTime, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { EventDto } from '@shared/ipc.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'
import { EventFormDialog, type EventFormState } from './event-form-dialog.tsx'

/** 剧情事件时间线：按时间顺序值排序，支持按人物筛选与关键词搜索。 */
export function EventsPage() {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const events = useWorkspaceDataStore((s) => s.events)
  const characters = useWorkspaceDataStore((s) => s.characters)
  const settings = useWorkspaceDataStore((s) => s.settings)
  const refreshAll = useWorkspaceDataStore((s) => s.refreshAll)
  const selection = useUiStore((s) => s.selection)
  const select = useUiStore((s) => s.select)
  const pendingCreate = useUiStore((s) => s.pendingCreate)
  const clearCreateRequest = useUiStore((s) => s.clearCreateRequest)

  const [keyword, setKeyword] = useState('')
  const [characterFilter, setCharacterFilter] = useState('all')
  const [formState, setFormState] = useState<EventFormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<EventDto | null>(null)

  const effectiveFormState: EventFormState =
    formState ?? (pendingCreate === 'events' ? { mode: 'create' } : null)

  function closeForm() {
    setFormState(null)
    if (pendingCreate === 'events') clearCreateRequest()
  }

  const characterMap = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const settingMap = useMemo(() => new Map(settings.map((s) => [s.id, s])), [settings])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return events.filter((ev) => {
      if (characterFilter !== 'all' && !ev.characterIds.includes(Number(characterFilter))) return false
      if (!q) return true
      const names = ev.characterIds.map((id) => characterMap.get(id)?.name ?? '').join(' ')
      const settingNames = ev.settingIds.map((id) => settingMap.get(id)?.name ?? '').join(' ')
      return [ev.name, ev.storyTime, ev.location, ev.description, names, settingNames, ...ev.tags]
        .join('\n')
        .toLowerCase()
        .includes(q)
    })
  }, [events, keyword, characterFilter, characterMap, settingMap])

  async function handleDelete() {
    if (!deleteTarget) return
    await unwrap(window.api.events.remove(deleteTarget.id))
    toast.success(`已删除事件「${deleteTarget.name}」`)
    if (selection?.type === 'event' && selection.id === deleteTarget.id) select(null)
    await refreshAll()
  }

  const isFiltering = keyword.trim() !== '' || characterFilter !== 'all'

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        icon={CalendarClock}
        title="剧情事件"
        description="把重要事件放在同一条时间线上，理清虚构时间、参与人物与相关设定。"
        actions={
          <Button onClick={() => setFormState({ mode: 'create' })}>
            <Plus className="size-4" />
            新建事件
          </Button>
        }
      />

      <div className="flex-1 px-8 py-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-48">
              <Select value={characterFilter} onValueChange={setCharacterFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部人物</SelectItem>
                  {characters.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <span className="text-xs text-muted-foreground">
              {filtered.length} 个事件{isFiltering ? ` / 共 ${events.length} 个` : ''}
            </span>
          </div>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索事件、时间、地点、人物…"
              className="pl-8"
            />
          </div>
        </div>

        {events.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="还没有剧情事件"
            description="记录故事里已经发生或计划发生的重要事件，让时间线与人物经历相互印证。"
            className="pt-20"
          >
            <Button className="mt-2" onClick={() => setFormState({ mode: 'create' })}>
              <Plus className="size-4" />
              新建第一个事件
            </Button>
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="没有匹配的剧情事件"
            description="该人物暂时没有符合条件的事件，或换个关键词试试。"
            className="pt-20"
          >
            <Button
              variant="outline"
              className="mt-2"
              onClick={() => {
                setKeyword('')
                setCharacterFilter('all')
              }}
            >
              清除筛选
            </Button>
          </EmptyState>
        ) : (
          <ol className="space-y-0">
            {filtered.map((ev, index) => {
              const active = selection?.type === 'event' && selection.id === ev.id
              const isLast = index === filtered.length - 1
              return (
                <li key={ev.id} className="flex gap-3">
                  <div className="w-32 shrink-0 pt-3 text-right">
                    <div className="text-sm font-medium text-foreground/90">
                      {ev.storyTime || '未标注时间'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      顺序值 {ev.timeOrder}
                    </div>
                  </div>

                  <div className="flex w-4 shrink-0 flex-col items-center pt-4">
                    <span
                      className={cn(
                        'size-2.5 shrink-0 rounded-full border-2 transition-colors',
                        active ? 'border-primary bg-primary' : 'border-primary/50 bg-background',
                      )}
                    />
                    {!isLast ? <span className="mt-1 w-px flex-1 bg-border" /> : null}
                  </div>

                  <article
                    onClick={() => select({ type: 'event', id: ev.id })}
                    className={cn(
                      'group mb-3 min-w-0 flex-1 cursor-pointer rounded-lg border bg-card p-4 transition-all',
                      active
                        ? 'border-primary/60 shadow-sm ring-1 ring-primary/20'
                        : 'border-border hover:border-primary/40 hover:shadow-sm',
                    )}
                  >
                    <div className="mb-1.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold leading-snug">{ev.name}</h3>
                          {ev.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {ev.location ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3.5" />
                              {ev.location}
                            </span>
                          ) : null}
                          <span>更新于 {formatDateTime(ev.updatedAt)}</span>
                        </div>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          title="编辑事件"
                          onClick={() => setFormState({ mode: 'edit', event: ev })}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          title="删除事件"
                          onClick={() => setDeleteTarget(ev)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    <p className="mb-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                      {ev.description || '暂无事件描述。'}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
                      {ev.characterIds.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ev.characterIds.map((id) => {
                            const c = characterMap.get(id)
                            if (!c) return null
                            return (
                              <span
                                key={id}
                                className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground"
                              >
                                <Users className="size-3" />
                                {c.name}
                              </span>
                            )
                          })}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground/70">未关联人物</span>
                      )}
                      <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
                        {ev.settingIds.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Globe className="size-3.5" />
                            {ev.settingIds.length} 项设定
                          </span>
                        ) : null}
                        {ev.chapterIds.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="size-3.5" />
                            {ev.chapterIds.length} 章
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      <EventFormDialog
        novelId={novelId}
        state={effectiveFormState}
        onClose={closeForm}
        onSaved={(saved) => select({ type: 'event', id: saved.id })}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除剧情事件"
        description={
          <>
            即将删除事件「{deleteTarget?.name}」。它与人物、设定、章节之间的关联会一并移除，且无法恢复。
          </>
        }
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await handleDelete()
          } catch (err) {
            toast.error('删除事件失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />
    </div>
  )
}
