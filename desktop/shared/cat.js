// What can be set about the cat. Used by the main process, the overlay and the settings window.

/** The cats there are: the file that has each, and its coat if the file has several. */
export const LOOKS = {
  mochi: { script: 'kitty.js' },
  white: { script: 'kitty-classic.js', coat: 'white' },
  black: { script: 'kitty-classic.js', coat: 'black' },
  tuxedo: { script: 'kitty-classic.js', coat: 'tuxedo' },
}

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
