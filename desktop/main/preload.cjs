const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  scene: () => ipcRenderer.invoke('scene'),
  onScene: (f) => ipcRenderer.on('scene', (_, scene) => f(scene)),
  model: (name) => ipcRenderer.invoke('model', name),
  broken: (look) => ipcRenderer.send('broken', look),
  frame: (rect) => ipcRenderer.invoke('frame', rect),
})
