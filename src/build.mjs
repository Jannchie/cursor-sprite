import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { drawFrame, CLIPS, W, H, ANCHOR } from './draw.mjs'

const SCALE = 2
const names = Object.keys(CLIPS)
const cols = Math.max(...names.map((n) => CLIPS[n].frames))
const sheet = createCanvas(cols * W * SCALE, names.length * H * SCALE)
const ctx = sheet.getContext('2d')
const atlas = { image: 'sticker-cat.png', size: 110, scale: SCALE, frameWidth: W, frameHeight: H, columns: cols, rows: names.length, anchor: ANCHOR, clips: {} }

names.forEach((name, row) => {
  atlas.clips[name] = { start: row * cols, ...CLIPS[name] }
  for (let i = 0; i < CLIPS[name].frames; i++) {
    const cell = createCanvas(W * SCALE, H * SCALE)
    const c = cell.getContext('2d')
    c.scale(SCALE, SCALE)
    drawFrame(c, SCALE, name, i)
    // Art touching the cell edge has been cut off.
    const d = c.getImageData(0, 0, cell.width, cell.height).data
    const alpha = (x, y) => d[(y * cell.width + x) * 4 + 3]
    let cut = false
    for (let x = 0; x < cell.width; x++) cut ||= alpha(x, 0) > 0 || alpha(x, cell.height - 1) > 0
    for (let y = 0; y < cell.height; y++) cut ||= alpha(0, y) > 0 || alpha(cell.width - 1, y) > 0
    if (cut) console.warn(`clipped: ${name}[${i}]`)
    ctx.drawImage(cell, i * W * SCALE, row * H * SCALE)
  }
})

mkdirSync('dist', { recursive: true })
writeFileSync('dist/sticker-cat.png', sheet.toBuffer('image/png'))
writeFileSync('dist/sticker-cat.json', JSON.stringify(atlas, null, 2) + '\n')
writeFileSync('dist/sticker-cat.js', readFileSync('src/runtime.js', 'utf8').replace('__ATLAS__', () => JSON.stringify(atlas)))
console.log(`sheet ${sheet.width}x${sheet.height}`)

// Optional: node src/build.mjs preview.png -> first 8 columns on a coloured ground
if (process.argv[2]) {
  const p = createCanvas(8 * W * 1.25, names.length * H * 1.25)
  const g = p.getContext('2d')
  g.fillStyle = '#7fa6c9'
  g.fillRect(0, 0, p.width, p.height)
  g.drawImage(sheet, 0, 0, 8 * W * SCALE, sheet.height, 0, 0, p.width, p.height)
  writeFileSync(process.argv[2], p.toBuffer('image/png'))
}
