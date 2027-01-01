import { useState } from 'react'
import { BookOpen, DatabaseBackup, MoreHorizontal, Pencil, Plus, Settings, Trash2 } from 'lucide-react'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { NovelStatusLabels, type NovelDto } from '@shared/ipc.ts'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { NovelFormDialog } from './novel-form-dialog.tsx'
import { NovelDeleteDialog } from './novel-delete-dialog.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu.tsx'
import { formatDateTime } from '@/lib/utils.ts'

type FormDialogState = { mode: 'create' } | { mode: 'edit'; novel: NovelDto } | null

/** 启动首页：小说管理（书库）。创建、编辑、删除、进入创作均落库。 */
export function NovelLibraryPage() {
  const novels = useNovelsStore((s) => s.novels)
  const loaded = useNovelsStore((s) => s.loaded)
  const setCurrent = useNovelsStore((s) => s.setCurrent)
  const setDataDialogOpen = useUiStore((s) => s.setDataDialogOpen)
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen)

  const [formDialog, setFormDialog] = useState<FormDialogState>(null)
  const [deleteTarget, setDeleteTarget] = useState<NovelDto | null>(null)

  return (
    <div className="flex h-full flex-col bg-background">
      {/* 顶栏 */}
      <header className="flex items-center justify-between border-b border-border px-8 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-md bg-accent">
            <BookOpen className="size-5 text-primary" />
          </div>
          <div className="leading-tight">
            <div className="text-base font-semibold tracking-wide">NovelForge</div>
            <div className="text-xs text-muted-foreground">个人长篇小说创作与管理工作台</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            title="数据管理（备份与恢复）"
            onClick={() => setDataDialogOpen(true)}
          >
            <DatabaseBackup className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="软件设置"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="size-4" />
          </Button>
          <span className="mx-1 h-5 w-px bg-border" />
          <Button onClick={() => setFormDialog({ mode: 'create' })}>
            <Plus className="size-4" />
            新建小说
          </Button>
        </div>
      </header>

      {/* 书库 */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-8 py-6">
          {loaded && novels.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="还没有作品"
              description="创建你的第一部小说，开始搭建世界观、人物与剧情。"
              className="pt-20"
            >
              <Button className="mt-2" onClick={() => setFormDialog({ mode: 'create' })}>
                <Plus className="size-4" />
                新建小说
              </Button>
            </EmptyState>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
              {novels.map((novel) => (
                <NovelCard
                  key={novel.id}
                  novel={novel}
                  onOpen={() => setCurrent(novel.id)}
                  onEdit={() => setFormDialog({ mode: 'edit', novel })}
                  onDelete={() => setDeleteTarget(novel)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <NovelFormDialog state={formDialog} onClose={() => setFormDialog(null)} />
      <NovelDeleteDialog novel={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  )
}

function NovelCard({
  novel,
  onOpen,
  onEdit,
  onDelete,
}: {
  novel: NovelDto
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div
      className="group cursor-pointer rounded-lg border border-border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-sm"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen()
      }}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="truncate text-base font-semibold leading-snug">{novel.title}</h3>
        <Badge variant="default" className="mt-0.5 shrink-0">
          {NovelStatusLabels[novel.status]}
        </Badge>
      </div>

      <p className="mb-3 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
        {novel.description || '暂无简介'}
      </p>

      <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <div className="truncate text-xs text-muted-foreground">
          {novel.genre ? `${novel.genre} · ` : ''}更新于 {formatDateTime(novel.updatedAt)}
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-6" title="更多操作">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil />
                编辑信息
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 />
                删除小说
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  )
}
