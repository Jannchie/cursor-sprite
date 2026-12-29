// The cats themselves are made by the root `pnpm pack`. They are only ever copied in here.
import { copyFileSync } from 'node:fs'

for (const name of ['cursor-sprite.js', 'cursor-sprite-classic.js']) copyFileSync(new URL(`../../dist/${name}`, import.meta.url), new URL(`../ui/${name}`, import.meta.url))
