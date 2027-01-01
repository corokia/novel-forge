/** 主进程业务错误：携带稳定的错误码，用于 IPC 响应封装。 */
export class IpcError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'IpcError'
    this.code = code
  }
}

export const IpcErrorCode = {
  ValidationFailed: 'VALIDATION_FAILED',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  DbError: 'DB_ERROR',
  Internal: 'INTERNAL',
} as const
