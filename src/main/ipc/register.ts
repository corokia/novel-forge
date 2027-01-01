import { ipcMain } from 'electron'
import { ZodError, type ZodType } from 'zod'
import { IpcError } from './errors.ts'
import type { ApiResult } from '../../shared/ipc.ts'

export type IpcHandler<TPayload, TResult> = (payload: TPayload) => TResult

function toErrorPayload(err: unknown): { code: string; message: string } {
  if (err instanceof ZodError) {
    const first = err.issues[0]
    return { code: 'VALIDATION_FAILED', message: first?.message ?? '输入校验失败' }
  }
  if (err instanceof IpcError) {
    return { code: err.code, message: err.message }
  }
  const message = err instanceof Error ? err.message : String(err)
  console.error('[NovelForge] IPC 处理失败:', err)
  return { code: 'INTERNAL', message: message || '内部错误' }
}

/**
 * 注册一个 IPC handler：统一完成 zod 输入校验与错误封装。
 * 业务函数允许返回 Promise（drizzle 查询均为异步），统一在此 await 后再返回可克隆数据。
 */
export function ipcHandle<TPayload, TResult>(
  channel: string,
  schema: ZodType<TPayload> | null,
  fn: IpcHandler<TPayload, TResult>,
): void {
  ipcMain.handle(channel, async (_event, rawPayload: unknown): Promise<ApiResult<TResult>> => {
    try {
      const payload = schema ? schema.parse(rawPayload ?? {}) : (rawPayload as TPayload)
      return { ok: true, data: await fn(payload) }
    } catch (err) {
      return { ok: false, error: toErrorPayload(err) }
    }
  })
}
