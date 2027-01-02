import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import {
  BookText,
  CalendarClock,
  CornerDownLeft,
  Globe,
  LoaderCircle,
  Network,
  Search,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn, getErrorMessage } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore, type WorkspaceSection } from '@/stores/ui.ts'
import type { SearchResultItem, SearchResultType } from '@shared/ipc.ts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'

const TYPE_META: Record<
  SearchResultType,
  { label: string; icon: LucideIcon; section: WorkspaceSection }
> = {
  setting: { label: '世界设定', icon: Globe, section: 'settings' },
  character: { label: '人物档案', icon: Users, section: 'characters' },
  event: { label: '剧情事件', icon: CalendarClock, section: 'events' },
  chapter: { label: '章节正文', icon: BookText, section: 'volumes' },
  relationship: { label: '人物关系', icon: Network, section: 'relationships' },
}

const TYPE_ORDER: SearchResultType[] = ['setting', 'character', 'event', 'chapter', 'relationship']

/** 全局搜索对话框（Ctrl+K）：跨设定、人物、事件、章节正文与人物关系即时检索并跳转。 */
export function SearchDialog() {
  const open = useUiStore((s) => s.searchOpen)
  const setOpen = useUiStore((s) => s.setSearchOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-2 p-0">
        {open ? <SearchInner onClose={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function SearchInner({ onClose }: { onClose: () => void }) {
  const novelId = useNovelsStore((s) => s.currentNovelId)!
  const focus = useUiStore((s) => s.focus)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [searchedQuery, setSearchedQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const trimmed = query.trim()
  const freshResults = useMemo(
    () => (searchedQuery === trimmed ? results : []),
    [searchedQuery, trimmed, results],
  )
  const searching = trimmed !== '' && searchedQuery !== trimmed

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true)
      window.api.search
        .query(novelId, q)
        .then((result) => {
          if (!result.ok) throw new Error(result.error.message)
          return result.data
        })
        .then((response) => {
          if (cancelled) return
          setResults(response.items)
          setSearchedQuery(q)
          setActiveIndex(0)
        })
        .catch((err: unknown) => {
          if (cancelled) return
          setResults([])
          setSearchedQuery(q)
          toast.error('搜索失败', { description: getErrorMessage(err) })
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, novelId])

  const groups = useMemo(
    () =>
      TYPE_ORDER.map((type) => ({
        type,
        items: freshResults
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item.type === type),
      })).filter((group) => group.items.length > 0),
    [freshResults],
  )

  function openItem(item: SearchResultItem) {
    const meta = TYPE_META[item.type]
    if (item.type === 'setting' || item.type === 'character' || item.type === 'relationship' || item.type === 'event') {
      focus(meta.section, { type: item.type, id: item.id })
    } else {
      focus('volumes', { type: 'chapter', id: item.id })
    }
    onClose()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (freshResults.length) setActiveIndex((index) => (index + 1) % freshResults.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (freshResults.length) setActiveIndex((index) => (index - 1 + freshResults.length) % freshResults.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = freshResults[activeIndex]
      if (target) openItem(target)
    }
  }

  return (
    <>
      <DialogHeader className="border-b border-border px-4 pt-4 pb-3">
        <DialogTitle className="text-base">全局搜索</DialogTitle>
        <DialogDescription className="text-xs">
          在当前小说中搜索设定、人物、事件、章节正文与人物关系
        </DialogDescription>
      </DialogHeader>

      <div className="px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入关键词，例如人物名、地点、设定或正文片段…"
            maxLength={100}
            className="h-10 w-full rounded-md border border-border bg-input pr-10 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
          />
          {trimmed && (loading || searching) ? (
            <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : null}
        </div>
      </div>

      <div className="max-h-[55vh] min-h-44 overflow-y-auto px-2 pb-2">
        {!trimmed ? (
          <div className="flex h-44 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <Search className="size-6 text-muted-foreground/50" />
            <p>输入关键词开始搜索，结果会按内容类型分组显示。</p>
            <p className="text-xs text-muted-foreground/75">
              支持名称、别名、标签、描述以及章节正文中的任意文字
            </p>
          </div>
        ) : searching || (loading && freshResults.length === 0) ? (
          <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">
            正在搜索…
          </div>
        ) : freshResults.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
            <p>没有找到与“{trimmed}”相关的内容</p>
            <p className="text-xs text-muted-foreground/75">试试更短的关键词，或换一个人物 / 地点的称呼</p>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            {groups.map((group) => {
              const meta = TYPE_META[group.type]
              const Icon = meta.icon
              return (
                <div key={group.type}>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
                    <Icon className="size-3.5" />
                    {meta.label}
                    <span className="font-normal text-muted-foreground/70">
                      {group.items.length}
                    </span>
                  </div>
                  {group.items.map(({ item, index }) => {
                    const active = index === activeIndex
                    return (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => openItem(item)}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-md px-3 py-2 text-left transition-colors',
                          active ? 'bg-accent' : 'hover:bg-accent/50',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{item.title}</div>
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            {item.subtitle}
                          </div>
                          {item.snippet ? (
                            <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-foreground/70">
                              {item.snippet}
                            </div>
                          ) : null}
                        </div>
                        {active ? (
                          <CornerDownLeft className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[10px] text-muted-foreground">
        <span>↑ ↓ 选择 · Enter 打开 · Esc 关闭</span>
        <span>共 {freshResults.length} 条结果</span>
      </div>
    </>
  )
}
