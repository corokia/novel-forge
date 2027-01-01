import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { ChapterDto, ChapterSummaryDto } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'

export type ChapterFormState =
  | { mode: 'create'; defaultVolumeId: number | null }
  | { mode: 'edit'; chapter: ChapterSummaryDto }
  | null

interface ChapterFormDialogProps {
  novelId: number
  state: ChapterFormState
  onClose: () => void
  onSaved?: (chapter: ChapterDto) => void
}

const UNASSIGNED = 'none'

export function ChapterFormDialog({ novelId, state, onClose, onSaved }: ChapterFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {state ? (
          <ChapterFormInner
            key={state.mode === 'edit' ? `edit-${state.chapter.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.chapter : null}
            defaultVolumeId={state.mode === 'create' ? state.defaultVolumeId : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ChapterFormInner({
  novelId,
  editing,
  defaultVolumeId,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: ChapterSummaryDto | null
  defaultVolumeId: number | null
  onClose: () => void
  onSaved?: (chapter: ChapterDto) => void
}) {
  const volumes = useWorkspaceDataStore((s) => s.volumes)
  const chapters = useWorkspaceDataStore((s) => s.chapters)
  const refreshChapters = useWorkspaceDataStore((s) => s.refreshChapters)

  const initialVolumeId = editing ? editing.volumeId : defaultVolumeId
  const [title, setTitle] = useState(editing?.title ?? '')
  const [volumeId, setVolumeId] = useState(initialVolumeId === null ? UNASSIGNED : String(initialVolumeId))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const suggested = `第${chapters.length + 1}章`

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setError('章节标题不能为空')
      return
    }
    const targetVolumeId = volumeId === UNASSIGNED ? null : Number(volumeId)
    setSubmitting(true)
    try {
      let saved: ChapterDto
      if (editing) {
        saved = await unwrap(
          window.api.chapters.update({ id: editing.id, title: trimmed, volumeId: targetVolumeId }),
        )
        toast.success('章节信息已更新')
      } else {
        saved = await unwrap(
          window.api.chapters.create({
            novelId,
            volumeId: targetVolumeId,
            title: trimmed,
            content: '',
          }),
        )
        toast.success('章节已创建', { description: `《${saved.title}》` })
      }
      await refreshChapters()
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '保存章节失败' : '创建章节失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑章节信息' : '新建章节'}</DialogTitle>
        <DialogDescription>
          {editing ? '可修改章节标题，或把章节移动到其它分卷。' : '创建后即可在正文编辑器中开始写作，内容会自动保存。'}
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="chapter-title">
            章节标题 <span className="text-destructive">*</span>
          </Label>
          <Input
            id="chapter-title"
            value={title}
            autoFocus
            maxLength={150}
            placeholder={`例如：${suggested} 雪落永冬关`}
            aria-invalid={!!error}
            onChange={(e) => {
              setTitle(e.target.value)
              if (error) setError('')
            }}
          />
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label>所属分卷</Label>
          <Select value={volumeId} onValueChange={setVolumeId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNASSIGNED}>未分卷</SelectItem>
              {volumes.map((volume) => (
                <SelectItem key={volume.id} value={String(volume.id)}>
                  {volume.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {editing && volumeId !== (editing.volumeId === null ? UNASSIGNED : String(editing.volumeId)) ? (
            <p className="text-xs text-muted-foreground">保存后章节会移动到所选分卷的末尾。</p>
          ) : volumes.length === 0 ? (
            <p className="text-xs text-muted-foreground">还没有分卷，可先创建未分卷章节，之后随时归入分卷。</p>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建并开始写作'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
