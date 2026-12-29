// The window the cats are in: a small one that goes about with one cat, or one over the desktop for
// several. It never takes a click or the focus.
import { fileURLToPath } from 'node:url'
import { BrowserWindow, ipcMain, utilityProcess } from 'electron'
import { createWheel, turnIn } from './wheel.js'
import { ctrlDown, listenToMouse, monitors, place, pointer, pointerOverFullscreen, raise, rawInput } from './win32.js'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const WM_INPUT = 0x00ff
const LOOK = 500 // ms between looks at what is fullscreen and which monitors there are

/** `model` gives the text of a cat of one's own; `broken` hears of a look that could not be worn. */
export function createOverlay(cat, model, broken) {
  const window = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    thickFrame: false,
    resizable: true, // or Electron holds it at the size it starts with; it has no edges to drag
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    type: 'toolbar', // not listed by Alt+Tab
    title: 'Cursor Sprite',
    webPreferences: { preload: file('preload.cjs'), backgroundThrottling: false, spellcheck: false },
  })
  window.setIgnoreMouseEvents(true)
  const hwnd = Number(window.getNativeWindowHandle().readBigUInt64LE())

  let paused = false, covered = 0
  let scene = { hidden: false, monitors: monitors(), cat, secret: null }
  let watcher = null // finds out whether a password is being typed
  const wheel = createWheel()
  window.hookWindowMessage(WM_INPUT, (_, input) => {
    const raw = !scene.hidden && rawInput(input.readBigInt64LE())
    const turn = raw ? turnIn(raw) : 0
    if (turn) wheel.add(turn, ctrlDown())
  })
  listenToMouse(hwnd)

  function show(next) {
    const changed = JSON.stringify(next) !== JSON.stringify(scene)
    if (next.hidden !== scene.hidden) wheel.take() // what was turned meanwhile is not for the cat
    scene = next
    if (changed) window.webContents.send('scene', scene)
  }

  function watch() {
    const on = scene.cat.shy && !scene.hidden
    if (on === !!watcher) return
    if (!on) {
      watcher.kill()
      watcher = null
      return show({ ...scene, secret: null })
    }
    const mine = watcher = utilityProcess.fork(file('secret-field.js'), [], { serviceName: 'Password field watcher' })
    mine.on('message', (secret) => { if (mine === watcher) show({ ...scene, secret }) })
    mine.on('exit', (code) => {
      if (mine !== watcher) return
      console.error(`the password field watcher ended with ${code}`)
      show({ ...scene, secret: null }) // it is not started again until the setting is
    })
  }

  function look() {
    // Twice in a row, because Alt+Tab and the like also cover the screen for a moment.
    covered = pointerOverFullscreen() ? covered + 1 : 0
    const next = { ...scene, hidden: paused || covered > 1, monitors: monitors() }
    if (!next.monitors.length) return
    show(next)
    watch()
    if (scene.hidden) window.hide()
    else if (window.isVisible()) raise(hwnd)
  }

  ipcMain.handle('scene', () => scene)
  ipcMain.handle('model', (_, name) => model(name))
  ipcMain.on('broken', (_, look) => broken(look))
  // One call a frame: the window goes to where the cats are, and the pointer comes back.
  ipcMain.handle('frame', (_, rect) => {
    if (rect && !scene.hidden) {
      place(hwnd, rect)
      if (!window.isVisible()) window.showInactive()
    }
    const now = pointer(), turned = wheel.take()
    return now && { ...now, wheel: turned }
  })
  // It has no state worth keeping, so a crashed page just starts over.
  window.webContents.on('render-process-gone', () => setTimeout(() => window.reload(), 1000))

  window.loadFile(file('../ui/index.html'))
  const timer = setInterval(look, LOOK)
  window.on('closed', () => { clearInterval(timer); watcher?.kill() })

  return {
    pause(on) { paused = on; look() },
    setCat(cat) { show({ ...scene, cat }); watch() },
  }
}
