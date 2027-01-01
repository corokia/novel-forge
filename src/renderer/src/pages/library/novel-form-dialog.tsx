import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'
import { useNovelsStore } from '@/stores/novels.ts'
import { NovelStatusLabels, type NovelDto, type NovelStatus } from '@shared/ipc.ts'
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
import { Textarea } from '@/components/ui/textarea.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'

export interface NovelFormDialogProps {
  state: { mode: 'create' } | { mode: 'edit'; novel: NovelDto } | null
  onClose: () => void
}

const STATUS_OPTIONS = Object.entries(NovelStatusLabels) as [NovelStatus, string][]

/** 小说新建 / 编辑对话框。仅名称必填，其余字段可后续补充。 */
export function NovelFormDialog({ state, onClose }: NovelFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {state ? (
          <NovelFormInner
            key={state.mode === 'edit' ? `edit-${state.novel.id}` : 'create'}
            editing={state.mode === 'edit' ? state.novel : null}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * 表单主体：以 key 挂载，初始值直接取自 props，
 * 避免在 effect 中同步 setState。
 */
function NovelFormInner({ editing, onClose }: { editing: NovelDto | null; onClose: () => void }) {
  const create = useNovelsStore((s) => s.create)
  const update = useNovelsStore((s) => s.update)

  const [title, setTitle] = useState(editing?.title ?? '')
  const [genre, setGenre] = useState(editing?.genre ?? '')
  const [status, setStatus] = useState<NovelStatus>(editing?.status ?? 'planning')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [titleError, setTitleError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setTitleError('小说名称不能为空')
      return
    }
    setSubmitting(true)
    try {
      if (editing) {
        const novel = await update({ id: editing.id, title: trimmed, genre, status, description })
        toast.success('已保存修改', { description: `《${novel.title}》` })
      } else {
        const novel = await create({ title: trimmed, genre, status, description })
        toast.success('小说已创建', { description: `《${novel.title}》已加入书库` })
      }
      onClose()
    } catch (err) {
      toast.error(editing ? '保存失败' : '创建失败', {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑小说' : '新建小说'}</DialogTitle>
        <DialogDescription>
          {editing ? '修改小说的基本信息。' : '只需填写名称即可创建，其余信息可以随时补充。'}
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="novel-title">
            名称 <span className="text-destructive">*</span>
          </Label>
          <Input
            id="novel-title"
            value={title}
            autoFocus
            placeholder="例如：星陨大陆"
            maxLength={100}
            onChange={(e) => {
              setTitle(e.target.value)
              if (titleError) setTitleError('')
            }}
            aria-invalid={!!titleError}
          />
          {titleError ? <p className="text-xs text-destructive">{titleError}</p> : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="novel-genre">题材</Label>
            <Input
              id="novel-genre"
              value={genre}
              placeholder="例如：东方奇幻"
              maxLength={50}
              onChange={(e) => setGenre(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>创作状态</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as NovelStatus)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="novel-description">简介</Label>
          <Textarea
            id="novel-description"
            value={description}
            placeholder="一句话或一段话，介绍这个故事…"
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <DialogFooter className="pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建小说'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
