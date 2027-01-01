import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import {
  DefaultSettingCategories,
  type WorldSettingDto,
} from '@shared/ipc.ts'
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
import { TagInput } from '@/components/tag-input.tsx'
import { CheckboxGroup } from '@/components/checkbox-group.tsx'

export type SettingFormState = { mode: 'create' } | { mode: 'edit'; setting: WorldSettingDto } | null

interface SettingFormDialogProps {
  novelId: number
  state: SettingFormState
  onClose: () => void
  onSaved?: (setting: WorldSettingDto) => void
}

export function SettingFormDialog({ novelId, state, onClose, onSaved }: SettingFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-2xl gap-3 overflow-y-auto">
        {state ? (
          <SettingFormInner
            key={state.mode === 'edit' ? `edit-${state.setting.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.setting : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function SettingFormInner({
  novelId,
  editing,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: WorldSettingDto | null
  onClose: () => void
  onSaved?: (setting: WorldSettingDto) => void
}) {
  const settings = useWorkspaceDataStore((s) => s.settings)
  const characters = useWorkspaceDataStore((s) => s.characters)
  const events = useWorkspaceDataStore((s) => s.events)
  const refreshSettings = useWorkspaceDataStore((s) => s.refreshSettings)
  const refreshCharacters = useWorkspaceDataStore((s) => s.refreshCharacters)
  const refreshEvents = useWorkspaceDataStore((s) => s.refreshEvents)

  const [category, setCategory] = useState(editing?.category ?? DefaultSettingCategories[0])
  const [name, setName] = useState(editing?.name ?? '')
  const [summary, setSummary] = useState(editing?.summary ?? '')
  const [content, setContent] = useState(editing?.content ?? '')
  const [tags, setTags] = useState<string[]>(editing?.tags ?? [])
  const [characterIds, setCharacterIds] = useState<number[]>(editing?.characterIds ?? [])
  const [eventIds, setEventIds] = useState<number[]>(editing?.eventIds ?? [])
  const [nameError, setNameError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const categoryOptions = Array.from(
    new Set<string>([...DefaultSettingCategories, ...settings.map((s) => s.category)]),
  )

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    const trimmedCategory = category.trim()
    let invalid = false
    if (!trimmedCategory) {
      setCategoryError('请选择或填写分类')
      invalid = true
    }
    if (!trimmedName) {
      setNameError('设定名称不能为空')
      invalid = true
    }
    if (invalid) return

    setSubmitting(true)
    try {
      let saved: WorldSettingDto
      if (editing) {
        saved = await unwrap(
          window.api.worldSettings.update({
            id: editing.id,
            category: trimmedCategory,
            name: trimmedName,
            summary,
            content,
            tags,
            characterIds,
            eventIds,
          }),
        )
        toast.success('设定已保存', { description: `《${saved.name}》` })
      } else {
        saved = await unwrap(
          window.api.worldSettings.create({
            novelId,
            category: trimmedCategory,
            name: trimmedName,
            summary,
            content,
            tags,
            characterIds,
            eventIds,
          }),
        )
        toast.success('设定已创建', { description: `《${saved.name}》已加入资料库` })
      }
      await Promise.all([refreshSettings(), refreshCharacters(), refreshEvents()])
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '保存设定失败' : '创建设定失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑世界设定' : '新建世界设定'}</DialogTitle>
        <DialogDescription>
          记录这个世界的规则、地点、组织与历史。修改正文时，旧内容会自动保留为历史版本。
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-[1fr_200px] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="setting-name">
              设定名称 <span className="text-destructive">*</span>
            </Label>
            <Input
              id="setting-name"
              value={name}
              autoFocus
              maxLength={100}
              placeholder="例如：北境永冬长城"
              aria-invalid={!!nameError}
              onChange={(e) => {
                setName(e.target.value)
                if (nameError) setNameError('')
              }}
            />
            {nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setting-category">
              分类 <span className="text-destructive">*</span>
            </Label>
            <Input
              id="setting-category"
              value={category}
              list="setting-category-options"
              maxLength={30}
              placeholder="选择或输入自定义分类"
              aria-invalid={!!categoryError}
              onChange={(e) => {
                setCategory(e.target.value)
                if (categoryError) setCategoryError('')
              }}
            />
            <datalist id="setting-category-options">
              {categoryOptions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            {categoryError ? <p className="text-xs text-destructive">{categoryError}</p> : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setting-summary">简述</Label>
          <Textarea
            id="setting-summary"
            value={summary}
            rows={2}
            maxLength={1000}
            className="min-h-16"
            placeholder="一两句话概括这条设定，方便列表快速浏览。"
            onChange={(e) => setSummary(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setting-content">详细内容</Label>
          <Textarea
            id="setting-content"
            value={content}
            rows={9}
            className="min-h-44"
            placeholder="展开描述这条设定的细节、规则、历史沿革、注意事项……"
            onChange={(e) => setContent(e.target.value)}
          />
          <p className="text-right text-xs text-muted-foreground">{content.length.toLocaleString('zh-CN')} 字符</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setting-tags">标签</Label>
          <TagInput id="setting-tags" value={tags} onChange={setTags} />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>关联人物</Label>
            <CheckboxGroup
              options={characters.map((c) => ({ id: c.id, label: c.name, hint: c.identity }))}
              value={characterIds}
              onChange={setCharacterIds}
              emptyText="还没有人物档案，可稍后再来关联"
            />
          </div>
          <div className="space-y-1.5">
            <Label>关联事件</Label>
            <CheckboxGroup
              options={events.map((ev) => ({ id: ev.id, label: ev.name, hint: ev.storyTime }))}
              value={eventIds}
              onChange={setEventIds}
              emptyText="还没有剧情事件，可稍后再来关联"
            />
          </div>
        </div>

        <DialogFooter className="pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建设定'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
