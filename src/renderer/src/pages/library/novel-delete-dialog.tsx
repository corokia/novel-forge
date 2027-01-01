import { useState } from 'react'
import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'
import { useNovelsStore } from '@/stores/novels.ts'
import type { NovelDto } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button } from '@/components/ui/button.tsx'

export interface NovelDeleteDialogProps {
  novel: NovelDto | null
  onClose: () => void
}

/** 删除小说的二次确认：明确提示级联影响，且不可恢复。 */
export function NovelDeleteDialog({ novel, onClose }: NovelDeleteDialogProps) {
  const remove = useNovelsStore((s) => s.remove)
  const [deleting, setDeleting] = useState(false)

  async function handleConfirm() {
    if (!novel) return
    setDeleting(true)
    try {
      await remove(novel.id)
      onClose()
    } catch (err) {
      toast.error('删除失败', {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open={!!novel} onOpenChange={(open) => !open && !deleting && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>删除小说</DialogTitle>
          <DialogDescription>
            即将删除《{novel?.title}》。
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm leading-relaxed text-destructive">
          该小说的世界设定、人物档案、人物关系、剧情事件与全部卷章将一并删除，且无法恢复。
          建议删除前先在「数据管理」中备份。
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            取消
          </Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={deleting}>
            {deleting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            确认删除
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
