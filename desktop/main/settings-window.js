import { fileURLToPath } from 'node:url'
import { BrowserWindow, ipcMain, nativeTheme, shell } from 'electron'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const TITLE_BAR = 40 // as in settings/src/App.vue
const LINKS = {
  model: 'https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667',
  license: 'https://creativecommons.org/licenses/by/4.0/',
}

/** `actions` are what the page may ask for, by name; `state` is what it shows. */
export function createSettingsWindow(state, actions) {
  let window = null
  const allowed = { ...actions, link: (name) => { if (Object.hasOwn(LINKS, name)) shell.openExternal(LINKS[name]) } }

  /** Only the page itself, and only its own frame. */
  const ours = (e) => !!window && e.sender === window.webContents && e.senderFrame === window.webContents.mainFrame
  ipcMain.handle('settings:state', (e) => (ours(e) ? state() : null))
  ipcMain.handle('settings:do', (e, name, value) => (ours(e) && Object.hasOwn(allowed, name) ? allowed[name](value) : undefined))
  ipcMain.on('settings:paint', (e, colors) => {
    const { symbol, background } = colors ?? {}
    if (!ours(e) || ![symbol, background].every((c) => /^#[0-9a-f]{6}$/.test(c))) return
    window.setTitleBarOverlay({ symbolColor: symbol })
    window.setBackgroundColor(background)
    if (!window.isVisible()) window.show() // it is drawn, so nothing flashes
  })

  function open() {
    if (window) {
      if (window.isMinimized()) window.restore()
      window.show()
      return window.focus()
    }
    window = new BrowserWindow({
      width: 600,
      height: 796,
      useContentSize: true,
      show: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      title: '设置',
      icon: file('../icon.png'),
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#111113' : '#f4f4f5',
      // The page draws the title bar; the system adds only its buttons, over it.
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', height: TITLE_BAR },
      webPreferences: { preload: file('settings-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    })
    window.on('closed', () => { window = null })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (e) => e.preventDefault())
    window.loadFile(file('../settings-dist/index.html'))
  }

  return {
    open,
    send(next) { window?.webContents.send('settings:state', next) },
    get window() { return window },
  }
}
