// node src/3d/pack.mjs [build dir] : build/mochi -> dist/kitty.js, one file with no dependencies
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const dir = process.argv[2] || 'build/mochi'
const name = process.argv[3] || 'mochi'
const read = (f) => readFileSync(f, 'utf8')
const skin = existsSync(`${dir}/texture.png`) ? `'data:image/png;base64,${readFileSync(`${dir}/texture.png`).toString('base64')}'` : 'null'
const js = `/* Cat: "Mochi", an original model made for this project from its own primitives.
   Runtime: flat sticker look, live gait and interactions.
   const cat = StickerCat.start({ size: 200 }); cat.stop() */
;(() => {
  const DATA = ${read(`${dir}/${name}.json`)}
  const SKIN = ${skin}

${read('src/3d/model.js')}
${read('src/3d/gait.js')}
${read('src/3d/blend.js')}
${read('src/3d/effects.js')}
${read('src/3d/cat.js')}})()
`
writeFileSync('dist/kitty.js', js)
console.log(`dist/kitty.js ${Math.round(js.length / 1024)} KB, ${Math.round(gzipSync(js).length / 1024)} KB gzipped`)
