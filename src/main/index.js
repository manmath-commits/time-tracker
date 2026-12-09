// Main process entry: starts the app and connects the parts.
const { app } = require('electron');
const { lockDown, debugged } = require('./security');
const activity = require('./activity');
require('./capture'); // registers the screenshot handlers
const autostart = require('./autostart'); // opening with the computer
const { createWindow, focusWindow } = require('./window');

// The AppImage cannot set up Chromium's sandbox on newer distros. Other builds keep it.
if (process.platform === 'linux' && process.env.APPIMAGE) app.commandLine.appendSwitch('no-sandbox');
// Windows shows notifications only under the installed app's id
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'com.techexactly.worktracker' : process.execPath);

// Only one copy may run, otherwise the same time would be tracked twice.
if (debugged() || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', focusWindow);
  app.whenReady().then(() => {
    lockDown();
    autostart.sync();
    activity.startClickHook();
    createWindow();
  });
  app.on('will-quit', activity.stopClickHook);
  app.on('window-all-closed', () => app.quit());
}
