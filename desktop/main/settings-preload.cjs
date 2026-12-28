const { contextBridge, ipcRenderer } = require('electron')

const ask = (name) => (value) => ipcRenderer.invoke('settings:do', name, value)
contextBridge.exposeInMainWorld('desktop', {
  state: () => ipcRenderer.invoke('settings:state'),
  onState: (f) => void ipcRenderer.on('settings:state', (_, state) => f(state)),
  setCat: ask('cat'),
  setPaused: ask('paused'),
  setAutostart: ask('autostart'),
  checkUpdate: ask('check'),
  installUpdate: ask('install'),
  openLink: ask('link'),
  paint: (colors) => ipcRenderer.send('settings:paint', colors),
})
