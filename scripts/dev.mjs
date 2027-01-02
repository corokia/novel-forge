// 开发模式编排：
// 1. esbuild 监听构建主进程与 preload
// 2. 启动 Vite 渲染进程开发服务器
// 3. 复制迁移文件后拉起全局 Electron
// 4. 主进程 / preload 代码变更时自动重启 Electron
import { createServer } from 'vite'
import * as esbuild from 'esbuild'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const distMain = path.join(projectRoot, 'dist/main')
const distPreload = path.join(projectRoot, 'dist/preload')
const migrationsSrc = path.join(projectRoot, 'drizzle/migrations')

let viteServer = null
let electronProc = null
let mainCtx = null
let preloadCtx = null
let shuttingDown = false
let restarting = false
let restartingDebounce = null
let devUrl = ''
/** 编排就绪（vite 已监听 + electron 首次拉起）后才允许 watch 触发重启 */
let orchestrationReady = false

function copyMigrations() {
  fs.rmSync(path.join(distMain, 'migrations'), { recursive: true, force: true })
  fs.cpSync(migrationsSrc, path.join(distMain, 'migrations'), { recursive: true })
}

/** Locate a local Electron executable first, then fall back to NF_ELECTRON_PATH or global installs. */
function findElectronExe() {
  if (process.env.NF_ELECTRON_PATH && fs.existsSync(process.env.NF_ELECTRON_PATH)) {
    return process.env.NF_ELECTRON_PATH
  }
  const localDist = path.join(projectRoot, 'node_modules', 'electron', 'dist')
  const localExe =
    process.platform === 'darwin'
      ? path.join(localDist, 'Electron.app/Contents/MacOS/Electron')
      : path.join(localDist, process.platform === 'win32' ? 'electron.exe' : 'electron')
  if (fs.existsSync(localExe)) return localExe

  const npmGlobal = path.join(
    process.env.APPDATA || '',
    'npm/node_modules/electron/dist/electron.exe',
  )
  if (fs.existsSync(npmGlobal)) return npmGlobal
  return null
}

function startElectron() {
  // 替换仍在运行的旧实例，避免双开触发单实例锁
  if (electronProc && electronProc.exitCode === null) {
    electronProc.removeAllListeners('exit')
    electronProc.kill()
    electronProc = null
  }

  const exe = findElectronExe()
  const env = {
    ...process.env,
    VITE_DEV_SERVER_URL: devUrl,
    NODE_ENV: 'development',
  }
  if (exe) {
    electronProc = spawn(exe, ['.'], { cwd: projectRoot, env, stdio: 'inherit' })
  } else {
    electronProc = spawn('electron', ['.'], {
      cwd: projectRoot,
      env,
      stdio: 'inherit',
      shell: true,
    })
  }
  electronProc.on('exit', (code) => {
    if (!restarting && !shuttingDown) {
      shutdown(code ?? 0)
    }
  })
}

function scheduleElectronRestart() {
  if (!orchestrationReady || shuttingDown) return
  clearTimeout(restartingDebounce)
  restartingDebounce = setTimeout(() => {
    if (restarting || shuttingDown) return
    restarting = true
    if (electronProc && electronProc.exitCode === null) {
      electronProc.once('exit', () => {
        restarting = false
        if (!shuttingDown) startElectron()
      })
      electronProc.kill()
    } else {
      restarting = false
      startElectron()
    }
  }, 300)
}

async function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  clearTimeout(restartingDebounce)
  if (electronProc && electronProc.exitCode === null) electronProc.kill()
  try {
    await viteServer?.close()
  } catch {}
  try {
    await mainCtx?.dispose()
    await preloadCtx?.dispose()
  } catch {}
  process.exit(code)
}

process.on('SIGINT', () => void shutdown(0))
process.on('SIGTERM', () => void shutdown(0))

async function main() {
  fs.mkdirSync(distMain, { recursive: true })
  fs.mkdirSync(distPreload, { recursive: true })

  mainCtx = await esbuild.context({
    entryPoints: [path.join(projectRoot, 'src/main/index.ts')],
    outfile: path.join(distMain, 'index.js'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    external: ['electron', 'better-sqlite3'],
    sourcemap: true,
    logLevel: 'warning',
  })
  preloadCtx = await esbuild.context({
    entryPoints: [path.join(projectRoot, 'src/preload/index.ts')],
    outfile: path.join(distPreload, 'index.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node24',
    external: ['electron'],
    sourcemap: true,
    logLevel: 'warning',
  })

  await mainCtx.rebuild()
  await preloadCtx.rebuild()
  copyMigrations()

  mainCtx.watch(() => scheduleElectronRestart())
  preloadCtx.watch(() => scheduleElectronRestart())

  viteServer = await createServer({
    configFile: path.join(projectRoot, 'vite.config.ts'),
    server: { strictPort: true },
  })
  await viteServer.listen()
  devUrl = `http://localhost:${viteServer.config.server.port}`

  console.log(`[NovelForge] 渲染进程开发服务器: ${devUrl}`)
  startElectron()
  orchestrationReady = true
}

main().catch(async (err) => {
  console.error('[NovelForge] 开发环境启动失败:', err)
  await shutdown(1)
})
