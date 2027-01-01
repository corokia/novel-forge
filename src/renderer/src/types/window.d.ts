import type { NovelforgeApi } from '@shared/ipc.ts'

declare global {
  interface Window {
    /** preload 通过 contextBridge 暴露的安全 IPC 桥 */
    api: NovelforgeApi
  }
}

export {}
