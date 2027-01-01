import { useEffect, useState } from 'react'
import { History, LoaderCircle, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { formatDateTime, formatWordCount, getErrorMessage } from '@/lib/utils.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import type { RevisionDto, RevisionEntityType } from '@shared/ipc.ts'

interface RevisionHistoryDialogProps {
  open: boolean
  onClose: () => void
  entityType: RevisionEntityType
  entityId: number | null
  entityTitle: string
  onRestored: () => Promise<void> | void
}

function plainPreview(content: string, entityType: RevisionEntityType): string {
  if (entityType !== 'chapter') return content
  return content
    .replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 历史版本抽屉式对话框：左侧版本列表，右侧只读预览，可恢复任意版本。 */
export function RevisionHistoryDialog({
  open,
  onClose,
  entityType,
  entityId,
  entityTitle,
  onRestored,
}: RevisionHistoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-3xl gap-3">
        {open && entityId !== null ? (
          <RevisionHistoryInner
            key={`${entityType}-${entityId}`}
            entityType={entityType}
            entityId={entityId}
            entityTitle={entityTitle}
            onRestored={onRestored}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function RevisionHistoryInner({
  entityType,
  entityId,
  entityTitle,
  onRestored,
}: {
  entityType: RevisionEntityType
  entityId: number
  entityTitle: string
  onRestored: () => Promise<void> | void
}) {
  const [revisions, setRevisions] = useState<RevisionDto[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [restoring, setRestoring] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function fetchRevisions() {
      setLoading(true)
      try {
        const list = await unwrap(window.api.revisions.list({ entityType, entityId }))
        if (cancelled) return
        setRevisions(list)
        setSelectedId(list[0]?.id ?? null)
      } catch (err) {
        if (!cancelled) {
          toast.error('加载历史版本失败', { description: getErrorMessage(err) })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void fetchRevisions()
    return () => {
      cancelled = true
    }
  }, [entityType, entityId])

  const selected = revisions.find((item) => item.id === selectedId) ?? null

  async function handleRestore() {
    if (!selected) return
    setRestoring(true)
    try {
      await unwrap(window.api.revisions.restore(selected.id))
      toast.success('已恢复到所选版本', { description: '恢复前的内容已自动存为一条新版本' })
      setConfirming(false)
      const list = await unwrap(window.api.revisions.list({ entityType, entityId }))
      setRevisions(list)
      await onRestored()
    } catch (err) {
      toast.error('恢复版本失败', { description: getErrorMessage(err) })
    } finally {
      setRestoring(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <History className="size-4 text-primary" />
          历史版本
        </DialogTitle>
        <DialogDescription>
          《{entityTitle}》共保存 {revisions.length} 个版本。恢复前会自动保留当前内容，无需担心丢失。
        </DialogDescription>
      </DialogHeader>

      {loading ? (
        <div className="flex h-72 items-center justify-center text-muted-foreground">
          <LoaderCircle className="size-5 animate-spin" />
        </div>
      ) : revisions.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border text-sm text-muted-foreground">
          <History className="size-6 text-muted-foreground/60" />
          还没有历史版本。编辑内容后点击“保存版本”即可留存快照。
        </div>
      ) : (
        <div className="grid h-96 grid-cols-[220px_1fr] overflow-hidden rounded-md border border-border">
          <div className="overflow-y-auto border-r border-border bg-sidebar/50 p-1.5">
            {revisions.map((revision) => {
              const active = revision.id === selectedId
              return (
                <button
                  key={revision.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(revision.id)
                    setConfirming(false)
                  }}
                  className={`mb-1 w-full rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                    active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                  }`}
                >
                  <div className="font-medium">{formatDateTime(revision.createdAt)}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {formatWordCount(revision.wordCount)} 字
                  </div>
                </button>
              )
            })}
          </div>

          <div className="flex min-w-0 flex-col bg-editor">
            {selected ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                  <div className="text-xs text-muted-foreground">
                    版本时间：{formatDateTime(selected.createdAt)} · {formatWordCount(selected.wordCount)} 字
                  </div>
                  {!confirming ? (
                    <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
                      <RotateCcw className="size-3.5" />
                      恢复此版本
                    </Button>
                  ) : null}
                </div>

                {confirming ? (
                  <div className="flex items-center justify-between gap-3 border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-warning">
                    <span>将用这个版本覆盖当前内容，并自动把当前内容另存为历史版本。</span>
                    <div className="flex shrink-0 gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={restoring}>
                        取消
                      </Button>
                      <Button size="sm" onClick={() => void handleRestore()} disabled={restoring}>
                        {restoring ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
                        确认恢复
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
                    {plainPreview(selected.content, entityType) || '（空白内容）'}
                  </pre>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  )
}
