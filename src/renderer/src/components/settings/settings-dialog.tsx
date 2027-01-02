import { useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, LoaderCircle, RotateCcw, Settings, Type } from 'lucide-react'
import { toast } from 'sonner'
import { cn, getErrorMessage } from '@/lib/utils.ts'
import { useUiStore } from '@/stores/ui.ts'
import { usePreferencesStore } from '@/stores/preferences.ts'
import { DefaultPreferences, type AppPreferences } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Button, buttonVariants } from '@/components/ui/button.tsx'
import { Label } from '@/components/ui/label.tsx'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.tsx'

const DELAY_OPTIONS = [
  { value: 500, label: '0.5 秒（输入停顿后很快保存）' },
  { value: 800, label: '0.8 秒（推荐）' },
  { value: 1200, label: '1.2 秒（更安静）' },
  { value: 2000, label: '2 秒（尽量减少磁盘写入）' },
]

/** 软件设置：调整正文编辑器的字体、字号与自动保存延迟，持久化到本地数据库。 */
export function SettingsDialog() {
  const open = useUiStore((s) => s.settingsOpen)
  const setOpen = useUiStore((s) => s.setSettingsOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        {open ? <SettingsInner onClose={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function SettingsInner({ onClose }: { onClose: () => void }) {
  const preferences = usePreferencesStore((s) => s.preferences)
  const update = usePreferencesStore((s) => s.update)

  const [fontFamily, setFontFamily] = useState<AppPreferences['editorFontFamily']>(
    preferences.editorFontFamily,
  )
  const [fontSize, setFontSize] = useState(preferences.editorFontSize)
  const [autosaveDelayMs, setAutosaveDelayMs] = useState(preferences.autosaveDelayMs)
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.api.meta
      .info()
      .then((res) => {
        if (!cancelled && res.ok) setVersion(res.data.version)
      })
      .catch(() => {
        // Version display is informational only; never block settings editing.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const delayOptions = DELAY_OPTIONS.some((item) => item.value === autosaveDelayMs)
    ? DELAY_OPTIONS
    : [
        { value: autosaveDelayMs, label: `${(autosaveDelayMs / 1000).toFixed(1)} 秒` },
        ...DELAY_OPTIONS,
      ]

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await update({ editorFontFamily: fontFamily, editorFontSize: fontSize, autosaveDelayMs })
      toast.success('软件设置已保存')
      onClose()
    } catch (err) {
      toast.error('保存设置失败', { description: getErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Settings className="size-4.5 text-primary" />
          软件设置
        </DialogTitle>
        <DialogDescription>
          这些偏好保存在本机，下一次打开应用时仍然生效。修改正文写作体验后可在下方实时预览。
        </DialogDescription>
      </DialogHeader>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label>正文字体</Label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  value: 'serif',
                  title: '衬线体',
                  desc: '宋体风格，更有书卷气，适合长篇阅读与沉浸写作',
                  sampleClass: 'font-serif',
                },
                {
                  value: 'sans',
                  title: '无衬线体',
                  desc: '系统黑体，笔画清晰，适合长时间快速输入',
                  sampleClass: 'font-sans',
                },
              ] as const
            ).map((option) => {
              const active = fontFamily === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFontFamily(option.value)}
                  className={cn(
                    'rounded-md border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-primary/55 bg-primary/8 ring-1 ring-primary/20'
                      : 'border-border bg-card hover:border-primary/35',
                  )}
                >
                  <div
                    className={cn(
                      'text-sm font-semibold',
                      option.value === 'serif' ? 'font-serif' : 'font-sans',
                    )}
                  >
                    {option.title}
                  </div>
                  <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {option.desc}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="editor-font-size">正文字号</Label>
            <span className="font-serif text-sm font-semibold text-primary tabular-nums">
              {fontSize} px
            </span>
          </div>
          <input
            id="editor-font-size"
            type="range"
            min={12}
            max={28}
            step={1}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>12 · 紧凑</span>
            <span>17 · 默认</span>
            <span>28 · 大字</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>自动保存延迟</Label>
          <Select
            value={String(autosaveDelayMs)}
            onValueChange={(v) => setAutosaveDelayMs(Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {delayOptions.map((option) => (
                <SelectItem key={option.value} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs leading-relaxed text-muted-foreground">
            停止输入达到该时长后自动把正文写入本地数据库；切换章节、编辑器失焦或离开工作台时也会立即保存。
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Type className="size-3.5" />
            效果预览
          </div>
          <div className="rounded-md border border-border bg-editor px-4 py-3.5">
            <p
              className={fontFamily === 'serif' ? 'font-serif' : 'font-sans'}
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.9 }}
            >
              雪落在永冬关的城墙上，像一封迟到了三百年的信。沈青梧握紧缰绳，听见风里有铁器相撞的声音。
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-md border border-border bg-muted/25 px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium">
              关于与更新
              {version ? (
                <span className="ml-2 font-normal text-muted-foreground">当前版本 v{version}</span>
              ) : null}
            </div>
            <a
              href="https://github.com/corokia/novel-forge/releases"
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              <ExternalLink className="size-3.5" />
              打开发布页检查更新
            </a>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            下载新版安装包后直接覆盖安装即可升级，书稿与设定数据会保留；升级前建议先在「数据管理」做一次备份。
          </p>
        </div>

        <DialogFooter className="pt-1">
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            onClick={() => {
              setFontFamily(DefaultPreferences.editorFontFamily)
              setFontSize(DefaultPreferences.editorFontSize)
              setAutosaveDelayMs(DefaultPreferences.autosaveDelayMs)
            }}
          >
            <RotateCcw className="size-3.5" />
            恢复默认
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
            保存设置
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
