import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const out = new URL('../build/site/', import.meta.url)
/** The cats go along as they are, the same files a page would use. */
const cats = {
  name: 'cats',
  closeBundle() { for (const f of ['kitty.js', 'kitty-classic.js']) copyFileSync(new URL(`../dist/${f}`, import.meta.url), new URL(f, out)) },
}
export default defineConfig({ plugins: [vue(), cats], build: { outDir: fileURLToPath(out), emptyOutDir: true } })
