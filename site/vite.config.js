import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { schemeScript } from '@roku-ui/vue'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const out = new URL('../build/site/', import.meta.url)
/** The cats go along as they are, the same files a page would use. */
const cats = {
  name: 'cats',
  apply: (_, { isSsrBuild }) => !isSsrBuild,
  closeBundle() {
    for (const f of ['cursor-sprite.js', 'cursor-sprite-classic.js']) copyFileSync(new URL(`../dist/${f}`, import.meta.url), new URL(f, out))
    copyFileSync(new URL('../docs/character-prompt.txt', import.meta.url), new URL('character-prompt.txt', out))
    mkdirSync(new URL('models/', out), { recursive: true })
    // every model with a picture in docs/examples
    for (const f of readdirSync(new URL('../docs/examples/', import.meta.url))) {
      const model = f.replace('.webp', '.json')
      copyFileSync(new URL(`../models/${model}`, import.meta.url), new URL(`models/${model}`, out))
    }
  },
}
/** What useScheme() goes by, before the first paint. */
const scheme = { name: 'scheme', transformIndexHtml: () => [{ tag: 'script', children: schemeScript(), injectTo: 'head-prepend' }] }
export default defineConfig({ plugins: [vue(), cats, scheme], server: { fs: { allow: ['..'] } }, build: { outDir: fileURLToPath(out), emptyOutDir: true } })
