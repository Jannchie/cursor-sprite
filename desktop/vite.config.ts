import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'

// 只有设置窗口要构建；浮层（ui/）是原样加载的
export default defineConfig({
  root: 'settings',
  base: './',
  plugins: [vue(), UnoCSS({ configFile: fileURLToPath(new URL('./uno.config.ts', import.meta.url)) })],
  build: { outDir: '../settings-dist', emptyOutDir: true, target: 'esnext', modulePreload: false },
})
