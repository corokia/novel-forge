import { useEffect, useState } from 'react'
import {
  DatabaseBackup,
  FolderOpen,
  HardDrive,
  LoaderCircle,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { formatDateTime, getErrorMessage } from '@/lib/utils.ts'
import { useUiStore } from '@/stores/ui.ts'
import type { AppInfoDto, BackupDto } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ConfirmDialog } from '@/components/confirm-dialog.tsx'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/** 数据管理：手动创建完整数据库备份、查看备份列表、恢复（重启生效）与删除旧备份。 */
export function DataManagementDialog() {
  const open = useUiStore((s) => s.dataDialogOpen)
  const setOpen = useUiStore((s) => s.setDataDialogOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[86vh] max-w-2xl gap-3 overflow-y-auto">
        {open ? <DataManagementInner /> : null}
      </DialogContent>
    </Dialog>
  )
}

function DataManagementInner() {
  const [backups, setBackups] = useState<BackupDto[]>([])
  const [info, setInfo] = useState<AppInfoDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<BackupDto | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<BackupDto | null>(null)

  async function refreshBackups() {
    try {
      const list = await unwrap(window.api.backups.list())
      setBackups(list)
    } catch (err) {
      toast.error('加载备份列表失败', { description: getErrorMessage(err) })
    }
  }

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const [list, meta] = await Promise.all([
          unwrap(window.api.backups.list()),
          unwrap(window.api.meta.info()),
        ])
        if (cancelled) return
        setBackups(list)
        setInfo(meta)
      } catch (err) {
        if (!cancelled) {
          toast.error('加载数据管理信息失败', { description: getErrorMessage(err) })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void init()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleCreate() {
    setCreating(true)
    try {
      const backup = await unwrap(window.api.backups.create())
      toast.success('完整备份已创建', { description: backup.filename })
      await refreshBackups()
    } catch (err) {
      toast.error('创建备份失败', { description: getErrorMessage(err) })
    } finally {
      setCreating(false)
    }
  }

  async function handleReveal() {
    try {
      const result = await unwrap(window.api.backups.reveal())
      if (!result.opened) {
        toast.error('无法打开备份文件夹')
      }
    } catch (err) {
      toast.error('打开备份文件夹失败', { description: getErrorMessage(err) })
    }
  }

  async function handleRestore() {
    if (!restoreTarget) return
    const target = restoreTarget
    const result = await unwrap(window.api.backups.restore(target.filename))
    if (result.restarting) {
      toast.success('备份已恢复，应用即将自动重启', {
        description: '重启后将显示备份当时的数据',
        duration: 5000,
      })
      setRestoreTarget(null)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    const target = deleteTarget
    await unwrap(window.api.backups.remove(target.filename))
    toast.success('已删除备份', { description: target.filename })
    setDeleteTarget(null)
    await refreshBackups()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <DatabaseBackup className="size-4.5 text-primary" />
          数据管理
        </DialogTitle>
        <DialogDescription>
          完整备份保存在本机，可用于迁移电脑或误删后恢复。恢复备份会覆盖当前全部数据并重启应用。
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">本地完整备份</div>
          <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            包含书库、世界设定、人物、关系、事件、全部卷章正文与历史版本、软件设置。
          </div>
          {info ? (
            <div className="mt-1 truncate text-[10px] text-muted-foreground/80" title={info.dataDir}>
              数据目录：{info.dataDir}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" onClick={() => void handleReveal()} title="在文件管理器中打开备份文件夹">
            <FolderOpen className="size-4" />
            打开文件夹
          </Button>
          <Button onClick={() => void handleCreate()} disabled={creating}>
            {creating ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            立即备份
          </Button>
        </div>
      </div>

      <div className="rounded-md border border-border">
        <div className="flex items-center justify-between border-b border-border bg-sidebar/50 px-4 py-2 text-xs text-muted-foreground">
          <span>已有备份</span>
          <span>{backups.length} 个</span>
        </div>
        {loading ? (
          <div className="flex h-36 items-center justify-center text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
          </div>
        ) : backups.length === 0 ? (
          <EmptyState
            icon={HardDrive}
            title="还没有备份"
            description="点击右上角“立即备份”，为当前全部创作数据保存一个完整快照。"
            className="px-6 py-8"
          />
        ) : (
          <ul className="max-h-64 divide-y divide-border/70 overflow-y-auto">
            {backups.map((backup) => (
              <li key={backup.filename} className="flex items-center gap-3 px-4 py-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent">
                  <DatabaseBackup className="size-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{backup.filename}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateTime(backup.createdAt)} · {formatSize(backup.size)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRestoreTarget(backup)}
                    title="用这个备份覆盖当前全部数据"
                  >
                    <RotateCcw className="size-3.5" />
                    恢复
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-destructive"
                    title="删除这个备份"
                    onClick={() => setDeleteTarget(backup)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        建议在删除整部小说、大幅改写或升级版本前先创建一次备份。恢复操作会先关闭数据库再替换文件，应用随之自动重启。
      </p>

      <ConfirmDialog
        open={!!restoreTarget}
        title="恢复备份"
        description={
          <>
            即将使用备份 <span className="font-medium text-foreground">{restoreTarget?.filename}</span>{' '}
            覆盖当前全部数据。备份创建之后的所有修改都会丢失，应用会自动重启。确定继续吗？
          </>
        }
        confirmLabel="恢复并重启"
        destructive
        onClose={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除备份文件"
        description={
          <>
            即将永久删除备份文件 <span className="font-medium text-foreground">{deleteTarget?.filename}</span>，删除后无法找回。当前小说数据不会受影响。
          </>
        }
        confirmLabel="删除备份"
        destructive
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  )
}
