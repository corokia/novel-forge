import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { VolumeDto } from '@shared/ipc.ts'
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

export type VolumeFormState = { mode: 'create' } | { mode: 'edit'; volume: VolumeDto } | null

interface VolumeFormDialogProps {
  novelId: number
  state: VolumeFormState
  onClose: () => void
  onSaved?: (volume: VolumeDto) => void
}

export function VolumeFormDialog({ novelId, state, onClose, onSaved }: VolumeFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {state ? (
          <VolumeFormInner
            key={state.mode === 'edit' ? `edit-${state.volume.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.volume : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function VolumeFormInner({
  novelId,
  editing,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: VolumeDto | null
  onClose: () => void
  onSaved?: (volume: VolumeDto) => void
}) {
  const volumes = useWorkspaceDataStore((s) => s.volumes)
  const refreshVolumes = useWorkspaceDataStore((s) => s.refreshVolumes)
  const [title, setTitle] = useState(editing?.title ?? '')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const suggested = `第${volumes.length + 1}卷`

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setError('分卷名称不能为空')
      return
    }
    setSubmitting(true)
    try {
      let saved: VolumeDto
      if (editing) {
        saved = await unwrap(window.api.volumes.update({ id: editing.id, title: trimmed }))
        toast.success('分卷已重命名')
      } else {
        saved = await unwrap(window.api.volumes.create({ novelId, title: trimmed }))
        toast.success('分卷已创建', { description: `《${saved.title}》` })
      }
      await refreshVolumes()
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '保存分卷失败' : '创建分卷失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '重命名分卷' : '新建分卷'}</DialogTitle>
        <DialogDescription>
          {editing ? '修改分卷名称不会影响其中的章节。' : '分卷用于把长篇故事划分为较大的篇章结构，可随时调整顺序。'}
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="volume-title">
            分卷名称 <span className="text-destructive">*</span>
          </Label>
          <Input
            id="volume-title"
            value={title}
            autoFocus
            maxLength={100}
            placeholder={`例如：${suggested} · ${editing ? '卷名' : '流放者之路'}`}
            aria-invalid={!!error}
            onChange={(e) => {
              setTitle(e.target.value)
              if (error) setError('')
            }}
          />
          {error ? <p className="text-xs text-destructive">{error}</p> : error === '' && !editing ? (
            <p className="text-xs text-muted-foreground">也可以直接填“序章”“番外”等自定义名称。</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存' : '创建分卷'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
