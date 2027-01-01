import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const rendererDir = path.join(rootDir, 'src/renderer')

export default defineConfig({
  // Electron 生产模式通过 file:// 加载页面，资源必须使用相对路径
  base: './',
  root: rendererDir,
  resolve: {
    alias: {
      '@': path.join(rendererDir, 'src'),
      '@shared': path.join(rootDir, 'src/shared'),
    },
  },
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: path.join(rootDir, 'dist/renderer'),
    emptyOutDir: true,
    target: 'chrome156',
    sourcemap: true,
  },
})
