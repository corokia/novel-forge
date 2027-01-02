import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  BookText,
  ChevronDown,
  ChevronRight,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { cn, formatDateTime, formatWordCount, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { ChapterSummaryDto, VolumeDto } from '@shared/ipc.ts'
import { PageHeader } from '@/components/page-header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx'
import { ChapterEditor } from './chapter-editor.tsx'
import { ChapterFormDialog, type ChapterFormState } from './chapter-form-dialog.tsx'
import { VolumeFormDialog, type VolumeFormState } from './volume-form-dialog.tsx'

function bySortOrder(a: ChapterSummaryDto, b: ChapterSummaryDto): number {
  return a.sortOrder - b.sortOrder || a.id - b.id
}

/** 卷章管理：左侧树形目录管理分卷与章节，右侧 TipTap 正文编辑器自动保存。 */
export function VolumesPage() {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const volumes = useWorkspaceDataStore((s) => s.volumes)
  const chapters = useWorkspaceDataStore((s) => s.chapters)
  const loading = useWorkspaceDataStore((s) => s.loading)
  const refreshVolumes = useWorkspaceDataStore((s) => s.refreshVolumes)
  const refreshChapters = useWorkspaceDataStore((s) => s.refreshChapters)
  const refreshEvents = useWorkspaceDataStore((s) => s.refreshEvents)
  const selection = useUiStore((s) => s.selection)
  const select = useUiStore((s) => s.select)
  const pendingCreate = useUiStore((s) => s.pendingCreate)
  const clearCreateRequest = useUiStore((s) => s.clearCreateRequest)

  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const [volumeForm, setVolumeForm] = useState<VolumeFormState>(null)
  const [chapterForm, setChapterForm] = useState<ChapterFormState>(null)
  const [deleteVolumeTarget, setDeleteVolumeTarget] = useState<VolumeDto | null>(null)
  const [deleteChapterTarget, setDeleteChapterTarget] = useState<ChapterSummaryDto | null>(null)

  const sortedVolumes = useMemo(() => [...volumes].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id), [volumes])
  const unassigned = useMemo(
    () => chapters.filter((c) => c.volumeId === null).sort(bySortOrder),
    [chapters],
  )
  const grouped = useMemo(() => {
    const map = new Map<number, ChapterSummaryDto[]>()
    for (const volume of volumes) {
      map.set(volume.id, chapters.filter((c) => c.volumeId === volume.id).sort(bySortOrder))
    }
    return map
  }, [volumes, chapters])

  const totalWords = chapters.reduce((sum, c) => sum + c.wordCount, 0)

  // 进入卷章管理或删除当前章节后，自动打开全书第一章，减少一次点击
  useEffect(() => {
    if (selection === null && !loading && chapters.length > 0) {
      const first =
        sortedVolumes.flatMap((v) => grouped.get(v.id) ?? [])[0] ?? unassigned[0] ?? null
      if (first) select({ type: 'chapter', id: first.id })
    }
  }, [selection, loading, chapters.length, sortedVolumes, grouped, unassigned, select])

  const effectiveChapterForm: ChapterFormState =
    chapterForm ??
    (pendingCreate === 'volumes'
      ? {
          mode: 'create',
          defaultVolumeId:
            sortedVolumes.length > 0 ? sortedVolumes[sortedVolumes.length - 1]!.id : null,
        }
      : null)

  function closeChapterForm() {
    setChapterForm(null)
    if (pendingCreate === 'volumes') clearCreateRequest()
  }

  function toggleCollapse(volumeId: number) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(volumeId)) next.delete(volumeId)
      else next.add(volumeId)
      return next
    })
  }

  async function moveVolume(volume: VolumeDto, direction: -1 | 1) {
    const index = sortedVolumes.findIndex((v) => v.id === volume.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= sortedVolumes.length) return
    const ids = sortedVolumes.map((v) => v.id)
    ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]
    try {
      await unwrap(window.api.volumes.reorder({ id: novelId, orderedIds: ids }))
      await refreshVolumes()
    } catch (err) {
      toast.error('调整分卷顺序失败', { description: getErrorMessage(err) })
    }
  }

  async function moveChapter(chapter: ChapterSummaryDto, group: ChapterSummaryDto[], direction: -1 | 1) {
    const index = group.findIndex((c) => c.id === chapter.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= group.length) return
    const ids = group.map((c) => c.id)
    ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]
    try {
      await unwrap(
        window.api.chapters.reorder({ id: novelId, volumeId: chapter.volumeId, orderedIds: ids }),
      )
      await refreshChapters()
    } catch (err) {
      toast.error('调整章节顺序失败', { description: getErrorMessage(err) })
    }
  }

  async function handleDeleteVolume() {
    if (!deleteVolumeTarget) return
    const target = deleteVolumeTarget
    await unwrap(window.api.volumes.remove(target.id))
    toast.success(`已删除分卷《${target.title}》`, { description: '卷内章节已保留为未分卷' })
    if (selection?.type === 'volume' && selection.id === target.id) select(null)
    await Promise.all([refreshVolumes(), refreshChapters()])
  }

  async function handleDeleteChapter() {
    if (!deleteChapterTarget) return
    const target = deleteChapterTarget
    await unwrap(window.api.chapters.remove(target.id))
    toast.success(`已删除章节《${target.title}》`)
    if (selection?.type === 'chapter' && selection.id === target.id) select(null)
    await Promise.all([refreshChapters(), refreshEvents()])
  }

  const activeChapterId = selection?.type === 'chapter' ? selection.id : null
  const activeVolume =
    selection?.type === 'volume' ? volumes.find((v) => v.id === selection.id) ?? null : null
  const noContent = volumes.length === 0 && chapters.length === 0

  function renderChapterRow(chapter: ChapterSummaryDto, group: ChapterSummaryDto[]) {
    const active = activeChapterId === chapter.id
    const index = group.findIndex((c) => c.id === chapter.id)
    return (
      <div
        key={chapter.id}
        className={cn(
          'group/ch flex items-center gap-0.5 rounded-md pr-1 transition-colors',
          active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
        )}
      >
        <button
          type="button"
          onClick={() => select({ type: 'chapter', id: chapter.id })}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left text-sm"
          title={chapter.title}
        >
          <FileText
            className={cn('size-3.5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')}
          />
          <span className={cn('truncate', active && 'font-medium')}>{chapter.title}</span>
        </button>
        <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
          {chapter.wordCount > 0 ? formatWordCount(chapter.wordCount) : '—'}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="章节操作"
              className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity group-hover/ch:opacity-100 data-[state=open]:opacity-100 hover:bg-accent hover:text-foreground"
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => setChapterForm({ mode: 'edit', chapter })}
            >
              <Pencil />
              编辑标题 / 移动
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={index <= 0}
              onSelect={() => void moveChapter(chapter, group, -1)}
            >
              <ArrowUp />
              上移
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={index >= group.length - 1}
              onSelect={() => void moveChapter(chapter, group, 1)}
            >
              <ArrowDown />
              下移
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteChapterTarget(chapter)}>
              <Trash2 />
              删除章节
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        icon={BookText}
        title="卷章管理"
        description={`全书 ${formatWordCount(totalWords)} 字 · ${volumes.length} 卷 · ${chapters.length} 章。正文自动保存，历史版本可随时恢复。`}
        actions={
          <>
            <Button variant="outline" onClick={() => setVolumeForm({ mode: 'create' })}>
              <Plus className="size-4" />
              新建分卷
            </Button>
            <Button
              onClick={() =>
                setChapterForm({
                  mode: 'create',
                  defaultVolumeId:
                    activeVolume?.id ??
                    (activeChapterId
                      ? chapters.find((c) => c.id === activeChapterId)?.volumeId ?? null
                      : null),
                })
              }
            >
              <Plus className="size-4" />
              新建章节
            </Button>
          </>
        }
      />

      {noContent && !loading ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <EmptyState
            icon={BookText}
            title="开始搭建你的故事"
            description="先创建分卷规划篇章，或直接创建第一章开始写作。章节也可以暂时不归入任何分卷。"
          >
            <div className="mt-2 flex gap-2">
              <Button variant="outline" onClick={() => setChapterForm({ mode: 'create', defaultVolumeId: null })}>
                <Plus className="size-4" />
                直接写第一章
              </Button>
              <Button onClick={() => setVolumeForm({ mode: 'create' })}>
                <Plus className="size-4" />
                新建分卷
              </Button>
            </div>
          </EmptyState>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* 左侧卷章目录 */}
          <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar/50">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <span className="text-xs font-medium tracking-wide text-muted-foreground">目录</span>
              <span className="text-xs text-muted-foreground">
                {sortedVolumes.length} 卷 · {chapters.length} 章
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {sortedVolumes.map((volume, vIndex) => {
                const volumeChapters = grouped.get(volume.id) ?? []
                const isCollapsed = collapsed.has(volume.id)
                const volumeActive = selection?.type === 'volume' && selection.id === volume.id
                const volumeWords = volumeChapters.reduce((sum, c) => sum + c.wordCount, 0)
                return (
                  <div key={volume.id} className="mb-1.5">
                    <div
                      className={cn(
                        'group flex items-center gap-0.5 rounded-md px-1 py-1 transition-colors',
                        volumeActive ? 'bg-accent ring-1 ring-primary/25' : 'hover:bg-accent/50',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCollapse(volume.id)}
                        title={isCollapsed ? '展开分卷' : '收起分卷'}
                        className="rounded-sm p-1 text-muted-foreground hover:bg-accent"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => select({ type: 'volume', id: volume.id })}
                        className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
                        title={`${volume.title} · ${volumeChapters.length} 章 · ${formatWordCount(volumeWords)} 字`}
                      >
                        <BookOpen className="size-3.5 shrink-0 text-primary/80" />
                        <span className="truncate text-sm font-medium">{volume.title}</span>
                      </button>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {volumeChapters.length}章
                      </span>
                      <button
                        type="button"
                        title="在本卷新建章节"
                        onClick={() =>
                          setChapterForm({ mode: 'create', defaultVolumeId: volume.id })
                        }
                        className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-primary"
                      >
                        <Plus className="size-3.5" />
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            title="分卷操作"
                            className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 data-[state=open]:opacity-100 hover:bg-accent hover:text-foreground"
                          >
                            <MoreHorizontal className="size-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem
                            onSelect={() => setChapterForm({ mode: 'create', defaultVolumeId: volume.id })}
                          >
                            <Plus />
                            新建章节
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => setVolumeForm({ mode: 'edit', volume })}
                          >
                            <Pencil />
                            重命名分卷
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={vIndex <= 0}
                            onSelect={() => void moveVolume(volume, -1)}
                          >
                            <ArrowUp />
                            上移分卷
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={vIndex >= sortedVolumes.length - 1}
                            onSelect={() => void moveVolume(volume, 1)}
                          >
                            <ArrowDown />
                            下移分卷
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleteVolumeTarget(volume)}
                          >
                            <Trash2 />
                            删除分卷
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {!isCollapsed ? (
                      <div className="mt-0.5 ml-4 space-y-0.5 border-l border-border/70 pl-1.5">
                        {volumeChapters.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => setChapterForm({ mode: 'create', defaultVolumeId: volume.id })}
                            className="w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/50 hover:text-primary"
                          >
                            + 添加本章节
                          </button>
                        ) : (
                          volumeChapters.map((chapter) => renderChapterRow(chapter, volumeChapters))
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              })}

              {unassigned.length > 0 ? (
                <div className="mt-2 border-t border-border/70 pt-2">
                  <div className="mb-1 flex items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground">
                    <FileText className="size-3.5" />
                    未分卷
                    <span className="ml-auto font-normal">{unassigned.length} 章</span>
                  </div>
                  <div className="space-y-0.5">
                    {unassigned.map((chapter) => renderChapterRow(chapter, unassigned))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
              提示：点击分卷可查看本卷概览；悬停条目出现操作按钮
            </div>
          </aside>

          {/* 右侧编辑区 / 分卷概览 */}
          <section className="min-h-0 min-w-0 flex-1 bg-editor">
            {activeChapterId !== null && chapters.some((c) => c.id === activeChapterId) ? (
              <ChapterEditor key={activeChapterId} chapterId={activeChapterId} />
            ) : activeVolume ? (
              <VolumeLanding
                volume={activeVolume}
                chapters={grouped.get(activeVolume.id) ?? []}
                onOpenChapter={(id) => select({ type: 'chapter', id })}
                onAddChapter={() => setChapterForm({ mode: 'create', defaultVolumeId: activeVolume.id })}
              />
            ) : (
              <EmptyState
                icon={BookText}
                title="选择或创建章节"
                description="从左侧目录选择章节开始写作，或新建一个章节。正文会自动保存到本地数据库。"
                className="h-full px-8"
              >
                <Button
                  className="mt-2"
                  onClick={() => setChapterForm({ mode: 'create', defaultVolumeId: null })}
                >
                  <Plus className="size-4" />
                  新建章节
                </Button>
              </EmptyState>
            )}
          </section>
        </div>
      )}

      <VolumeFormDialog
        novelId={novelId}
        state={volumeForm}
        onClose={() => setVolumeForm(null)}
        onSaved={(saved) => select({ type: 'volume', id: saved.id })}
      />

      <ChapterFormDialog
        novelId={novelId}
        state={effectiveChapterForm}
        onClose={closeChapterForm}
        onSaved={(saved) => select({ type: 'chapter', id: saved.id })}
      />

      <ConfirmDialog
        open={!!deleteVolumeTarget}
        title="删除分卷"
        description={
          <>
            即将删除分卷《{deleteVolumeTarget?.title}》。卷内{' '}
            {deleteVolumeTarget ? grouped.get(deleteVolumeTarget.id)?.length ?? 0 : 0}{' '}
            个章节不会被删除，而是移动到“未分卷”。此操作无法撤销。
          </>
        }
        confirmLabel="删除分卷"
        onClose={() => setDeleteVolumeTarget(null)}
        onConfirm={async () => {
          try {
            await handleDeleteVolume()
          } catch (err) {
            toast.error('删除分卷失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />

      <ConfirmDialog
        open={!!deleteChapterTarget}
        title="删除章节"
        description={
          <>
            即将删除章节《{deleteChapterTarget?.title}》（{formatWordCount(deleteChapterTarget?.wordCount ?? 0)}{' '}
            字）。正文、全部历史版本以及它与剧情事件的关联都会一并删除，且无法恢复。
          </>
        }
        confirmLabel="删除章节"
        onClose={() => setDeleteChapterTarget(null)}
        onConfirm={async () => {
          try {
            await handleDeleteChapter()
          } catch (err) {
            toast.error('删除章节失败', { description: getErrorMessage(err) })
            throw err
          }
        }}
      />
    </div>
  )
}

/** 选中分卷时的主区域：展示本卷概况与章节入口。 */
function VolumeLanding({
  volume,
  chapters,
  onOpenChapter,
  onAddChapter,
}: {
  volume: VolumeDto
  chapters: ChapterSummaryDto[]
  onOpenChapter: (id: number) => void
  onAddChapter: () => void
}) {
  const totalWords = chapters.reduce((sum, c) => sum + c.wordCount, 0)
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-8 py-10">
        <Badge variant="outline" className="mb-3">
          分卷概览
        </Badge>
        <h2 className="font-serif text-2xl font-semibold tracking-tight">{volume.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          本卷共 {chapters.length} 章 · {formatWordCount(totalWords)} 字 · 创建于{' '}
          {formatDateTime(volume.createdAt)}
        </p>

        <div className="mt-6 flex gap-2">
          <Button onClick={onAddChapter}>
            <Plus className="size-4" />
            在本卷新建章节
          </Button>
          {chapters.length > 0 ? (
            <Button variant="outline" onClick={() => onOpenChapter(chapters[chapters.length - 1]!.id)}>
              继续写上一章
            </Button>
          ) : null}
        </div>

        <div className="mt-8">
          <h3 className="mb-2 text-sm font-semibold">本卷章节</h3>
          {chapters.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              本卷还没有章节。点击“在本卷新建章节”开始书写。
            </div>
          ) : (
            <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border bg-card">
              {chapters.map((chapter, index) => (
                <li key={chapter.id}>
                  <button
                    type="button"
                    onClick={() => onOpenChapter(chapter.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/45"
                  >
                    <span className="w-6 shrink-0 text-center font-serif text-sm text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{chapter.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatWordCount(chapter.wordCount)} 字
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
