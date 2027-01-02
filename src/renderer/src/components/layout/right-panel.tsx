import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { useUiStore } from '@/stores/ui.ts'
import { SelectionPanel } from './selection-panel.tsx'

/**
 * 右侧辅助面板：展示当前选中内容的关联信息。
 * 可折叠为细轨，为编辑区让出空间（写作页面将默认隐藏）。
 */
export function RightPanel() {
  const open = useUiStore((s) => s.rightPanelOpen)
  const setRightPanelOpen = useUiStore((s) => s.setRightPanelOpen)

  if (!open) {
    return (
      <div className="flex w-10 shrink-0 flex-col items-center border-l border-border bg-sidebar/60 py-3">
        <button
          onClick={() => setRightPanelOpen(true)}
          title="展开辅助面板"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <PanelRightOpen className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-l border-border bg-sidebar/60">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="text-xs font-medium tracking-wide text-muted-foreground">详情</span>
        <button
          onClick={() => setRightPanelOpen(false)}
          title="收起辅助面板"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <PanelRightClose className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        <SelectionPanel />
      </div>
    </aside>
  )
}
