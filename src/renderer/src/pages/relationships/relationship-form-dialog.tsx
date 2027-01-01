import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import { DefaultRelationshipTypes, type RelationshipDto } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'

export type RelationshipFormState =
  | { mode: 'create' }
  | { mode: 'edit'; relationship: RelationshipDto }
  | null

interface RelationshipFormDialogProps {
  novelId: number
  state: RelationshipFormState
  onClose: () => void
  onSaved?: (relationship: RelationshipDto) => void
}

export function RelationshipFormDialog({
  novelId,
  state,
  onClose,
  onSaved,
}: RelationshipFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        {state ? (
          <RelationshipFormInner
            key={state.mode === 'edit' ? `edit-${state.relationship.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.relationship : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function RelationshipFormInner({
  novelId,
  editing,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: RelationshipDto | null
  onClose: () => void
  onSaved?: (relationship: RelationshipDto) => void
}) {
  const characters = useWorkspaceDataStore((s) => s.characters)
  const refreshRelationships = useWorkspaceDataStore((s) => s.refreshRelationships)
  const refreshCharacters = useWorkspaceDataStore((s) => s.refreshCharacters)

  const [sourceId, setSourceId] = useState(editing ? String(editing.sourceId) : '')
  const [targetId, setTargetId] = useState(editing ? String(editing.targetId) : '')
  const [type, setType] = useState(editing?.type ?? DefaultRelationshipTypes[0])
  const [description, setDescription] = useState(editing?.description ?? '')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const typeOptions = Array.from(new Set<string>([...DefaultRelationshipTypes, type]))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!sourceId || !targetId) {
      setError('请选择关系两端的人物')
      return
    }
    if (sourceId === targetId) {
      setError('不能为人物建立与自己的关系')
      return
    }
    setSubmitting(true)
    try {
      let saved: RelationshipDto
      if (editing) {
        saved = await unwrap(
          window.api.relationships.update({
            id: editing.id,
            sourceId: Number(sourceId),
            targetId: Number(targetId),
            type,
            description,
          }),
        )
        toast.success('人物关系已更新')
      } else {
        saved = await unwrap(
          window.api.relationships.create({
            novelId,
            sourceId: Number(sourceId),
            targetId: Number(targetId),
            type,
            description,
          }),
        )
        toast.success('人物关系已创建')
      }
      await Promise.all([refreshRelationships(), refreshCharacters()])
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '更新关系失败' : '创建关系失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑人物关系' : '新建人物关系'}</DialogTitle>
        <DialogDescription>
          关系有方向：从左前方的人物指向另一人物。例如“师父 → 徒弟”。修改会同步反映在双方的详情中。
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div className="space-y-1.5">
            <Label>源头人物</Label>
            <Select value={sourceId} onValueChange={(v) => { setSourceId(v); setError('') }}>
              <SelectTrigger>
                <SelectValue placeholder="选择人物" />
              </SelectTrigger>
              <SelectContent>
                {characters.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="pb-2 text-muted-foreground">→</div>
          <div className="space-y-1.5">
            <Label>目标人物</Label>
            <Select value={targetId} onValueChange={(v) => { setTargetId(v); setError('') }}>
              <SelectTrigger>
                <SelectValue placeholder="选择人物" />
              </SelectTrigger>
              <SelectContent>
                {characters.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}

        <div className="space-y-1.5">
          <Label>关系类型</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {typeOptions.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="relationship-description">关系描述</Label>
          <Textarea
            id="relationship-description"
            value={description}
            rows={4}
            maxLength={2000}
            placeholder="这段关系的由来、现状、彼此的态度或隐藏的张力…"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建关系'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
