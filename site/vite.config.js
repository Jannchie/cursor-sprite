import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const out = new URL('../build/site/', import.meta.url)
/** The cats go along as they are, the same files a page would use. */
const cats = {
  name: 'cats',
  closeBundle() {
    for (const f of ['cursor-sprite.js', 'cursor-sprite-classic.js']) copyFileSync(new URL(`../dist/${f}`, import.meta.url), new URL(f, out))
    copyFileSync(new URL('../docs/character-prompt.txt', import.meta.url), new URL('character-prompt.txt', out))
  },
}
export default defineConfig({ plugins: [vue(), cats], server: { fs: { allow: ['..'] } }, build: { outDir: fileURLToPath(out), emptyOutDir: true } })
