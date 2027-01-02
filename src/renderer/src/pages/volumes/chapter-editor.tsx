import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Focus, Placeholder } from '@tiptap/extensions'
import {
  AlertCircle,
  Bold,
  Check,
  Diamond,
  Focus as FocusIcon,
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
  RemoveFormatting,
  Save,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/lib/ipc.ts'
import {
  cn,
  countHtmlWords,
  formatDateTime,
  formatWordCount,
  getErrorMessage,
} from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { usePreferencesStore } from '@/stores/preferences.ts'
import { useUiStore } from '@/stores/ui.ts'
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
      <div className="nf-editor-desk flex h-full min-h-0 flex-col">
        <div className="h-13 shrink-0 border-b border-border/80 bg-editor" />
        <EmptyState
          icon={AlertCircle}
          title="无法打开章节"
          description={error}
          className="flex-1 px-8"
        />
      </div>
    )
  }

  if (!chapter) return <EditorSkeleton />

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
  const volumes = useWorkspaceDataStore((s) => s.volumes)
  const focusMode = useUiStore((s) => s.editorFocusMode)
  const setFocusMode = useUiStore((s) => s.setEditorFocusMode)

  const [liveWordCount, setLiveWordCount] = useState(chapter.wordCount)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [lastSavedAt, setLastSavedAt] = useState(chapter.updatedAt)
  const [dirtyToken, setDirtyToken] = useState(0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [revisionBusy, setRevisionBusy] = useState(false)
  const [titleScrolledAway, setTitleScrolledAway] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const sheetTitleRef = useRef<HTMLHeadingElement>(null)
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
      // Focus mode relies on has-focus on the top-level block node.
      Focus.configure({ mode: 'shallowest' }),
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

  /** Show a compact chapter title in the top bar once the sheet title leaves the viewport. */
  function handleScroll() {
    const scroller = scrollRef.current
    const title = sheetTitleRef.current
    if (!scroller || !title) return
    const away = title.getBoundingClientRect().bottom < scroller.getBoundingClientRect().top + 8
    setTitleScrolledAway((prev) => (prev === away ? prev : away))
  }

  function toggleFocusMode() {
    const next = !focusMode
    setFocusMode(next)
    // Fading requires editor focus only when enabling the mode.
    if (next && editor && !editor.isFocused) editor.commands.focus()
  }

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

  const volumeTitle = volumes.find((v) => v.id === chapter.volumeId)?.title ?? null
  // Scale the sheet title with body font size so large body text stays balanced.
  const titleSize = Math.round(Math.max(25, editorFontSize * 1.45))

  const statusView: ReactNode =
    status === 'saving' ? (
      <StatusPill className="bg-muted text-muted-foreground">
        <LoaderCircle className="size-3.5 animate-spin" />
        正在保存…
      </StatusPill>
    ) : status === 'dirty' ? (
      <StatusPill className="bg-warning/10 text-warning">
        <span className="size-1.5 animate-pulse rounded-full bg-warning" />
        等待自动保存…
      </StatusPill>
    ) : status === 'error' ? (
      <button
        type="button"
        onClick={() => void flushRef.current(false)}
        className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 text-xs text-destructive transition-colors hover:bg-destructive/15"
      >
        <AlertCircle className="size-3.5" />
        保存失败，点击重试
      </button>
    ) : (
      <StatusPill className="bg-muted/70 text-muted-foreground">
        <Check className="size-3.5 text-success" />
        已保存于 {timeFormatter.format(new Date(lastSavedAt))}
      </StatusPill>
    )

  return (
    // Container queries cannot target the container element itself, so @container stays on the wrapper.
    <div className="@container flex h-full min-h-0 flex-col">
      {/* Keep one-row mode wide enough to leave room for the compact title next to the toolbar. */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border/80 bg-editor px-5 py-2 @min-[960px]:h-13 @min-[960px]:flex-nowrap @min-[960px]:py-0">
        <div className="flex min-w-0 flex-1 items-center">
          {titleScrolledAway ? (
            <h2 className="truncate font-serif text-[15px] font-semibold" title={chapter.title}>
              {chapter.title}
            </h2>
          ) : null}
        </div>
        <Toolbar
          editor={editor}
          className="order-last basis-full justify-center @min-[960px]:order-none @min-[960px]:shrink-0 @min-[960px]:basis-auto"
        />
        <div className="flex flex-1 items-center justify-end gap-1.5">
          <ToolbarButton
            title={focusMode ? '关闭专注模式' : '开启专注模式：淡化当前段落以外的正文'}
            active={focusMode}
            disabled={!editor}
            onClick={toggleFocusMode}
          >
            <FocusIcon className="size-4" strokeWidth={1.75} />
          </ToolbarButton>
          <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSaveRevision()}
            disabled={revisionBusy}
            title="把当前正文保存为一个可恢复的历史版本"
          >
            {revisionBusy ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            保存版本
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleOpenHistory()}
            title="查看并恢复历史版本"
          >
            <History className="size-3.5" />
            历史版本
          </Button>
        </div>
      </header>

      {/* Paper sheet on the desk */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="nf-editor-desk @container flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pt-5 pb-5 @max-[640px]:px-4"
      >
        <article className="mx-auto flex w-full max-w-[800px] flex-1 flex-col rounded-xl border border-black/6 bg-editor shadow-[0_1px_2px_rgba(55,53,47,0.04),0_18px_40px_-24px_rgba(55,53,47,0.3)]">
          <header className="px-16 pt-12 text-center select-none @max-[640px]:px-10">
            <p className="text-xs tracking-[0.22em] text-primary/80">{volumeTitle ?? '未分卷'}</p>
            <h2
              ref={sheetTitleRef}
              className="mt-3 font-serif leading-snug font-semibold tracking-[0.06em] text-foreground"
              style={{ fontSize: titleSize }}
            >
              {chapter.title}
            </h2>
            <p className="mt-3 text-xs text-muted-foreground">
              创建于 {formatDateTime(chapter.createdAt)}
            </p>
            <div
              aria-hidden
              className="mt-6 flex items-center justify-center gap-3 text-primary/50"
            >
              <span className="h-px w-16 bg-linear-to-r from-transparent to-current" />
              <Diamond className="size-2 fill-current" />
              <span className="h-px w-16 bg-linear-to-l from-transparent to-current" />
            </div>
          </header>

          <div
            className={cn(
              'flex min-h-0 flex-1 flex-col px-16 pt-9 pb-16 @max-[640px]:px-10',
              editorFontFamily === 'serif' ? 'font-serif' : 'font-sans',
            )}
            style={{ fontSize: editorFontSize, lineHeight: 1.9 }}
          >
            <EditorContent
              editor={editor}
              className={cn('flex min-h-0 flex-1 flex-col', focusMode && 'nf-editor--focus')}
            />
          </div>
        </article>
      </div>

      {/* Status bar: word count and save state on the left, autosave details on the right */}
      <footer className="flex h-8 shrink-0 items-center justify-between gap-4 border-t border-border/80 bg-editor px-5 text-xs text-muted-foreground">
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="tabular-nums">
            正文{' '}
            <span className="font-medium text-foreground/80">{formatWordCount(liveWordCount)}</span>{' '}
            字
          </span>
          {statusView}
        </div>
        <span className="truncate">
          自动保存已开启（停顿 {(autosaveDelayMs / 1000).toFixed(1)} 秒后保存）· 每 10
          分钟自动留存一个历史版本
        </span>
      </footer>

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

function StatusPill({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs tabular-nums',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Loading placeholder matching the final sheet and responsive header heights. */
function EditorSkeleton() {
  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <div className="h-[79px] shrink-0 border-b border-border/80 bg-editor @min-[960px]:h-13" />
      <div className="nf-editor-desk @container flex min-h-0 flex-1 flex-col px-4 pt-5 pb-5 @min-[641px]:px-8">
        <div className="mx-auto flex w-full max-w-[800px] flex-1 flex-col rounded-xl border border-black/6 bg-editor px-10 pt-12 @min-[641px]:px-16">
          <div className="mx-auto h-3 w-16 animate-pulse rounded-full bg-muted" />
          <div className="mx-auto mt-4 h-8 w-56 animate-pulse rounded bg-muted" />
          <div className="mt-12 space-y-3">
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </div>
      <div className="h-8 shrink-0 border-t border-border/80 bg-editor" />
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
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30',
        active
          ? 'bg-primary/12 text-primary'
          : 'text-muted-foreground hover:bg-foreground/6 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function ToolbarDivider() {
  return <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
}

function Toolbar({ editor, className }: { editor: Editor | null; className?: string }) {
  if (!editor) return null
  return (
    <div
      role="toolbar"
      aria-label="正文格式"
      className={cn('flex min-w-0 items-center gap-0.5', className)}
    >
      <ToolbarButton
        title="加粗 (Ctrl+B)"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="斜体 (Ctrl+I)"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="下划线 (Ctrl+U)"
        active={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="删除线"
        active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="size-4" strokeWidth={1.75} />
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        title="一级标题"
        active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="二级标题"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="三级标题"
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="size-4" strokeWidth={1.75} />
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        title="无序列表"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="有序列表"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="引用"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="分割线"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        <Minus className="size-4" strokeWidth={1.75} />
      </ToolbarButton>

      <ToolbarDivider />

      <ToolbarButton
        title="撤销 (Ctrl+Z)"
        disabled={!editor.can().chain().focus().undo().run()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="重做 (Ctrl+Shift+Z)"
        disabled={!editor.can().chain().focus().redo().run()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
      <ToolbarButton
        title="清除文字格式"
        onClick={() => editor.chain().focus().unsetAllMarks().run()}
      >
        <RemoveFormatting className="size-4" strokeWidth={1.75} />
      </ToolbarButton>
    </div>
  )
}
