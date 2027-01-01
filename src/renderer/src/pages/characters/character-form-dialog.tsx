import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { getErrorMessage } from '@/lib/utils.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import {
  CharacterStates,
  type CharacterDto,
  type CharacterState,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'
import { TagInput } from '@/components/tag-input.tsx'
import { CheckboxGroup } from '@/components/checkbox-group.tsx'

export type CharacterFormState = { mode: 'create' } | { mode: 'edit'; character: CharacterDto } | null

interface CharacterFormDialogProps {
  novelId: number
  state: CharacterFormState
  onClose: () => void
  onSaved?: (character: CharacterDto) => void
}

const GENDER_SUGGESTIONS = ['男', '女', '其他', '未知']

export function CharacterFormDialog({ novelId, state, onClose, onSaved }: CharacterFormDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl gap-3 overflow-y-auto">
        {state ? (
          <CharacterFormInner
            key={state.mode === 'edit' ? `edit-${state.character.id}` : 'create'}
            novelId={novelId}
            editing={state.mode === 'edit' ? state.character : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function CharacterFormInner({
  novelId,
  editing,
  onClose,
  onSaved,
}: {
  novelId: number
  editing: CharacterDto | null
  onClose: () => void
  onSaved?: (character: CharacterDto) => void
}) {
  const settings = useWorkspaceDataStore((s) => s.settings)
  const refreshCharacters = useWorkspaceDataStore((s) => s.refreshCharacters)
  const refreshSettings = useWorkspaceDataStore((s) => s.refreshSettings)

  const [name, setName] = useState(editing?.name ?? '')
  const [aliases, setAliases] = useState(editing?.aliases ?? '')
  const [gender, setGender] = useState(editing?.gender ?? '')
  const [age, setAge] = useState(editing?.age ?? '')
  const [currentState, setCurrentState] = useState<CharacterState>(editing?.currentState ?? '正常')
  const [identity, setIdentity] = useState(editing?.identity ?? '')
  const [faction, setFaction] = useState(editing?.faction ?? '')
  const [appearance, setAppearance] = useState(editing?.appearance ?? '')
  const [personality, setPersonality] = useState(editing?.personality ?? '')
  const [background, setBackground] = useState(editing?.background ?? '')
  const [abilities, setAbilities] = useState(editing?.abilities ?? '')
  const [possessions, setPossessions] = useState(editing?.possessions ?? '')
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [tags, setTags] = useState<string[]>(editing?.tags ?? [])
  const [settingIds, setSettingIds] = useState<number[]>(editing?.settingIds ?? [])
  const [nameError, setNameError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('人物姓名不能为空')
      return
    }
    setSubmitting(true)
    try {
      let saved: CharacterDto
      if (editing) {
        saved = await unwrap(
          window.api.characters.update({
            id: editing.id,
            name: trimmedName,
            aliases,
            gender,
            age,
            identity,
            faction,
            appearance,
            personality,
            background,
            abilities,
            possessions,
            currentState,
            notes,
            settingIds,
            tags,
          }),
        )
        toast.success('人物档案已保存', { description: saved.name })
      } else {
        saved = await unwrap(
          window.api.characters.create({
            novelId,
            name: trimmedName,
            aliases,
            gender,
            age,
            identity,
            faction,
            appearance,
            personality,
            background,
            abilities,
            possessions,
            currentState,
            notes,
            settingIds,
            tags,
          }),
        )
        toast.success('人物已创建', { description: `${saved.name} 已加入人物档案` })
      }
      await Promise.all([refreshCharacters(), refreshSettings()])
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.error(editing ? '保存人物失败' : '创建人物失败', { description: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? '编辑人物档案' : '新建人物档案'}</DialogTitle>
        <DialogDescription>
          除姓名外均可稍后补充。人物关系、参与事件可在对应栏目中维护。
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="col-span-2 space-y-1.5 md:col-span-1">
            <Label htmlFor="char-name">
              姓名 <span className="text-destructive">*</span>
            </Label>
            <Input
              id="char-name"
              value={name}
              autoFocus
              maxLength={80}
              placeholder="例如：沈青梧"
              aria-invalid={!!nameError}
              onChange={(e) => {
                setName(e.target.value)
                if (nameError) setNameError('')
              }}
            />
            {nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
          </div>
          <div className="col-span-2 space-y-1.5 md:col-span-1">
            <Label htmlFor="char-aliases">别名 / 道号</Label>
            <Input
              id="char-aliases"
              value={aliases}
              maxLength={300}
              placeholder="多个别名用顿号分隔"
              onChange={(e) => setAliases(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-gender">性别</Label>
            <Input
              id="char-gender"
              value={gender}
              list="char-gender-options"
              maxLength={30}
              placeholder="可不填"
              onChange={(e) => setGender(e.target.value)}
            />
            <datalist id="char-gender-options">
              {GENDER_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-age">年龄 / 纪元</Label>
            <Input
              id="char-age"
              value={age}
              maxLength={50}
              placeholder="如：二十七岁 / 玄历三百年"
              onChange={(e) => setAge(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="char-identity">身份</Label>
            <Input
              id="char-identity"
              value={identity}
              maxLength={120}
              placeholder="如：北境守将 / 流放者"
              onChange={(e) => setIdentity(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-faction">所属势力</Label>
            <Input
              id="char-faction"
              value={faction}
              maxLength={100}
              placeholder="如：观星台"
              onChange={(e) => setFaction(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>当前状态</Label>
            <Select value={currentState} onValueChange={(v) => setCurrentState(v as CharacterState)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CharacterStates.map((state) => (
                  <SelectItem key={state} value={state}>
                    {state}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="char-appearance">外貌特征</Label>
            <Textarea
              id="char-appearance"
              value={appearance}
              rows={3}
              className="min-h-20"
              maxLength={3000}
              placeholder="容貌、衣着、体态、标志性特征…"
              onChange={(e) => setAppearance(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-personality">性格特点</Label>
            <Textarea
              id="char-personality"
              value={personality}
              rows={3}
              className="min-h-20"
              maxLength={3000}
              placeholder="性情、习惯、说话方式、价值观…"
              onChange={(e) => setPersonality(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-background">人物经历</Label>
            <Textarea
              id="char-background"
              value={background}
              rows={3}
              className="min-h-20"
              maxLength={5000}
              placeholder="出身、关键往事、加入某组织的缘由…"
              onChange={(e) => setBackground(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-abilities">能力特长</Label>
            <Textarea
              id="char-abilities"
              value={abilities}
              rows={3}
              className="min-h-20"
              maxLength={3000}
              placeholder="武艺、法术、智谋、特殊天赋…"
              onChange={(e) => setAbilities(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-possessions">持有物品</Label>
            <Textarea
              id="char-possessions"
              value={possessions}
              rows={2}
              className="min-h-16"
              maxLength={3000}
              placeholder="随身器物、信物、武器…"
              onChange={(e) => setPossessions(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="char-notes">作者备注</Label>
            <Textarea
              id="char-notes"
              value={notes}
              rows={2}
              className="min-h-16"
              maxLength={5000}
              placeholder="剧情伏笔、人物弧光、写作提醒…"
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="char-tags">标签</Label>
          <TagInput id="char-tags" value={tags} onChange={setTags} placeholder="如：主角、反派、北境阵营…" />
        </div>

        <div className="space-y-1.5">
          <Label>关联世界设定</Label>
          <CheckboxGroup
            options={settings.map((s) => ({ id: s.id, label: s.name, hint: s.category }))}
            value={settingIds}
            onChange={setSettingIds}
            emptyText="还没有世界设定，可先创建设定后再关联"
          />
        </div>

        <DialogFooter className="pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {editing ? '保存修改' : '创建人物'}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
