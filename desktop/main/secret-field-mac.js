// The same as secret-field.js, on macOS: that a password is being typed, but not where. No keys are read.
import { secretTyped } from './appkit.js'

let said = false
setInterval(() => {
  const now = secretTyped()
  if (now === said) return
  said = now
  process.parentPort.postMessage(now ? {} : null)
}, 150)
