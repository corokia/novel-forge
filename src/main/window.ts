import path from 'node:path'
import { app, BrowserWindow, Menu, shell } from 'electron'

export interface MainWindowOptions {
  isDev: boolean
  devUrl?: string
}

function resolveIconPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(app.getAppPath(), 'build', 'icon.png')
}

/** 创建主窗口。安全基线：contextIsolation 开启、nodeIntegration/sandbox 关闭。 */
export function createMainWindow({ isDev, devUrl }: MainWindowOptions): BrowserWindow {
  Menu.setApplicationMenu(null)
  const iconPath = resolveIconPath()

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    title: 'NovelForge',
    icon: iconPath,
    backgroundColor: '#F7F6F2',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  })

  // macOS ignores BrowserWindow icon; unpackaged runs need an explicit Dock icon.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock?.setIcon(iconPath)
  }

  win.once('ready-to-show', () => win.show())

  // 禁止窗口打开新页面与任意导航；外部链接交给系统浏览器。
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = devUrl && url.startsWith(devUrl)
    if (!allowed) event.preventDefault()
  })

  if (isDev) {
    // 开发模式下 F12 切换 DevTools
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        win.webContents.toggleDevTools()
        event.preventDefault()
      }
    })
  }

  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(path.join(import.meta.dirname, '../renderer/index.html'))
  }

  return win
}
