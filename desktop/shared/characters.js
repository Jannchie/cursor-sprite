// What can be set about the cat. Used by the main process, the overlay and the settings window.
import { LANGS } from './words.js'


/** The file each breed is in. */
export const FILES = {
  shorthair: 'cursor-sprite.js', 'hachiware-kimera': 'cursor-sprite.js', penguin: 'cursor-sprite.js', slime: 'cursor-sprite.js',
  white: 'cursor-sprite-classic.js', black: 'cursor-sprite-classic.js', tuxedo: 'cursor-sprite-classic.js',
}

/** Model files that come with the app, from models/ of the repository. To the rest of it they are like those people import. */
export const SHIPPED = ['anoko', 'ginger', 'faputa', 'maa', 'bunbot', 'siren']
export const WITH_FRIENDS = ['siren'] // of these, those that bring followers

/** Colours Kimera is offered in, besides any other; '' is the one it was drawn in, which is ORIGINAL. */
export const COLORS = ['', '#f0563a', '#7fb82e', '#fdbb1e', '#2ea3e6']
export const ORIGINAL = '#74a2be'
/** Kimera in a colour. */
export const kimera = (color) => (!color || color === ORIGINAL ? 'hachiware-kimera' : `hachiware-kimera${color.toLowerCase()}`)

const TAKEN = [...Object.keys(FILES), 'kimera']
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)$/ // no names for a file on Windows
/** Names a cat from a model file may have, as cursor-sprite.js has it. */
export const isModelName = (name) => typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(name) && !TAKEN.includes(name) && !DEVICE.test(name)

export const LARGEST = 8 * 1024 * 1024 // bytes in a model file

/**
 * Each cat is written as its look: a breed, `hachiware-kimera#rrggbb` for a Kimera in another colour, or
 * `own:<name>` for one from a model file. Gives that name, or '' for the other looks.
 */
export const ownName = (look) => (typeof look === 'string' && look.startsWith('own:') && isModelName(look.slice(4)) ? look.slice(4) : '')
export const breedOf = (look) => ownName(look) || look.split('#')[0]
/** Its `#rrggbb`, or '' for the one it was drawn in. */
export const colorOf = (look) => look.match(/#.*/)?.[0] ?? ''
/** What the engine calls it. */
export const coatOf = (look) => ownName(look) || look
const isLook = (look) => typeof look === 'string' && (Object.hasOwn(FILES, look) || /^hachiware-kimera#[0-9a-f]{6}$/.test(look) || !!ownName(look))

/** The files these cats need. Once loaded, any of them can start the breeds of all. */
export const filesOf = (looks) => [...new Set(looks.map((look) => FILES[breedOf(look)] ?? 'cursor-sprite.js'))]

/** `language` is one of LANGS in words.js, or '' for that of the system; `friends` has those come along that a character brings; `sleepAfter` is in seconds, `dizzyAfter` in circles round the cat; 0 for never; `shy` has it look away from password fields. */
export const DEFAULTS = { cats: ['shorthair'], size: 200, sleepAfter: 20, dizzyAfter: 2, footprints: false, shy: false, friends: false, language: '' }
export const LIMITS = { size: [80, 320], sleepAfter: [0, 3600], dizzyAfter: [0, 20] }
export const MOST = 12 // cats at once

/** What another cat of a breed looks like: a Kimera comes in a colour not there yet. */
export const another = (look, cats) => (look === 'hachiware-kimera' ? COLORS.map(kimera).find((k) => !cats.includes(k)) ?? look : look)
/** A key for each cat, which it keeps when its colour changes. */
export function keysOf(cats) {
  const seen = {}
  return cats.map((look) => { const breed = breedOf(look); return `${breed} ${(seen[breed] = (seen[breed] ?? 0) + 1)}` })
}
/** Those that pass; there is always one cat. */
export function keep(cats, test) {
  const left = cats.filter(test)
  return left.length ? left : DEFAULTS.cats
}

/** Up to 0.1.6 Hachiware Kimera was plain `kimera`. */
export const renamed = (look) => (typeof look === 'string' ? look.replace(/^kimera(?=#|$)/, 'hachiware-kimera') : look)

/** Settings made only of known values: whatever is missing, broken or out of range comes from `base`. */
export function normalize(raw, base = DEFAULTS) {
  const out = { ...base }
  const cats = Array.isArray(raw?.cats) ? raw.cats.map(renamed).filter(isLook).slice(0, MOST) : []
  if (cats.length) out.cats = cats // there is always one
  for (const key of ['footprints', 'shy', 'friends']) if (typeof raw?.[key] === 'boolean') out[key] = raw[key]
  if (raw?.language === '' || Object.hasOwn(LANGS, raw?.language)) out.language = raw.language
  for (const [key, [least, most]] of Object.entries(LIMITS)) {
    const v = raw?.[key]
    if (Number.isInteger(v) && v >= least && v <= most) out[key] = v
  }
  return out
}
