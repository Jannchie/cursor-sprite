import { app, Notification } from 'electron'
import updater from 'electron-updater'

const { autoUpdater } = updater
const FIRST = 15_000
const EVERY = 6 * 60 * 60 * 1000

/**
 * Updates from the GitHub releases: looks after launch and every six hours, and downloads in the
 * background. Nothing restarts by itself; without a restart the update goes in when the app quits.
 * `words` gives those of the language in use; `onChange` is called with every new state:
 * off (not packaged, or on macOS), idle, checking, downloading, ready, latest or error.
 */
export function createUpdates(onChange, words) {
  const able = app.isPackaged && process.platform === 'win32' // macOS takes updates of signed apps only
  let current = { state: able ? 'idle' : 'off' }, version = ''
  let quiet = true // nobody asked, so a failure is not worth telling
  const set = (next) => onChange((current = next))
  const install = () => { if (current.state === 'ready') autoUpdater.quitAndInstall(true, true) }

  autoUpdater.on('update-available', (info) => {
    version = info.version
    set({ state: 'downloading', version, percent: 0 })
  })
  autoUpdater.on('download-progress', ({ percent }) => set({ state: 'downloading', version, percent: Math.floor(percent) }))
  autoUpdater.on('update-not-available', () => set({ state: quiet ? 'idle' : 'latest' }))
  autoUpdater.on('error', (e) => set(quiet ? { state: 'idle' } : { state: 'error', message: e.message.split('\n')[0] }))
  autoUpdater.on('update-downloaded', () => {
    set({ state: 'ready', version })
    if (!quiet) return
    const note = new Notification({ title: `Cursor Sprite ${words().downloaded(version)}`, body: words().noteBody })
    note.on('click', install)
    note.show()
  })

  async function check(asked) {
    if (asked) quiet = false
    if (['off', 'checking', 'downloading', 'ready'].includes(current.state)) return
    quiet = !asked
    set({ state: 'checking' })
    await autoUpdater.checkForUpdates().catch(() => {}) // told by the error event
  }
  if (able) {
    setTimeout(check, FIRST, false)
    setInterval(check, EVERY, false)
  }
  return { get current() { return current }, check: () => check(true), install }
}
