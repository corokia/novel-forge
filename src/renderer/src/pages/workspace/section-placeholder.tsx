import type { LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge.tsx'

interface SectionPlaceholderProps {
  icon: LucideIcon
  title: string
  phase: string
  description: string
  bullets: string[]
}

/**
 * 模块开发前占位：如实展示计划能力与实现阶段，
 * 不提供任何假装可用的交互。
 */
export function SectionPlaceholder({ icon: Icon, title, phase, description, bullets }: SectionPlaceholderProps) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-accent">
          <Icon className="size-5 text-primary" />
        </div>
        <Badge variant="outline" className="mb-3">
          {phase}实现
        </Badge>
        <h2 className="mb-2 text-lg font-semibold">{title}</h2>
        <p className="mb-5 text-sm leading-relaxed text-muted-foreground">{description}</p>
        <ul className="mx-auto max-w-70 space-y-1.5 text-left">
          {bullets.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm text-foreground/80">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/50" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
