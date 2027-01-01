import { useMemo, useState } from 'react'
import { Network, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { cn, formatDateTime, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import { CharacterStates, type CharacterDto, type CharacterState } from '@shared/ipc.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'
import { CharacterFormDialog, type CharacterFormState } from './character-form-dialog.tsx'

function stateVariant(state: CharacterState): 'success' | 'warning' | 'outline' | 'default' {
  if (state === '正常') return 'success'
  if (state === '失踪') return 'warning'
  if (state === '死亡') return 'outline'
  return 'default'
}

const AVATAR_TONES = [
  'bg-[#e7dfd0] text-[#7a6548]',
  'bg-[#dbe4dd] text-[#4f6f5b]',
  'bg-[#dde1ea] text-[#53627f]',
  'bg-[#eadfe0] text-[#7c565b]',
  'bg-[#e8e2d3] text-[#7b6b45]',
]

/** 人物档案：搜索、状态筛选、完整档案编辑，关联设定并在右侧查看关系网络。 */
export function CharactersPage() {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const characters = useWorkspaceDataStore((s) => s.characters)
  const relationships = useWorkspaceDataStore((s) => s.relationships)
  const refreshAll = useWorkspaceDataStore((s) => s.refreshAll)
  const selection = useUiStore((s) => s.selection)
  const select = useUiStore((s) => s.select)
  const pendingCreate = useUiStore((s) => s.pendingCreate)
  const clearCreateRequest = useUiStore((s) => s.clearCreateRequest)

  const [keyword, setKeyword] = useState('')
  const [stateFilter, setStateFilter] = useState<'all' | CharacterState>('all')
  const [formState, setFormState] = useState<CharacterFormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<CharacterDto | null>(null)

  const effectiveFormState: CharacterFormState =
    formState ?? (pendingCreate === 'characters' ? { mode: 'create' } : null)

  function closeForm() {
    setFormState(null)
    if (pendingCreate === 'characters') clearCreateRequest()
  }

  const relationCount = useMemo(() => {
    const map = new Map<number, number>()
    for (const rel of relationships) {
      map.set(rel.sourceId, (map.get(rel.sourceId) ?? 0) + 1)
      map.set(rel.targetId, (map.get(rel.targetId) ?? 0) + 1)
    }
    return map
  }, [relationships])

  const stateCounts = useMemo(() => {
    const map = new Map<CharacterState, number>()
    for (const c of characters) map.set(c.currentState, (map.get(c.currentState) ?? 0) + 1)
    return map
  }, [characters])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return characters.filter((c) => {
      if (stateFilter !== 'all' && c.currentState !== stateFilter) return false
      if (!q) return true
      return [
        c.name,
        c.aliases,
        c.identity,
        c.faction,
        c.appearance,
        c.personality,
        c.background,
        c.abilities,
        c.possessions,
        c.notes,
        ...c.tags,
      ]
        .join('\n')
        .toLowerCase()
        .includes(q)
    })
  }, [characters, keyword, stateFilter])

  async function handleDelete() {
    if (!deleteTarget) return
    await unwrap(window.api.characters.remove(deleteTarget.id))
    toast.success(`已删除人物「${deleteTarget.name}」`)
    if (selection?.type === 'character' && selection.id === deleteTarget.id) select(null)
    await refreshAll()
  }

  const isFiltering = keyword.trim() !== '' || stateFilter !== 'all'

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        icon={Users}
        title="人物档案"
        description="集中管理人物的身份、外貌、性格与经历，随时核对谁是谁。"
        actions={
          <Button onClick={() => setFormState({ mode: 'create' })}>
            <Plus className="size-4" />
            新建人物
          </Button>
        }
      />

      <div className="flex-1 px-8 py-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStateFilter('all')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs transition-colors',
                stateFilter === 'all'
                  ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              全部 {characters.length}
            </button>
            {CharacterStates.map((state) => (
              <button
                key={state}
                type="button"
                onClick={() => setStateFilter(state)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs transition-colors',
                  stateFilter === state
                    ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {state} {stateCounts.get(state) ?? 0}
              </button>
            ))}
          </div>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索姓名、身份、经历…"
              className="pl-8"
            />
          </div>
        </div>

        {characters.length === 0 ? (
          <EmptyState
            icon={Users}
            title="还没有人物档案"
            description="创建第一个人物，记录身份、性格与经历，并把它与世界设定关联起来。"
            className="pt-20"
          >
            <Button className="mt-2" onClick={() => setFormState({ mode: 'create' })}>
              <Plus className="size-4" />
              新建第一个人物
            </Button>
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="没有匹配的人物"
            description="换一个关键词，或清除当前的状态筛选。"
            className="pt-20"
          >
            {isFiltering ? (
              <Button
                variant="outline"
                className="mt-2"
                onClick={() => {
                  setKeyword('')
                  setStateFilter('all')
                }}
              >
                清除筛选
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
            {filtered.map((person) => {
              const active = selection?.type === 'character' && selection.id === person.id
              const tone = AVATAR_TONES[person.id % AVATAR_TONES.length]
              return (
                <article
                  key={person.id}
                  onClick={() => select({ type: 'character', id: person.id })}
                  className={cn(
                    'group flex cursor-pointer flex-col rounded-lg border bg-card p-4 transition-all',
                    active
                      ? 'border-primary/60 shadow-sm ring-1 ring-primary/20'
                      : 'border-border hover:border-primary/40 hover:shadow-sm',
                  )}
                >
                  <div className="mb-3 flex items-start gap-3">
                    <div
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-full font-serif text-base font-semibold',
                        tone,
                      )}
                    >
                      {person.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-semibold leading-snug">{person.name}</h3>
                        <Badge variant={stateVariant(person.currentState)} className="shrink-0">
                          {person.currentState}
                        </Badge>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {[person.identity, person.faction, person.age].filter(Boolean).join(' · ') || '尚未填写身份'}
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
                        title="编辑"
                        onClick={() => setFormState({ mode: 'edit', character: person })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        title="删除"
                        onClick={() => setDeleteTarget(person)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <p className="mb-3 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
                    {person.personality || person.appearance || person.background || '点击卡片查看完整档案。'}
                  </p>

                  {person.tags.length > 0 ? (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {person.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                      {person.tags.length > 3 ? (
                        <span className="text-xs text-muted-foreground">+{person.tags.length - 3}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Network className="size-3.5" />
                      {relationCount.get(person.id) ?? 0} 条关系
                    </span>
                    <span className="truncate">
                      {person.aliases ? `${person.aliases} · ` : ''}
                      {formatDateTime(person.updatedAt)}
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <CharacterFormDialog
        novelId={novelId}
        state={effectiveFormState}
        onClose={closeForm}
        onSaved={(saved) => select({ type: 'character', id: saved.id })}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除人物档案"
        description={
          <>
            即将删除「{deleteTarget?.name}」。该人物参与的所有人物关系、事件关联与设定关联会一并移除，且无法恢复。
          </>
        }
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await handleDelete()
          } catch (err) {
            toast.error('删除人物失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />
    </div>
  )
}
