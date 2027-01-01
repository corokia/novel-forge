import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extensions'
import {
  AlertCircle,
  Bold,
  Check,
  Heading1,
  Heading2,
  Heading3,
  History,
  Italic,
  List as ListIcon,
  ListOrdered,
  LoaderCircle,
  Minus,
  Quote,
  Redo2,
  Save,
  Strikethrough,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import { cn, countHtmlWords, formatDateTime, formatWordCount, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { usePreferencesStore } from '@/stores/preferences.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { ChapterDto } from '@shared/ipc.ts'
import { Button } from '@/components/ui/button.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { RevisionHistoryDialog } from '@/components/revisions/revision-history-dialog.tsx'

const timeFormatter = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' })

/** 章节编辑器入口：按章节 id 加载完整正文，再挂载 TipTap 编辑画布。 */
export function ChapterEditor({ chapterId }: { chapterId: number }) {
  const patchChapter = useWorkspaceDataStore((s) => s.patchChapter)
  const [chapter, setChapter] = useState<ChapterDto | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function fetchChapter() {
      try {
        const data = await unwrap(window.api.chapters.get(chapterId))
        if (!cancelled) setChapter(data)
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err))
      }
    }
    void fetchChapter()
    return () => {
      cancelled = true
    }
  }, [chapterId])

  if (error) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="无法打开章节"
        description={error}
        className="h-full px-8"
      />
    )
  }

  if (!chapter) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <LoaderCircle className="size-5 animate-spin" />
      </div>
    )
  }

  return <EditorCanvas key={chapter.id} chapter={chapter} onSummaryChange={patchChapter} />
}

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function EditorCanvas({
  chapter,
  onSummaryChange,
}: {
  chapter: ChapterDto
  onSummaryChange: (chapter: ChapterDto) => void
}) {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const preferences = usePreferencesStore((s) => s.preferences)
  const { editorFontFamily, editorFontSize, autosaveDelayMs } = preferences

  const [liveWordCount, setLiveWordCount] = useState(chapter.wordCount)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [lastSavedAt, setLastSavedAt] = useState(chapter.updatedAt)
  const [dirtyToken, setDirtyToken] = useState(0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [revisionBusy, setRevisionBusy] = useState(false)

  const latestHtmlRef = useRef(chapter.content)
  const savedHtmlRef = useRef(chapter.content)
  const savingRef = useRef(false)
  const pendingRef = useRef(false)
  const mountedRef = useRef(true)
  const flushRef = useRef<(silent?: boolean) => Promise<boolean>>(async () => true)

  async function flush(silent = false): Promise<boolean> {
    const html = latestHtmlRef.current
    if (html === savedHtmlRef.current) return true
    if (savingRef.current) {
      pendingRef.current = true
      return false
    }

    savingRef.current = true
    if (mountedRef.current) setStatus('saving')
    let failed = false
    try {
      const updated = await unwrap(window.api.chapters.update({ id: chapter.id, content: html }))
      savedHtmlRef.current = html
      onSummaryChange(updated)
      if (mountedRef.current) setLastSavedAt(updated.updatedAt)
    } catch (err) {
      failed = true
      pendingRef.current = false
      if (mountedRef.current) setStatus('error')
      if (!silent) toast.error('章节保存失败', { description: getErrorMessage(err) })
    } finally {
      savingRef.current = false
      const editingAgain = latestHtmlRef.current !== savedHtmlRef.current
      if (mountedRef.current) {
        if (failed) {
          // 保留 error 状态，等待用户重试或继续输入时再次触发
        } else {
          setStatus(editingAgain ? 'dirty' : 'saved')
        }
      }
      if (!failed) {
        if (pendingRef.current || editingAgain) {
          pendingRef.current = false
          void flushRef.current(true)
        }
      }
    }
    return !failed && savedHtmlRef.current === html
  }

  // 每次提交后把最新的 flush 放到 ref 中，供防抖计时器、失焦与卸载清理调用
  useEffect(() => {
    flushRef.current = flush
  })

  /** 等待正在进行的保存落盘，确保手动存版本前数据库里是最新正文。 */
  async function ensureSaved(): Promise<boolean> {
    for (let i = 0; i < 40; i++) {
      const ok = await flushRef.current(true)
      if (ok && latestHtmlRef.current === savedHtmlRef.current) return true
      await sleep(100)
    }
    return savedHtmlRef.current === latestHtmlRef.current
  }

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: '在这里写下本章正文……' }),
    ],
    content: chapter.content,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: 'nf-editor-content',
        spellcheck: 'false',
      },
    },
    onUpdate: ({ editor: current }) => {
      const html = current.getHTML()
      latestHtmlRef.current = html
      setLiveWordCount(countHtmlWords(html))
      if (html !== savedHtmlRef.current) {
        setStatus((prev) => (prev === 'saving' ? 'saving' : 'dirty'))
        setDirtyToken((token) => token + 1)
      }
    },
    onBlur: () => {
      void flushRef.current(true)
    },
  })

  // 自动保存防抖：每次输入重置计时器，停止输入达到设定延迟后落盘
  useEffect(() => {
    if (dirtyToken === 0) return
    const timer = setTimeout(() => {
      void flushRef.current(true)
    }, autosaveDelayMs)
    return () => clearTimeout(timer)
  }, [dirtyToken, autosaveDelayMs])

  // 切换章节或离开工作台时，立即保存尚未落盘的内容
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      void flushRef.current(true)
    }
  }, [])

  async function handleSaveRevision() {
    setRevisionBusy(true)
    try {
      const saved = await ensureSaved()
      if (!saved) {
        toast.error('保存版本失败', { description: '正文尚未成功保存到数据库，请稍后重试' })
        return
      }
      const result = await unwrap(
        window.api.revisions.create({ novelId, entityType: 'chapter', entityId: chapter.id }),
      )
      if (result.created) {
        toast.success('已保存历史版本', {
          description: `共 ${formatWordCount(result.revision.wordCount)} 字`,
        })
      } else {
        toast.info('内容与最近一个历史版本一致，无需重复保存')
      }
    } catch (err) {
      toast.error('保存版本失败', { description: getErrorMessage(err) })
    } finally {
      setRevisionBusy(false)
    }
  }

  async function handleOpenHistory() {
    await ensureSaved()
    setHistoryOpen(true)
  }

  async function handleRestored() {
    try {
      const fresh = await unwrap(window.api.chapters.get(chapter.id))
      latestHtmlRef.current = fresh.content
      savedHtmlRef.current = fresh.content
      editor?.commands.setContent(fresh.content, { emitUpdate: false })
      setLiveWordCount(fresh.wordCount)
      setLastSavedAt(fresh.updatedAt)
      setStatus('saved')
      onSummaryChange(fresh)
    } catch (err) {
      toast.error('刷新章节内容失败', { description: getErrorMessage(err) })
    }
  }

  const statusView: ReactNode =
    status === 'saving' ? (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <LoaderCircle className="size-3.5 animate-spin" />
        正在保存…
      </span>
    ) : status === 'dirty' ? (
      <span className="inline-flex items-center gap-1.5 text-warning">
        <span className="size-1.5 rounded-full bg-warning" />
        等待自动保存…
      </span>
    ) : status === 'error' ? (
      <button
        type="button"
        onClick={() => void flushRef.current(false)}
        className="inline-flex items-center gap-1.5 text-destructive hover:underline"
      >
        <AlertCircle className="size-3.5" />
        保存失败，点击重试
      </button>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Check className="size-3.5 text-success" />
        已保存于 {timeFormatter.format(new Date(lastSavedAt))}
      </span>
    )

  return (
    <div className="flex h-full min-h-0 flex-col bg-editor">
      {/* 编辑器头部 */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-background/60 px-7 py-3.5">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-lg font-semibold leading-snug">{chapter.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {statusView}
            <span>创建于 {formatDateTime(chapter.createdAt)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSaveRevision()}
            disabled={revisionBusy}
            title="把当前正文保存为一个可恢复的历史版本"
          >
            {revisionBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            保存版本
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleOpenHistory()}
            title="查看并恢复历史版本"
          >
            <History className="size-3.5" />
            历史版本
          </Button>
        </div>
      </div>

      {/* 富文本工具栏 */}
      <Toolbar editor={editor} />

      {/* 正文画布 */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-8 py-8">
          <div
            className={cn(
              'min-h-[52vh]',
              editorFontFamily === 'serif' ? 'font-serif' : 'font-sans',
            )}
            style={{ fontSize: `${editorFontSize}px`, lineHeight: 1.95 }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* 底部状态栏 */}
      <div className="flex shrink-0 items-center justify-between border-t border-border bg-background/60 px-7 py-2 text-xs text-muted-foreground">
        <span>正文 {formatWordCount(liveWordCount)} 字</span>
        <span>
          自动保存已开启（停顿 {(autosaveDelayMs / 1000).toFixed(1)} 秒后保存）· 每 10 分钟自动留存一个历史版本
        </span>
      </div>

      <RevisionHistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        entityType="chapter"
        entityId={chapter.id}
        entityTitle={chapter.title}
        onRestored={handleRestored}
      />
    </div>
  )
}

function ToolbarButton({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active?: boolean
  disabled?: boolean
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'flex size-7 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-35',
        active
          ? 'bg-accent text-accent-foreground'
          : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  if (!editor) return null
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-background/40 px-6 py-1.5">
      <ToolbarButton
        title="加粗 (Ctrl+B)"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="斜体 (Ctrl+I)"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="删除线"
        active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="size-4" />
      </ToolbarButton>

      <span className="mx-1 h-4 w-px bg-border" />

      <ToolbarButton
        title="一级标题"
        active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="二级标题"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="三级标题"
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="size-4" />
      </ToolbarButton>

      <span className="mx-1 h-4 w-px bg-border" />

      <ToolbarButton
        title="无序列表"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="有序列表"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="引用"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="size-4" />
      </ToolbarButton>
      <ToolbarButton title="分割线" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        <Minus className="size-4" />
      </ToolbarButton>

      <span className="mx-1 h-4 w-px bg-border" />

      <ToolbarButton
        title="撤销 (Ctrl+Z)"
        disabled={!editor.can().chain().focus().undo().run()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        title="重做 (Ctrl+Shift+Z)"
        disabled={!editor.can().chain().focus().redo().run()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="size-4" />
      </ToolbarButton>
    </div>
  )
}
