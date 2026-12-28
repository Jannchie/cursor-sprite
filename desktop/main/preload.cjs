const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  scene: () => ipcRenderer.invoke('scene'),
  onScene: (f) => ipcRenderer.on('scene', (_, scene) => f(scene)),
  frame: (rect) => ipcRenderer.invoke('frame', rect),
})
