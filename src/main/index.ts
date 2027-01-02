import path from 'node:path'
import { app, dialog } from 'electron'
import type { BrowserWindow } from 'electron'
import { initDatabase, closeDatabase, type DatabaseContext } from './db/index.ts'
import { createMainWindow } from './window.ts'
import { registerIpc } from './ipc/handlers.ts'

// 确保用户数据目录与打包方式无关，固定在 %APPDATA%/NovelForge
// NF_DATA_DIR 仅供开发与自动化验证时隔离测试数据
const userDataDir = process.env.NF_DATA_DIR || path.join(app.getPath('appData'), 'NovelForge')
app.setPath('userData', userDataDir)

// Match electron-builder appId so Windows taskbar groups windows under the custom icon
if (process.platform === 'win32') {
  app.setAppUserModelId('io.github.corokia.novelforge')
}

// 远程调试（开发期验证用）：设置 NF_REMOTE_DEBUG=9222 可启用 CDP
if (process.env.NF_REMOTE_DEBUG) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.NF_REMOTE_DEBUG)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  let db: DatabaseContext | null = null
  let mainWindow: BrowserWindow | null = null
  const isDev = !!process.env.VITE_DEV_SERVER_URL

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    try {
      const dataDir = app.getPath('userData')
      db = initDatabase(path.join(dataDir, 'novelforge.db'))
      console.log(`[NovelForge] 数据库已就绪: ${db.dbPath}`)

      registerIpc({ db: db.drizzle, context: db, dataDir })
      mainWindow = createMainWindow({ isDev, devUrl: process.env.VITE_DEV_SERVER_URL })
    } catch (err) {
      console.error('[NovelForge] 启动失败:', err)
      dialog.showErrorBox(
        'NovelForge 启动失败',
        `数据库初始化失败，应用即将退出。\n\n${err instanceof Error ? err.message : String(err)}`,
      )
      app.quit()
    }
  })

  // Windows 桌面应用惯例：关闭全部窗口即退出
  app.on('window-all-closed', () => {
    app.quit()
  })

  // 退出前关闭数据库，确保 WAL 已合并落盘
  app.on('before-quit', () => {
    closeDatabase(db)
    db = null
  })
}
