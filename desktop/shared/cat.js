// What can be set about the cat. Used by the main process, the overlay and the settings window.

/** The file each coat is in. */
export const FILES = { mochi: 'kitty.js', white: 'kitty-classic.js', black: 'kitty-classic.js', tuxedo: 'kitty-classic.js' }

/** The coats of each look; a crowd is dealt them in turn. */
export const LOOKS = {
  mochi: ['mochi'],
  white: ['white'],
  black: ['black'],
  tuxedo: ['tuxedo'],
  mixed: ['mochi', 'black', 'white', 'tuxedo'],
}

/** The files a look needs. Once loaded, any of them can start the coats of all. */
export const filesOf = (look) => [...new Set(LOOKS[look].map((coat) => FILES[coat]))]

/** `sleepAfter` is in seconds, 0 for never. */
export const DEFAULTS = { look: 'mochi', size: 200, sleepAfter: 20, count: 1 }
export const LIMITS = { size: [80, 320], sleepAfter: [0, 3600], count: [1, 12] }

/** Settings made only of known values: whatever is missing, broken or out of range comes from `base`. */
export function normalize(raw, base = DEFAULTS) {
  const out = { ...base }
  if (typeof raw?.look === 'string' && Object.hasOwn(LOOKS, raw.look)) out.look = raw.look
  for (const [key, [least, most]] of Object.entries(LIMITS)) {
    const v = raw?.[key]
    if (Number.isInteger(v) && v >= least && v <= most) out[key] = v
  }
  return out
}
