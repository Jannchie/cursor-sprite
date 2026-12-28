import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, Menu, nativeImage, Tray } from 'electron'
import { normalize } from '../shared/cat.js'
import { createOverlay } from './overlay.js'
import { readSettings, writeSettings } from './settings.js'
import { createSettingsWindow } from './settings-window.js'
import { createUpdates } from './update.js'

// A run from the source keeps to itself, so it does not stand in for the installed one.
if (!app.isPackaged) app.setPath('userData', `${app.getPath('userData')}-dev`)

let tray // kept, or it would be collected and vanish

function run() {
  Menu.setApplicationMenu(null)
  const file = join(app.getPath('userData'), 'settings.json')
  let cat = readSettings(file), paused = false, writing = null
  const overlay = createOverlay(cat)
  const updates = createUpdates(changed)
  const autostart = () => app.isPackaged && app.getLoginItemSettings().openAtLogin

  const state = () => ({
    cat, paused, autostart: autostart(), packaged: app.isPackaged, version: app.getVersion(), update: updates.current,
  })
  const save = () => { clearTimeout(writing); writing = null; writeSettings(file, cat) }
  const actions = {
    cat(patch) {
      cat = normalize(patch, cat)
      overlay.setCat(cat)
      clearTimeout(writing)
      writing = setTimeout(save, 300) // a slider on the move sets it many times
      changed()
    },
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

  const icon = nativeImage.createFromPath(fileURLToPath(new URL('../icon.png', import.meta.url)))
  tray = new Tray(icon.resize({ width: 32, quality: 'best' }))
  tray.setToolTip('Cursor Sprite')
  tray.on('click', settings.open)

  function updateItem() {
    const u = updates.current
    if (u.state === 'ready') return { label: `重启并更新到 ${u.version}`, click: actions.install }
    if (u.state === 'downloading') return { label: `正在下载 ${u.version}`, enabled: false }
    // How it went is shown in the window.
    return { label: '检查更新', enabled: !['off', 'checking'].includes(u.state), click: () => { settings.open(); actions.check() } }
  }
  /** The tray and the window always show the same. */
  function changed() {
    const now = state()
    settings.send(now)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '设置', click: settings.open },
      { type: 'separator' },
      { label: '暂停', type: 'checkbox', checked: now.paused, click: (item) => actions.paused(item.checked) },
      { label: '开机启动', type: 'checkbox', checked: now.autostart, enabled: now.packaged, click: (item) => actions.autostart(item.checked) },
      updateItem(),
      { type: 'separator' },
      { label: '退出', click: () => app.quit() },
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
