// A process of its own that tells of the wheel. It turns an AppKit loop by hand, which the main process has one of already.
import { hearWheel } from './appkit.js'

const turned = hearWheel()
setInterval(() => {
  const pixels = turned()
  if (pixels) process.parentPort.postMessage(pixels)
}, 16)
