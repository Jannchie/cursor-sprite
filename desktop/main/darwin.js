// What the overlay needs of macOS, under the same names as in win32.js. The desktop is measured in points here, on every
// monitor alike; `ratio` is how many pixels go into one.
import { fileURLToPath } from 'node:url'
import { screen, utilityProcess } from 'electron'
import { buttonsDown, buttonsTapped, ctrlDown } from './appkit.js'

export const WINDOW = {
  enableLargerThanScreen: true, // or it is kept below the menu bar
  roundedCorners: false,
  hiddenInMissionControl: true,
}
export const SECRET_FIELD = 'secret-field-mac.js'
/** With a Space for each monitor, a window over several shows on one only. */
export const ONE_MONITOR = true

export function attach(window, wheel, awake) {
  window.setAlwaysOnTop(true, 'screen-saver') // over the Dock and the menu bar
  // On all desktops, but not over fullscreen programs, which have a Space of their own.
  window.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true })

  const ears = utilityProcess.fork(fileURLToPath(new URL('wheel-mac.js', import.meta.url)), [], { serviceName: 'Wheel watcher' })
  ears.on('message', (pixels) => { if (awake()) wheel.add(pixels * 1.2, ctrlDown()) }) // 100 px are a notch, and a notch is 120
  ears.on('exit', (code) => { if (!window.isDestroyed()) console.error(`the wheel watcher ended with ${code}: the cat will not see the wheel`) })
  window.on('closed', () => ears.kill())

  let at = ''
  return {
    place([x, y, width, height]) {
      if (at === (at = `${x},${y},${width},${height}`)) return
      window.setBounds({ x, y, width, height })
    },
    raise() {}, // its level keeps it on top
  }
}

export const pointer = () => ({ ...screen.getCursorScreenPoint(), buttons: buttonsDown(), tapped: buttonsTapped() })

export const monitors = () => screen.getAllDisplays().map(({ bounds: { x, y, width, height }, scaleFactor }) => ({ x, y, w: width, h: height, scale: 1, ratio: scaleFactor }))

/** The window is not in the Space of such a program, so there is nothing to look for. */
export const pointerOverFullscreen = () => false
