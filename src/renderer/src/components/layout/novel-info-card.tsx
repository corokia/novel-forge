import { formatDateTime } from '@/lib/utils.ts'
import { NovelStatusLabels, type NovelDto } from '@shared/ipc.ts'
import { Badge } from '@/components/ui/badge.tsx'

/** 右侧辅助面板内容：当前小说的基本信息（真实数据库字段）。 */
export function NovelInfoCard({ novel }: { novel: NovelDto }) {
  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="text-xs font-medium tracking-wide text-muted-foreground">小说信息</div>
        <h3 className="mt-1 text-sm font-semibold leading-snug">{novel.title}</h3>
      </div>

      <dl className="space-y-2.5 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="shrink-0 text-xs text-muted-foreground">状态</dt>
          <dd>
            <Badge variant="default">{NovelStatusLabels[novel.status]}</Badge>
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="shrink-0 text-xs text-muted-foreground">题材</dt>
          <dd className="truncate text-right">{novel.genre || '—'}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="shrink-0 text-xs text-muted-foreground">创建时间</dt>
          <dd className="text-right text-xs">{formatDateTime(novel.createdAt)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="shrink-0 text-xs text-muted-foreground">最近更新</dt>
          <dd className="text-right text-xs">{formatDateTime(novel.updatedAt)}</dd>
        </div>
      </dl>

      {novel.description ? (
        <div className="border-t border-border pt-3">
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">简介</div>
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
            {novel.description}
          </p>
        </div>
      ) : null}
    </div>
  )
}
