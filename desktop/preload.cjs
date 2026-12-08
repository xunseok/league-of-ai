const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('league', {
  state: () => ipcRenderer.invoke('league:state'),
  onUpdate: (callback) => ipcRenderer.on('league:update', (_event, state) => callback(state)),
  connect: (key) => ipcRenderer.invoke('league:connect', key),
  disconnect: () => ipcRenderer.invoke('league:disconnect'),
  login: (enabled) => ipcRenderer.invoke('league:login', enabled),
  open: (provider) => ipcRenderer.invoke('league:open', provider),
  hide: () => ipcRenderer.invoke('league:hide'),
  quit: () => ipcRenderer.invoke('league:quit'),
});
