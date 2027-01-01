// The desktop as the page the cats believe they are on. Everything native is in physical pixels;
// the stage is in CSS pixels at the scale of the monitor the cat at the pointer is standing on.

// Room round a cat's own picture (VIEW), in floor units: for hearts and bubbles over its head, and
// for the marks it leaves on the floor, which it runs away from.
const PAD = 2

/** The rectangle round monitors. */
export function bounds(monitors) {
  const x = Math.min(...monitors.map((m) => m.x)), y = Math.min(...monitors.map((m) => m.y))
  return { x, y, w: Math.max(...monitors.map((m) => m.x + m.w)) - x, h: Math.max(...monitors.map((m) => m.y + m.h)) - y }
}

/** The monitor under a point, or the nearest one: a cat may cut across a corner no monitor covers. */
export function monitorAt(monitors, x, y) {
  const off = (m) => Math.hypot(Math.max(m.x - x, 0, x - m.x - m.w), Math.max(m.y - y, 0, y - m.y - m.h))
  return monitors.reduce((a, b) => (off(b) < off(a) ? b : a))
}

/** `ratio` is how many pixels go into a CSS pixel; only macOS has it differ from the scale. */
export function createStage(monitors, scale, ratio = scale) {
  const b = bounds(monitors)
  return {
    scale,
    ratio,
    width: b.w / scale,
    height: b.h / scale,
    fromScreen: (x, y) => [(x - b.x) / scale, (y - b.y) / scale],
    toScreen: (x, y) => [x * scale + b.x, y * scale + b.y],
  }
}

/**
 * The window round a cat, whose floor unit takes `unit` CSS pixels, standing at (x, y) on the stage: its rect on screen, and the spot
 * of the stage that belongs in its corner. Both are on whole pixels, or the cat would be blurred.
 */
export function windowRound(stage, view, unit, x, y) {
  const [left, top] = stage.toScreen(x - (view.x + PAD) * unit, y - (view.y + PAD) * unit).map(Math.round)
  const long = (v) => Math.ceil((v + PAD * 2) * unit * stage.scale)
  return { rect: [left, top, long(view.w), long(view.h)], corner: stage.fromScreen(left, top) }
}

/**
 * The window for several cats, or for one that leaves prints behind, over every monitor of the stage's scale. It stays put: a window that
 * followed them all would be moved and resized under those standing still, and shake them.
 */
export function windowOver(stage, monitors) {
  const b = bounds(monitors.filter((m) => m.scale === stage.scale))
  // A row short of the screen, or Windows takes it for a fullscreen program.
  return { rect: [b.x, b.y, b.w, b.h - 1], corner: stage.fromScreen(b.x, b.y) }
}

const RESTING = ['sit', 'lie', 'sleep', 'toSide', 'side', 'toBelly', 'belly', 'hide']
const REST = 24 // ms; with the wait for the screen that follows, about 30 frames a second

/**
 * How long to wait before the next frame, in ms; 0 is as soon as the screen wants one. The liveliest
 * cat decides. `quiet` is how long the pointer has been still.
 */
export function restFor(cats, quiet) {
  return quiet > 1500 && cats.every(({ clip, mode, speed }) => (mode === 'free' || mode === 'away') && !speed && RESTING.includes(clip)) ? REST : 0
}
