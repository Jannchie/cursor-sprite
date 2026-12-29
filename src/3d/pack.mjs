// node src/3d/pack.mjs [build dir] [name] [out] : build/hachiware-kimera -> dist/cursor-sprite.js, one file with no dependencies
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const dir = process.argv[2] || 'build/hachiware-kimera'
const name = process.argv[3] || 'hachiware-kimera'
const out = process.argv[4] || 'dist/cursor-sprite.js'
const STANDARD = 'shorthair', OTHERS = ['penguin', 'slime'] // built from models/, by the same means as anyone's own cat
const LENDERS = ['hachiware-kimera', ...OTHERS]
const list = (names) => `[${names.map((n) => `'${n}'`).join(', ')}]`
const about = name === 'kitty'
  ? 'Cat: "Cute Little Kitty" by Diskette96, CC BY 4.0, changed. See CREDITS.md.'
  : 'Cat: "Hachiware Kimera", built from its own primitives for this project.'
const read = (f) => readFileSync(f, 'utf8')
const skin = existsSync(`${dir}/texture.png`) ? `'data:image/png;base64,${readFileSync(`${dir}/texture.png`).toString('base64')}'` : 'null'
const js = `/* ${about}
   Runtime: flat sticker look, live gait and interactions.
   const cat = CursorSprite.start({ size: 200 }); cat.stop() */
;(() => {
  const CLAN = window.CursorSprite?.clan || {} // every coat there is on the page, and the engine that draws it
${read('src/3d/common.js')}
  /** The engine around one model. Each model has an engine of its own; they find each other through the clan. */
  const breed = (DATA, SKIN) => {
${['model', 'gait', 'soft', 'apart', 'blend', 'effects', 'flock', 'sprite'].map((f) => read(`src/3d/${f}.js`)).join('\n')}  }

${read('src/3d/sculpt.js')}
  const LENDERS = ${list(LENDERS)} // whose bones and moves a file may borrow
  const BUILT_IN = ${list([STANDARD, 'kimera', ...LENDERS, 'black', 'white', 'tuxedo'])}
${read('src/3d/breed.js')}
  const DATA = ${read(`${dir}/${name}.json`)}
  const { kind, ...engine } = breed(DATA, ${skin})
  const bases = { ...window.CursorSprite?.bases, '${name}': DATA }
${name === LENDERS[0] ? `  adopt(${read(`models/${STANDARD}.json`).trim()})\n${OTHERS.map((n) => `  adopt(bases.${n} = ${read(`models/${n}.json`).trim()})\n`).join('')}` : ''}  /** The standard cat, unless another coat is asked for. */
  const start = (options = {}) => engine.start({ ...options, coat: options.coat ?? (engine.clan.${STANDARD} && '${STANDARD}') })
  window.CursorSprite = { ...engine, start, bases, load, check: (file) => check(file), sculpt: sculpt.model }
})()
`
writeFileSync(out, js)
console.log(`${out} ${Math.round(js.length / 1024)} KB, ${Math.round(gzipSync(js).length / 1024)} KB gzipped`)
