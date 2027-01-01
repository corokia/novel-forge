import { useMemo, useState } from 'react'
import { ArrowRight, Network, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { cn, formatDateTime, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { RelationshipDto } from '@shared/ipc.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'
import {
  RelationshipFormDialog,
  type RelationshipFormState,
} from './relationship-form-dialog.tsx'

function typeVariant(type: string): 'default' | 'primary' | 'success' | 'warning' | 'outline' {
  if (type === '敌对') return 'warning'
  if (type === '恋爱') return 'primary'
  if (type === '朋友' || type === '合作') return 'success'
  if (type === '亲属' || type === '师徒') return 'default'
  return 'outline'
}

/** 人物关系：以清晰的方向列表管理关系，可按人物筛选、按类型快速识别。 */
export function RelationshipsPage() {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const characters = useWorkspaceDataStore((s) => s.characters)
  const relationships = useWorkspaceDataStore((s) => s.relationships)
  const refreshRelationships = useWorkspaceDataStore((s) => s.refreshRelationships)
  const selection = useUiStore((s) => s.selection)
  const select = useUiStore((s) => s.select)
  const focus = useUiStore((s) => s.focus)
  const pendingCreate = useUiStore((s) => s.pendingCreate)
  const clearCreateRequest = useUiStore((s) => s.clearCreateRequest)

  const [keyword, setKeyword] = useState('')
  const [personFilter, setPersonFilter] = useState<string>('all')
  const [formState, setFormState] = useState<RelationshipFormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<RelationshipDto | null>(null)

  const effectiveFormState: RelationshipFormState =
    formState ??
    (pendingCreate === 'relationships' && characters.length >= 2 ? { mode: 'create' } : null)

  function closeForm() {
    setFormState(null)
    if (pendingCreate === 'relationships') clearCreateRequest()
  }

  const characterMap = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters],
  )

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return relationships.filter((rel) => {
      if (personFilter !== 'all' && rel.sourceId !== Number(personFilter) && rel.targetId !== Number(personFilter)) {
        return false
      }
      if (!q) return true
      const source = characterMap.get(rel.sourceId)?.name ?? ''
      const target = characterMap.get(rel.targetId)?.name ?? ''
      return [source, target, rel.type, rel.description].join('\n').toLowerCase().includes(q)
    })
  }, [relationships, keyword, personFilter, characterMap])

  async function handleDelete() {
    if (!deleteTarget) return
    await unwrap(window.api.relationships.remove(deleteTarget.id))
    toast.success('已删除人物关系')
    if (selection?.type === 'relationship' && selection.id === deleteTarget.id) select(null)
    await refreshRelationships()
  }

  const notEnoughPeople = characters.length < 2

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        icon={Network}
        title="人物关系"
        description="记录人物之间的亲疏与立场，写作时快速确认谁与谁有怎样的羁绊。"
        actions={
          <Button
            disabled={notEnoughPeople}
            title={notEnoughPeople ? '至少需要两位人物才能建立关系' : undefined}
            onClick={() => setFormState({ mode: 'create' })}
          >
            <Plus className="size-4" />
            新建关系
          </Button>
        }
      />

      <div className="flex-1 px-8 py-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-48">
              <Select value={personFilter} onValueChange={setPersonFilter}>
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
              共 {filtered.length} 条{filtered.length !== relationships.length ? ` / ${relationships.length}` : ''}
            </span>
          </div>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索人物、类型、描述…"
              className="pl-8"
            />
          </div>
        </div>

        {notEnoughPeople ? (
          <EmptyState
            icon={Users}
            title="还没有足够的人物"
            description="建立人物关系至少需要两位人物。先到人物档案中创建故事里的角色吧。"
            className="pt-20"
          >
            <Button className="mt-2" variant="outline" onClick={() => focus('characters', null)}>
              <Users className="size-4" />
              前往人物档案
            </Button>
          </EmptyState>
        ) : relationships.length === 0 ? (
          <EmptyState
            icon={Network}
            title="还没有记录人物关系"
            description="师徒、亲族、宿敌或同盟——把人物之间的羁绊记录下来，故事冲突会更有根基。"
            className="pt-20"
          >
            <Button className="mt-2" onClick={() => setFormState({ mode: 'create' })}>
              <Plus className="size-4" />
              新建第一条关系
            </Button>
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="没有匹配的人物关系"
            description="该人物暂时没有符合条件的关系，或换个关键词试试。"
            className="pt-20"
          >
            <Button
              variant="outline"
              className="mt-2"
              onClick={() => {
                setKeyword('')
                setPersonFilter('all')
              }}
            >
              清除筛选
            </Button>
          </EmptyState>
        ) : (
          <div className="space-y-2">
            {filtered.map((rel) => {
              const source = characterMap.get(rel.sourceId)
              const target = characterMap.get(rel.targetId)
              const active = selection?.type === 'relationship' && selection.id === rel.id
              return (
                <article
                  key={rel.id}
                  onClick={() => select({ type: 'relationship', id: rel.id })}
                  className={cn(
                    'group cursor-pointer rounded-lg border bg-card px-4 py-3.5 transition-all',
                    active
                      ? 'border-primary/60 shadow-sm ring-1 ring-primary/20'
                      : 'border-border hover:border-primary/40 hover:shadow-sm',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                        <span className="truncate text-sm font-medium">{source?.name ?? '未知人物'}</span>
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-xs font-semibold text-accent-foreground">
                          {(source?.name ?? '?').slice(0, 1)}
                        </span>
                      </div>
                      <div className="flex w-16 shrink-0 flex-col items-center gap-0.5">
                        <Badge variant={typeVariant(rel.type)}>{rel.type}</Badge>
                        <ArrowRight className="size-4 text-primary/60" />
                      </div>
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-xs font-semibold text-accent-foreground">
                          {(target?.name ?? '?').slice(0, 1)}
                        </span>
                        <span className="truncate text-sm font-medium">{target?.name ?? '未知人物'}</span>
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
                        title="编辑关系"
                        onClick={() => setFormState({ mode: 'edit', relationship: rel })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        title="删除关系"
                        onClick={() => setDeleteTarget(rel)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-start justify-between gap-4 border-t border-border/60 pt-2.5">
                    <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {rel.description || '暂无关系描述'}
                    </p>
                    <span className="shrink-0 text-xs text-muted-foreground/80">
                      {formatDateTime(rel.updatedAt)}
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <RelationshipFormDialog
        novelId={novelId}
        state={effectiveFormState}
        onClose={closeForm}
        onSaved={(saved) => select({ type: 'relationship', id: saved.id })}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除人物关系"
        description="删除后这段关系将从双方的人物详情中移除，且无法恢复。"
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await handleDelete()
          } catch (err) {
            toast.error('删除关系失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />
    </div>
  )
}
