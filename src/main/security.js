// Everything that limits what the window may do.
const { app, ipcMain, Menu, session } = require('electron');

const trusted = new WeakSet();
const trust = (contents) => trusted.add(contents);

// ipcMain.handle that only answers the app's own page (top frame of a window we created).
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    const frame = event.senderFrame;
    if (!trusted.has(event.sender) || !frame || frame.parent) throw new Error(`Blocked call to ${channel}`);
    return fn(event, ...args);
  });
}

// The app never navigates away, opens windows or embeds other pages.
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, url) => { if (url !== contents.getURL()) event.preventDefault(); }); // reload is allowed
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

// An installed build refuses to start with a debugger attached, which would open the page to editing.
const debugged = () => app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe'].some((s) => app.commandLine.hasSwitch(s));

// Call once the app is ready.
function lockDown() {
  // notifications are the only web permission the app uses
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'notifications'));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'notifications');
  // installed builds have no developer menu; macOS still needs a menu for copy and paste
  if (app.isPackaged) {
    Menu.setApplicationMenu(process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null);
  }
}

module.exports = { handle, trust, lockDown, debugged };
