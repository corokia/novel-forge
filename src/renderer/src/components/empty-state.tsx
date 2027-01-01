import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  className?: string
  children?: React.ReactNode
}

/** 通用空状态 / 占位块：图标 + 标题 + 说明 + 可选操作。 */
export function EmptyState({ icon: Icon, title, description, className, children }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 text-center', className)}>
      <div className="flex size-12 items-center justify-center rounded-full bg-accent">
        <Icon className="size-5 text-primary" />
      </div>
      <div className="text-base font-semibold">{title}</div>
      {description ? (
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      {children}
    </div>
  )
}
