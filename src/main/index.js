// Main process entry: starts the app and connects the parts.
const { app, screen } = require('electron');
const { handle, lockDown, debugged } = require('./security');
const { isWayland } = require('./platform');
const activity = require('./activity');
const { shotDir } = require('./capture');
const { createWindow, focusWindow } = require('./window');

// The AppImage cannot set up Chromium's sandbox on newer distros. Other builds keep it.
if (process.platform === 'linux' && process.env.APPIMAGE) app.commandLine.appendSwitch('no-sandbox');
// Windows shows notifications only under the installed app's id
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'com.techexactly.worktracker' : process.execPath);

handle('env', () => ({
  platform: process.platform,
  arch: process.arch,
  electron: process.versions.electron,
  sessionType: process.env.XDG_SESSION_TYPE || '(n/a)',
  desktop: process.env.XDG_CURRENT_DESKTOP || '(n/a)',
  wayland: isWayland,
  clickDetection: activity.clickStatus(),
  displays: screen.getAllDisplays().length,
  shotDir: shotDir(),
}));

// Only one copy may run, otherwise the same time would be tracked twice.
if (debugged() || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', focusWindow);
  app.whenReady().then(() => {
    lockDown();
    activity.startClickHook();
    createWindow();
  });
  app.on('will-quit', activity.stopClickHook);
  app.on('window-all-closed', () => app.quit());
}
