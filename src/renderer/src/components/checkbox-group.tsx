import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input.tsx'
import { cn } from '@/lib/utils.ts'

export interface CheckboxOption {
  id: number
  label: string
  hint?: string
}

interface CheckboxGroupProps {
  options: CheckboxOption[]
  value: number[]
  onChange: (next: number[]) => void
  emptyText?: string
  className?: string
  searchable?: boolean
}

/** 多选关联列表：用于人物↔设定、事件↔人物/设定/章节等关联关系的表单编辑。 */
export function CheckboxGroup({
  options,
  value,
  onChange,
  emptyText = '暂无可选项',
  className,
  searchable,
}: CheckboxGroupProps) {
  const [keyword, setKeyword] = useState('')
  const selected = useMemo(() => new Set(value), [value])
  const showSearch = searchable ?? options.length > 7
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!showSearch || !q) return options
    return options.filter((option) =>
      `${option.label} ${option.hint ?? ''}`.toLowerCase().includes(q),
    )
  }, [options, keyword, showSearch])

  function toggle(id: number) {
    if (selected.has(id)) onChange(value.filter((item) => item !== id))
    else onChange([...value, id])
  }

  if (!options.length) {
    return (
      <div className={cn('rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground', className)}>
        {emptyText}
      </div>
    )
  }

  return (
    <div className={cn('rounded-md border border-border bg-input/60', className)}>
      {showSearch ? (
        <div className="relative border-b border-border">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="筛选选项…"
            className="h-8 border-0 bg-transparent pl-8 shadow-none focus-visible:ring-0"
          />
        </div>
      ) : null}
      <div className="max-h-36 space-y-0.5 overflow-y-auto p-1.5">
        {filtered.length === 0 ? (
          <div className="px-2 py-3 text-center text-xs text-muted-foreground">没有匹配的选项</div>
        ) : (
          filtered.map((option) => {
            const checked = selected.has(option.id)
            return (
              <label
                key={option.id}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors',
                  checked ? 'bg-accent/80 text-accent-foreground' : 'hover:bg-accent/50',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(option.id)}
                  className="size-3.5 accent-primary"
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint ? (
                  <span className="max-w-32 shrink-0 truncate text-xs text-muted-foreground">
                    {option.hint}
                  </span>
                ) : null}
              </label>
            )
          })
        )}
      </div>
      {value.length > 0 ? (
        <div className="border-t border-border px-2.5 py-1.5 text-xs text-muted-foreground">
          已选择 {value.length} 项
        </div>
      ) : null}
    </div>
  )
}
