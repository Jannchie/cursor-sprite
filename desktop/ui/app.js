// Drives an unmodified cursor-sprite.js: gives it the desktop for a window, the system pointer for pointer
// events, and frames only as often as it needs them.
import { breedOf, coatOf, filesOf, keep, ownName } from '../shared/characters.js'
import { load } from '../shared/load.js'
import { createStage, monitorAt, restFor, windowOver, windowRound } from './stage.js'

const { desktop } = window

const raf = window.requestAnimationFrame.bind(window)
const SOONEST = 9.5 // ms between frames: a screen faster than 100 Hz gets every second or third one
let drawn = 0
const nextFrame = (f) => raf((t) => { if (t - drawn < SOONEST) nextFrame(f); else { drawn = t; f(t) } })
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

let stage, scene = null, running = false
let tick = null // cursor-sprite.js asks for one frame at a time
let api = null, cat = null, worn = null, crowded = false, reach = 0 // `worn` is what it was started with
let pointer = null, movedAt = 0

window.requestAnimationFrame = (f) => { tick = f; return 1 }
window.cancelAnimationFrame = () => { tick = null }
Object.defineProperty(window, 'innerWidth', { get: () => stage.width })
Object.defineProperty(window, 'innerHeight', { get: () => stage.height })
Object.defineProperty(window, 'devicePixelRatio', { get: () => stage.ratio })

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

/** Whether there are several: those chosen, or one that brings others along. */
const isCrowd = ({ cats, friends }) => cats.length > 1 || (friends && !!api.clan[breedOf(cats[0])]?.friends)

/** Put a cat at a point of the screen, sized for the monitor there. */
function enter(x, y, onFeet) {
  const { size, sleepAfter, dizzyAfter, footprints, friends } = worn
  cat?.stop()
  const { scale, ratio } = monitorAt(scene.monitors, x, y)
  stage = createStage(scene.monitors, scale, ratio)
  document.body.style.width = `${stage.width}px`
  document.body.style.height = `${stage.height}px`
  const coats = worn.cats.map(coatOf)
  crowded = isCrowd(worn)
  cat = api.start({
    size, coat: coats[0], coats, sleepAfter: sleepAfter * 1000 || 1e12, dizzyAfter, footprints, force: true, hideCursor: false, contextMenu: true, ...(crowded && { count: coats.length, friends }),
  })
  if (!cat.active) throw new Error('WebGL2 is not available')
  // It appears an arm's length to the left of the first pointer it sees.
  const [sx, sy] = stage.fromScreen(x, y)
  const px = sx + (onFeet ? reach : 0)
  send('pointermove', px, sy, 0)
  reach = px - cat.state.x
  lookAway()
}

/** Have it turn its back while a password is typed, and not in front of the field. */
function lookAway() {
  const field = scene.secret
  if (!field) return cat?.lookAway(false)
  if (field.w === undefined) return cat?.lookAway(true) // macOS does not say where
  const [left, top] = stage.fromScreen(field.x, field.y)
  cat?.lookAway({ left, top, width: field.w / stage.scale, height: field.h / stage.scale })
}

/** Start over where it stands: another look or size, other monitors, a lost GL context. */
function restart() {
  if (!cat) return
  const [x, y] = stage.toScreen(cat.state.x, cat.state.y)
  pointer = null
  enter(x, y, true)
}

const buttonOf = (mask) => (mask & 1 ? 0 : mask & 2 ? 2 : 1)
/** Turn a reading of the system pointer into the events a page would have had. */
function feel(now) {
  const [x, y] = stage.fromScreen(now.x, now.y), was = pointer?.buttons || 0
  const moved = !pointer || now.x !== pointer.x || now.y !== pointer.y
  const { deltaY, ctrl } = now.wheel
  if (moved || now.buttons !== was || now.tapped || deltaY) movedAt = performance.now()
  if (now.tapped && !was && !now.buttons) { // down and up again between two readings
    const button = buttonOf(now.tapped)
    send('pointerdown', x, y, now.tapped, button)
    send('pointerup', x, y, 0, button)
  } else if (!was && now.buttons) send('pointerdown', x, y, now.buttons, buttonOf(now.buttons))
  else if (was && !now.buttons) send('pointerup', x, y, 0, 0)
  else if (moved || now.buttons !== was) send('pointermove', x, y, now.buttons)
  if (deltaY) document.body.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY, ctrlKey: ctrl, bubbles: true }))
  pointer = now
}

/** Put on what the settings say, starting over only for what a cat cannot change as it goes. */
async function dress() {
  const wanted = scene.cat, broken = new Set()
  const [it] = await Promise.all(filesOf(wanted.cats).map(load))
  for (const look of new Set(wanted.cats)) {
    const own = ownName(look)
    if (own && !(await takeIn(it, own, wanted.stamps[own]))) broken.add(look)
  }
  const next = { ...wanted, cats: keep(wanted.cats, (look) => !broken.has(look)) }
  await Promise.all(filesOf(next.cats).map(load))
  for (const look of broken) desktop.broken(look)
  if (wanted !== scene.cat) return // changed again meanwhile
  const before = worn
  api = it
  worn = next
  if (!cat || !before) return
  cat.dizzyAfter = next.dizzyAfter
  cat.footprints = next.footprints
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  // A model that came anew under its name needs a new start; another one joining does not.
  const fresh = Object.entries(next.stamps).some(([name, stamp]) => before.stamps[name] && before.stamps[name] !== stamp)
  if (fresh || before.size !== next.size || before.sleepAfter !== next.sleepAfter) restart()
  else if (crowded !== isCrowd(next)) restart()
  else if (crowded) {
    if (before.friends !== next.friends) cat.friends = next.friends
    if (!same(before.cats, next.cats)) cat.cast = next.cats.map(coatOf)
  } else if (same(before.cats, next.cats)) return
  else if (breedOf(before.cats[0]) === breedOf(next.cats[0])) cat.coat = coatOf(next.cats[0])
  else restart()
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
    const under = monitorAt(scene.monitors, cx, cy)
    if (under.scale !== stage.scale || (under.ratio ?? under.scale) !== stage.ratio) { restart(); feel(now) }

    const rest = restFor(cat.cats || [cat.state], performance.now() - movedAt)
    if (rest) await wait(rest)
    await new Promise((ok) => nextFrame((t) => {
      tick?.(t)
      const w = crowded || worn.footprints ? windowOver(stage, scene.oneMonitor ? [under] : scene.monitors) : windowRound(stage, api.VIEW, api.unitOf(worn.size), cat.state.x, cat.state.y)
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
  else if (before) lookAway()
  if (!scene.hidden) run()
}

// A driver reset or waking from sleep can take the GL context away. Stopping a cat does so as well,
// but its canvas is out of the page by then.
document.addEventListener('webglcontextlost', () => setTimeout(restart, 500), true)

desktop.onScene(onScene)
onScene(await desktop.scene())
