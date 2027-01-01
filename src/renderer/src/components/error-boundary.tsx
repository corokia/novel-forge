import * as React from 'react'

interface Props {
  children: React.ReactNode
}

interface State {
  hasError: boolean
  message: string
}

/** 顶层错误边界：渲染异常时不白屏，给出可恢复的错误提示。 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(err: unknown): State {
    return {
      hasError: true,
      message: err instanceof Error ? err.message : String(err),
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center bg-background p-8">
          <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
            <h2 className="mb-2 text-base font-semibold">页面出现异常</h2>
            <p className="mb-4 text-sm break-all text-muted-foreground">{this.state.message}</p>
            <button
              className="h-8 rounded-md bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/90"
              onClick={() => window.location.reload()}
            >
              重新加载
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
