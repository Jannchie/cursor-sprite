import { readFileSync } from 'node:fs'
import { COLORS, MOST, normalize } from '../shared/characters.js'
import { writeWhole } from './write-whole.js'

const MIXED = ['shorthair', 'kimera', 'black', 'white', 'tuxedo']

/** Up to 0.1.3 there was one `look` for `count` cats, and a `color` for the first Kimera. Gives the same cats one by one. */
function upgrade(raw) {
  if (typeof raw?.look !== 'string' || raw.cats) return raw
  const color = /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color.toLowerCase() : ''
  const looks = raw.look === 'mixed' ? MIXED : [raw.look === 'mochi' ? 'kimera' : raw.look] // its name up to 0.1.1
  const colors = [color, ...COLORS.filter((c) => c !== color)]
  let kimeras = 0
  const cats = Array.from({ length: Number.isInteger(raw.count) && raw.count > 0 ? Math.min(raw.count, MOST) : 1 }, (_, i) => {
    const look = looks[i % looks.length]
    return look === 'kimera' ? look + colors[kimeras++ % colors.length] : look
  })
  return { ...raw, cats }
}

export function readSettings(file) {
  try {
    return normalize(upgrade(JSON.parse(readFileSync(file, 'utf8'))))
  } catch { // none yet, or broken
    return normalize()
  }
}

export const writeSettings = (file, settings) => writeWhole(file, JSON.stringify(settings, null, 2))
