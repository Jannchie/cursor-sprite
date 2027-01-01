import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, Menu, nativeImage, Tray } from 'electron'
import { keep, MOST, normalize, ownName } from '../shared/characters.js'
import { speaks, WORDS } from '../shared/words.js'
import { createModels } from './models.js'
import { createOverlay } from './overlay.js'
import { readSettings, writeSettings } from './settings.js'
import { createSettingsWindow } from './settings-window.js'
import { createUpdates } from './update.js'

// A run from the source keeps to itself, so it does not stand in for the installed one.
if (!app.isPackaged) app.setPath('userData', `${app.getPath('userData')}-dev`)

let tray // kept, or it would be collected and vanish

const mac = process.platform === 'darwin'

/** In the menu bar of macOS an icon is 18 points high, at twice the pixels. */
const trayIcon = (icon) => (mac ? nativeImage.createFromBuffer(icon.resize({ width: 36, quality: 'best' }).toPNG(), { scaleFactor: 2 }) : icon.resize({ width: 32, quality: 'best' }))

function run() {
  // It is never seen on macOS either, but copy, paste and quit have their keys from it.
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  if (mac) app.dock.hide()
  const file = join(app.getPath('userData'), 'settings.json')
  const models = createModels(join(app.getPath('userData'), 'models'), app.isPackaged ? join(process.resourcesPath, 'models') : fileURLToPath(new URL('../../models', import.meta.url)))
  let cat = models.present(readSettings(file)), paused = false, writing = null
  /** What the overlay shows. The stamps tell it when a model came anew under the same name. */
  const shown = () => ({ ...cat, stamps: Object.fromEntries(cat.cats.map(ownName).filter(Boolean).map((name) => [name, models.stamp(name)])) })
  const overlay = createOverlay(shown(), models.read, (look) => { if (cat.cats.includes(look)) actions.cat({ cats: keep(cat.cats, (c) => c !== look) }) })
  const updates = createUpdates(changed, () => T())
  const autostart = () => app.isPackaged && app.getLoginItemSettings().openAtLogin

  const lang = () => cat.language || speaks(app.getPreferredSystemLanguages())
  const T = () => WORDS[lang()]
  const state = () => ({
    cat, lang: lang(), models: models.list(), paused, autostart: autostart(), packaged: app.isPackaged, version: app.getVersion(), update: updates.current,
  })
  const save = () => { clearTimeout(writing); writing = null; writeSettings(file, cat) }
  const actions = {
    cat(patch) {
      cat = models.present(normalize(patch, cat))
      overlay.setCat(shown())
      clearTimeout(writing)
      writing = setTimeout(save, 300) // a slider on the move sets it many times
      changed()
    },
    model: (name) => models.read(name),
    saveModel({ name, text } = {}) {
      const stamp = models.save(name, text)
      const look = `own:${name}`
      actions.cat(cat.cats.includes(look) || cat.cats.length >= MOST ? {} : { cats: [...cat.cats, look] })
      return stamp
    },
    removeModel(name) { models.remove(name); actions.cat({}) },
    paused(on) { paused = on === true; overlay.pause(paused); changed() },
    autostart(on) {
      if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on === true })
      changed()
    },
    check: () => updates.check(),
    install: () => updates.install(),
  }
  const settings = createSettingsWindow(state, actions)
  app.on('before-quit', () => { if (writing) save() })
  app.on('second-instance', settings.open)
  if (mac) app.on('activate', settings.open) // opened once more

  const icon = nativeImage.createFromPath(fileURLToPath(new URL('../icon.png', import.meta.url)))
  tray = new Tray(trayIcon(icon))
  tray.setToolTip('Cursor Sprite')
  if (!mac) tray.on('click', settings.open) // there a click opens the menu

  function updateItem() {
    const u = updates.current
    if (u.state === 'ready') return { label: T().restartTo(u.version), click: actions.install }
    if (u.state === 'downloading') return { label: T().downloading(u.version), enabled: false }
    // How it went is shown in the window.
    return { label: T().check, enabled: !['off', 'checking'].includes(u.state), click: () => { settings.open(); actions.check() } }
  }
  /** The tray and the window always show the same. */
  function changed() {
    const now = state()
    settings.send(now)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: T().settings, click: settings.open },
      { type: 'separator' },
      { label: T().pause, type: 'checkbox', checked: now.paused, click: (item) => actions.paused(item.checked) },
      { label: T().autostart, type: 'checkbox', checked: now.autostart, enabled: now.packaged, click: (item) => actions.autostart(item.checked) },
      updateItem(),
      { type: 'separator' },
      { label: T().quit, click: () => app.quit() },
    ]))
  }
  changed()
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.setAppUserModelId('com.jannchie.cursor-sprite')
  // Not awaited: Electron is ready only once this module has run to its end.
  app.whenReady().then(run)
}
