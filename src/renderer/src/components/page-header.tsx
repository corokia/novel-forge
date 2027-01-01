import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface PageHeaderProps {
  icon?: LucideIcon
  title: string
  description?: string
  actions?: ReactNode
}

/** 各创作栏目的统一页头：标题、说明与右侧主操作。 */
export function PageHeader({ icon: Icon, title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4 border-b border-border bg-background/80 px-8 py-5">
      <div className="flex min-w-0 items-start gap-3">
        {Icon ? (
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-accent">
            <Icon className="size-4.5 text-primary" />
          </div>
        ) : null}
        <div className="min-w-0">
          <h1 className="text-lg font-semibold leading-tight tracking-tight">{title}</h1>
          {description ? (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}
