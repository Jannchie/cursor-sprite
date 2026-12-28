// Drives an unmodified kitty.js: gives it the desktop for a window, the system pointer for pointer
// events, and frames only as often as it needs them.
import { coatsOf, DEFAULTS, filesOf, ownName } from '../shared/cat.js'
import { createStage, monitorAt, restFor, windowOver, windowRound } from './stage.js'

const { desktop } = window

const raf = window.requestAnimationFrame.bind(window)
const SOONEST = 9.5 // ms between frames: a screen faster than 100 Hz gets every second or third one
let drawn = 0
const nextFrame = (f) => raf((t) => { if (t - drawn < SOONEST) nextFrame(f); else { drawn = t; f(t) } })
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

let stage, scene = null, running = false
let tick = null // kitty.js asks for one frame at a time
let api = null, cat = null, worn = null, reach = 0 // `worn` is what it was started with
let pointer = null, movedAt = 0

window.requestAnimationFrame = (f) => { tick = f; return 1 }
window.cancelAnimationFrame = () => { tick = null }
Object.defineProperty(window, 'innerWidth', { get: () => stage.width })
Object.defineProperty(window, 'innerHeight', { get: () => stage.height })
Object.defineProperty(window, 'devicePixelRatio', { get: () => stage.scale })

const loaded = {}
/** The StickerCat of a file. Each file defines the same global, so it is taken at once. */
const load = (src) => (loaded[src] ??= new Promise((ok, fail) => {
  const script = document.createElement('script')
  script.src = src
  script.onload = () => { const it = window.StickerCat; it.ready.then(() => ok(it)) }
  script.onerror = fail
  document.head.append(script)
}))

const taken = {}
/** Have the engine take in a cat of one's own. False if its file is gone or no good. */
async function takeIn(it, name, stamp) {
  if (taken[name] === stamp) return true
  try {
    const text = await desktop.model(name)
    if (!text || (await it.load(text)) !== name) return false
  } catch { return false }
  taken[name] = stamp
  return true
}

const send = (type, x, y, buttons, button = -1) =>
  document.body.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, buttons, button, pointerType: 'mouse', bubbles: true }))

/** Put a cat at a point of the screen, sized for the monitor there. */
function enter(x, y, onFeet) {
  const { size, sleepAfter, dizzyAfter, count } = worn
  cat?.stop()
  stage = createStage(scene.monitors, monitorAt(scene.monitors, x, y).scale)
  document.body.style.width = `${stage.width}px`
  document.body.style.height = `${stage.height}px`
  const coats = coatsOf(worn)
  cat = api.start({
    size, coat: coats[0], coats, sleepAfter: sleepAfter * 1000 || 1e12, dizzyAfter, force: true, hideCursor: false, contextMenu: true, ...(count > 1 && { count }),
  })
  if (!cat.active) throw new Error('WebGL2 is not available')
  // It appears an arm's length to the left of the first pointer it sees.
  const [sx, sy] = stage.fromScreen(x, y)
  const px = sx + (onFeet ? reach : 0)
  send('pointermove', px, sy, 0)
  reach = px - cat.state.x
}

/** Start over where it stands: another look or size, other monitors, a lost GL context. */
function restart() {
  if (!cat) return
  const [x, y] = stage.toScreen(cat.state.x, cat.state.y)
  pointer = null
  enter(x, y, true)
}

/** Turn a reading of the system pointer into the events a page would have had. */
function feel(now) {
  const [x, y] = stage.fromScreen(now.x, now.y), was = pointer?.buttons || 0
  const moved = !pointer || now.x !== pointer.x || now.y !== pointer.y
  const { deltaY, ctrl } = now.wheel
  if (moved || now.buttons !== was || now.tapped || deltaY) movedAt = performance.now()
  if (now.tapped && !was && !now.buttons) { // down and up again between two readings
    send('pointerdown', x, y, now.tapped, now.tapped & 1 ? 0 : 2)
    send('pointerup', x, y, 0, now.tapped & 1 ? 0 : 2)
  } else if (!was && now.buttons) send('pointerdown', x, y, now.buttons, now.buttons & 1 ? 0 : now.buttons & 2 ? 2 : 1)
  else if (was && !now.buttons) send('pointerup', x, y, 0, 0)
  else if (moved || now.buttons !== was) send('pointermove', x, y, now.buttons)
  if (deltaY) document.body.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY, ctrlKey: ctrl, bubbles: true }))
  pointer = now
}

/** Put on what the settings say, starting over only for what a cat cannot change as it goes. */
async function dress() {
  const wanted = scene.cat, own = ownName(wanted.look)
  let next = wanted
  const [it] = await Promise.all(filesOf(next.look).map(load))
  if (own && !(await takeIn(it, own, next.stamp))) {
    next = { ...next, look: DEFAULTS.look, stamp: 0 }
    desktop.broken(wanted.look)
  }
  if (wanted !== scene.cat) return // changed again meanwhile
  const before = worn
  api = it
  worn = next
  if (!cat || !before) return
  cat.dizzyAfter = next.dizzyAfter
  const same = ['look', 'stamp', 'color', 'size', 'sleepAfter'].every((k) => before[k] === next[k])
  if (same && before.count > 1 && next.count > 1) cat.count = next.count
  else if (!same || before.count !== next.count) restart()
}

async function run() {
  if (running) return
  running = true
  let rect = null
  while (!scene.hidden) {
    const now = await desktop.frame(rect)
    if (!now) { await wait(1000); continue } // the lock screen or a UAC prompt has the pointer
    if (!cat) enter(now.x, now.y)
    feel(now)

    const [cx, cy] = stage.toScreen(cat.state.x, cat.state.y)
    if (monitorAt(scene.monitors, cx, cy).scale !== stage.scale) { restart(); feel(now) }

    const rest = restFor(cat.cats || [cat.state], performance.now() - movedAt)
    if (rest) await wait(rest)
    await new Promise((ok) => nextFrame((t) => {
      tick?.(t)
      const w = worn.count > 1 ? windowOver(stage, scene.monitors) : windowRound(stage, api.VIEW, worn.size, cat.state.x, cat.state.y)
      document.body.style.transform = `translate(${-w.corner[0]}px,${-w.corner[1]}px)`
      rect = w.rect
      ok()
    }))
  }
  running = false
}

let pending = 0
async function onScene(next) {
  const before = scene
  scene = next
  if (!before) await dress()
  else if (JSON.stringify(before.cat) !== JSON.stringify(next.cat)) {
    clearTimeout(pending) // a slider on the move
    pending = setTimeout(dress, 80)
  } else scene.cat = before.cat
  if (before && JSON.stringify(before.monitors) !== JSON.stringify(next.monitors)) restart()
  if (!scene.hidden) run()
}

// A driver reset or waking from sleep can take the GL context away. Stopping a cat does so as well,
// but its canvas is out of the page by then.
document.addEventListener('webglcontextlost', () => setTimeout(restart, 500), true)

desktop.onScene(onScene)
onScene(await desktop.scene())
