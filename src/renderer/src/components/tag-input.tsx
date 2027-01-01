import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface TagInputProps {
  value: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  id?: string
}

/** 标签输入：回车或逗号添加，退格删除最后一个；自动去重并去掉开头的 #。 */
export function TagInput({ value, onChange, placeholder = '输入标签后按回车添加', id }: TagInputProps) {
  const [draft, setDraft] = useState('')

  function commit(raw: string) {
    const parts = raw
      .split(/[,，]/)
      .map((part) => part.trim().replace(/^#+/, '').trim())
      .filter(Boolean)
    if (!parts.length) return
    const next = [...value]
    for (const part of parts) {
      if (!next.includes(part)) next.push(part)
    }
    onChange(next)
    setDraft('')
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
      e.preventDefault()
      commit(draft)
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div
      className={cn(
        'flex min-h-8 w-full flex-wrap items-center gap-1.5 rounded-md border border-border bg-input px-2 py-1',
        'focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/35',
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
        >
          {tag}
          <button
            type="button"
            className="rounded-sm text-muted-foreground transition-colors hover:text-destructive"
            onClick={() => onChange(value.filter((item) => item !== tag))}
            aria-label={`移除标签 ${tag}`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => {
          const next = e.target.value
          if (/[,，]/.test(next)) commit(next)
          else setDraft(next)
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(draft)}
        placeholder={value.length ? '' : placeholder}
        maxLength={30}
        className="min-w-20 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
      />
    </div>
  )
}
