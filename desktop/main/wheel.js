// What the wheel did since it was last asked. A mouse can report thousands of times a second, so a
// report is only read and added up here; the page gets the sum with its next frame.

const RIM_TYPEMOUSE = 0
const RI_MOUSE_WHEEL = 0x0400

/** The turn in a RAWINPUT of a 64-bit process, in the wheel's own units: 120 a notch, positive is away from the hand. */
export function turnIn(raw) {
  if (raw.readUInt32LE(0) !== RIM_TYPEMOUSE || !(raw.readUInt16LE(28) & RI_MOUSE_WHEEL)) return 0
  return raw.readInt16LE(30)
}

export function createWheel() {
  let sum = 0, zoom = false
  return {
    add(turn, ctrl) {
      if (ctrl !== zoom) sum = 0 // zooming and scrolling do not add up
      zoom = ctrl
      sum += turn
    },
    /** The sum as a page has it: 100 px a notch, positive is down. Starts over from nothing. */
    take() {
      const deltaY = sum ? (-sum / 120) * 100 : 0
      sum = 0
      return { deltaY, ctrl: zoom }
    },
  }
}
