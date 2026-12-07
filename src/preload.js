const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  env: () => ipcRenderer.invoke('env'),
  idle: () => ipcRenderer.invoke('idle'),
  activeWindow: () => ipcRenderer.invoke('active-window'),
  screenshot: (label) => ipcRenderer.invoke('screenshot', label),
  lastClick: () => ipcRenderer.invoke('last-click'),
  openFolder: () => ipcRenderer.invoke('open-folder'),
  windowState: () => ipcRenderer.invoke('window-state'),
  setPinned: (on) => ipcRenderer.invoke('window-pin', on),
  setMini: (on) => ipcRenderer.invoke('window-mini', on),
});
