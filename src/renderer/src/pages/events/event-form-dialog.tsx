import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { EventDto } from '@shared/ipc.ts'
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

export type EventFormState = { mode: 'create' } | { mode: 'edit'; event: EventDto } | null

interface EventFormDialogProps {
  novelId: number
  state: EventFormState
  onClose: () => void
  onSaved?: (event: EventDto) => void
}

export function EventFormDialog({ novelId, state, onClose, onSaved }: EventFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl gap-3 overflow-y-auto">
        {state ? (
          <EventFormInner
            key={state.mode === 'edit' ? `edit-${state.event.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.event : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function EventFormInner({
  novelId,
  editing,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: EventDto | null
  onClose: () => void
  onSaved?: (event: EventDto) => void
}) {
  const characters = useWorkspaceDataStore((s) => s.characters)
  const settings = useWorkspaceDataStore((s) => s.settings)
  const chapters = useWorkspaceDataStore((s) => s.chapters)
  const volumes = useWorkspaceDataStore((s) => s.volumes)
  const refreshEvents = useWorkspaceDataStore((s) => s.refreshEvents)
  const refreshSettings = useWorkspaceDataStore((s) => s.refreshSettings)
  const refreshCharacters = useWorkspaceDataStore((s) => s.refreshCharacters)

  const [name, setName] = useState(editing?.name ?? '')
  const [storyTime, setStoryTime] = useState(editing?.storyTime ?? '')
  const [timeOrder, setTimeOrder] = useState(
    editing && editing.timeOrder !== 0 ? String(editing.timeOrder) : '',
  )
  const [location, setLocation] = useState(editing?.location ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [tags, setTags] = useState<string[]>(editing?.tags ?? [])
  const [characterIds, setCharacterIds] = useState<number[]>(editing?.characterIds ?? [])
  const [settingIds, setSettingIds] = useState<number[]>(editing?.settingIds ?? [])
  const [chapterIds, setChapterIds] = useState<number[]>(editing?.chapterIds ?? [])
  const [nameError, setNameError] = useState('')
  const [orderError, setOrderError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const volumeTitle = new Map(volumes.map((v) => [v.id, v.title]))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('事件名称不能为空')
      return
    }
    let parsedOrder = 0
    if (timeOrder.trim() !== '') {
      parsedOrder = Number(timeOrder)
      if (!Number.isInteger(parsedOrder) || Math.abs(parsedOrder) > 1_000_000_000) {
        setOrderError('请输入整数（范围在 ±10 亿以内）')
        return
      }
    }

    setSubmitting(true)
    try {
      let saved: EventDto
      if (editing) {
        saved = await unwrap(
          window.api.events.update({
            id: editing.id,
            name: trimmedName,
            storyTime,
            timeOrder: parsedOrder,
            location,
            description,
            tags,
            characterIds,
            settingIds,
            chapterIds,
          }),
        )
        toast.success('剧情事件已保存', { description: saved.name })
      } else {
        saved = await unwrap(
          window.api.events.create({
            novelId,
            name: trimmedName,
            storyTime,
            timeOrder: parsedOrder,
            location,
            description,
            tags,
            characterIds,
            settingIds,
            chapterIds,
          }),
        )
        toast.success('剧情事件已创建', { description: saved.name })
      }
      await Promise.all([refreshEvents(), refreshSettings(), refreshCharacters()])
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '保存事件失败' : '创建事件失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑剧情事件' : '新建剧情事件'}</DialogTitle>
        <DialogDescription>
          记录故事中发生的重要事件。虚构时间自由填写，再用“时间顺序值”排出先后。
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="event-name">
            事件名称 <span className="text-destructive">*</span>
          </Label>
          <Input
            id="event-name"
            value={name}
            autoFocus
            maxLength={120}
            placeholder="例如：永冬关失守"
            aria-invalid={!!nameError}
            onChange={(e) => {
              setName(e.target.value)
              if (nameError) setNameError('')
            }}
          />
          {nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_1fr_160px]">
          <div className="space-y-1.5">
            <Label htmlFor="event-time">虚构时间</Label>
            <Input
              id="event-time"
              value={storyTime}
              maxLength={100}
              placeholder="如：玄历三百年 初雪"
              onChange={(e) => setStoryTime(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-location">发生地点</Label>
            <Input
              id="event-location"
              value={location}
              maxLength={120}
              placeholder="如：北境 · 永冬关"
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-order">时间顺序值</Label>
            <Input
              id="event-order"
              value={timeOrder}
              inputMode="numeric"
              placeholder="默认 0"
              aria-invalid={!!orderError}
              onChange={(e) => {
                setTimeOrder(e.target.value)
                if (orderError) setOrderError('')
              }}
            />
            {orderError ? <p className="text-xs text-destructive">{orderError}</p> : <p className="text-xs text-muted-foreground">越小越早，可填负数</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="event-description">事件经过</Label>
          <Textarea
            id="event-description"
            value={description}
            rows={6}
            className="min-h-32"
            maxLength={10000}
            placeholder="起因、经过、结果，以及这一事件对故事走向的影响…"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="event-tags">标签</Label>
          <TagInput id="event-tags" value={tags} onChange={setTags} placeholder="如：主线、伏笔、转折…" />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>参与人物</Label>
            <CheckboxGroup
              options={characters.map((c) => ({ id: c.id, label: c.name, hint: c.identity }))}
              value={characterIds}
              onChange={setCharacterIds}
              emptyText="还没有人物档案"
            />
          </div>
          <div className="space-y-1.5">
            <Label>相关势力与设定</Label>
            <CheckboxGroup
              options={settings.map((s) => ({ id: s.id, label: s.name, hint: s.category }))}
              value={settingIds}
              onChange={setSettingIds}
              emptyText="还没有世界设定"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>关联章节</Label>
          <CheckboxGroup
            options={chapters.map((ch) => ({
              id: ch.id,
              label: ch.title,
              hint: ch.volumeId ? volumeTitle.get(ch.volumeId) : '未分卷',
            }))}
            value={chapterIds}
            onChange={setChapterIds}
            emptyText="还没有章节，可先创建正文后再关联"
          />
        </div>

        <DialogFooter className="pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建事件'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
