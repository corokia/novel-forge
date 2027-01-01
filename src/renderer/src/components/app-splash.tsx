import { BookMarked } from 'lucide-react'

/** 应用启动时的品牌过渡页。 */
export function AppSplash() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-background">
      <div className="flex size-12 items-center justify-center rounded-lg bg-accent">
        <BookMarked className="size-6 text-primary" />
      </div>
      <div className="text-lg font-semibold tracking-wide">NovelForge</div>
      <div className="text-sm text-muted-foreground">正在准备创作环境…</div>
    </div>
  )
}
