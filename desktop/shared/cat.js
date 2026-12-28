// What can be set about the cat. Used by the main process, the overlay and the settings window.

/** The file each breed is in. */
export const FILES = {
  shorthair: 'kitty.js', kimera: 'kitty.js',
  white: 'kitty-classic.js', black: 'kitty-classic.js', tuxedo: 'kitty-classic.js',
}

/** The breeds of each look. */
export const LOOKS = {
  shorthair: ['shorthair'],
  kimera: ['kimera'],
  white: ['white'],
  black: ['black'],
  tuxedo: ['tuxedo'],
  mixed: ['shorthair', 'kimera', 'black', 'white', 'tuxedo'],
}

/** Colours Kimera is offered in, besides any other; '' is the one it was drawn in. */
export const COLORS = ['', '#f0563a', '#7fb82e', '#fdbb1e', '#2ea3e6']

const TAKEN = [...Object.keys(FILES), 'mochi']
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)$/ // no names for a file on Windows
/** Names a cat from a model file may have, as kitty.js has it. */
export const isModelName = (name) => typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(name) && !TAKEN.includes(name) && !DEVICE.test(name)

/** A cat from a model file is worn as the look `own:<name>`. Gives the name, or '' for the other looks. */
export const ownName = (look) => (typeof look === 'string' && look.startsWith('own:') && isModelName(look.slice(4)) ? look.slice(4) : '')
export const breedsOf = (look) => LOOKS[look] ?? [ownName(look)]

/** The files a look needs. Once loaded, any of them can start the breeds of all. */
export const filesOf = (look) => [...new Set(breedsOf(look).map((breed) => FILES[breed] ?? 'kitty.js'))]

/** `sleepAfter` is in seconds, `dizzyAfter` in circles round the cat; 0 for never. */
export const DEFAULTS = { look: 'shorthair', color: '', size: 200, sleepAfter: 20, dizzyAfter: 2, count: 1 }
export const LIMITS = { size: [80, 320], sleepAfter: [0, 3600], dizzyAfter: [0, 20], count: [1, 12] }

/**
 * What each cat of the largest crowd wears. The breeds take turns, so that there are as many of one
 * as of another. The first Kimera has the colour asked for, and the next ones each another.
 */
export function coatsOf({ look, color }) {
  const breeds = breedsOf(look), colors = [color, ...COLORS.filter((c) => c !== color)]
  let kimeras = 0
  return Array.from({ length: LIMITS.count[1] }, (_, i) => {
    const breed = breeds[i % breeds.length]
    return breed === 'kimera' ? breed + colors[kimeras++ % colors.length] : breed
  })
}

/** Settings made only of known values: whatever is missing, broken or out of range comes from `base`. */
export function normalize(raw, base = DEFAULTS) {
  const out = { ...base }
  const look = raw?.look === 'mochi' ? 'kimera' : raw?.look // its name up to 0.1.1
  if (typeof look === 'string' && (Object.hasOwn(LOOKS, look) || ownName(look))) out.look = look
  if (typeof raw?.color === 'string' && /^(#[0-9a-f]{6})?$/i.test(raw.color)) out.color = raw.color.toLowerCase()
  for (const [key, [least, most]] of Object.entries(LIMITS)) {
    const v = raw?.[key]
    if (Number.isInteger(v) && v >= least && v <= most) out[key] = v
  }
  return out
}
