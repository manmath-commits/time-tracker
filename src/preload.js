const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  idle: () => ipcRenderer.invoke('idle'),
  activeWindow: () => ipcRenderer.invoke('active-window'),
  screenshot: (label) => ipcRenderer.invoke('screenshot', label),
  lastClick: () => ipcRenderer.invoke('last-click'),
  openFolder: () => ipcRenderer.invoke('open-folder'),
  windowState: () => ipcRenderer.invoke('window-state'),
  setPinned: (on) => ipcRenderer.invoke('window-pin', on),
  setMini: (on) => ipcRenderer.invoke('window-mini', on),
  minimize: () => ipcRenderer.invoke('window-minimize'),
  launchInfo: () => ipcRenderer.invoke('launch-info'),
  autostartState: () => ipcRenderer.invoke('autostart-state'),
  setAutostart: (on) => ipcRenderer.invoke('autostart-set', on),
});
