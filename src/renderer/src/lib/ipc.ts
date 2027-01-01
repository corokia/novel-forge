import type { ApiResult } from '@shared/ipc.ts'

/**
 * 解开 IPC 响应封装：失败时抛出携带主进程错误信息的异常，
 * 由调用方（页面 / store）负责 toast 反馈。
 */
export async function unwrap<T>(promise: Promise<ApiResult<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) {
    throw new Error(result.error.message)
  }
  return result.data
}
