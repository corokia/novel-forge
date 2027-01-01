// 生产构建：主进程 + preload（esbuild）→ 渲染进程（vite build）→ 复制迁移文件
import * as esbuild from 'esbuild'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const distMain = path.join(projectRoot, 'dist/main')
const distPreload = path.join(projectRoot, 'dist/preload')

async function main() {
  fs.rmSync(path.join(projectRoot, 'dist'), { recursive: true, force: true })
  fs.mkdirSync(distMain, { recursive: true })
  fs.mkdirSync(distPreload, { recursive: true })

  await esbuild.build({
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

  await esbuild.build({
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

  fs.cpSync(path.join(projectRoot, 'drizzle/migrations'), path.join(distMain, 'migrations'), {
    recursive: true,
  })

  const result = spawnSync(
    process.execPath,
    [path.join(projectRoot, 'node_modules/vite/bin/vite.js'), 'build'],
    { stdio: 'inherit', cwd: projectRoot },
  )
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }

  console.log('[NovelForge] 构建完成: dist/')
}

main().catch((err) => {
  console.error('[NovelForge] 构建失败:', err)
  process.exit(1)
})
