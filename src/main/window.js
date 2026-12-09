// The widget window: small, resizable, remembers its size and can stay on top.
const { app, BrowserWindow, screen, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { handle, trust } = require('./security');

const SIZE = { width: 380, height: 640 }, MINI = { width: 340, height: 112 };
const PAGE = path.join(__dirname, '..', 'renderer', 'index.html');
const PRELOAD = path.join(__dirname, '..', 'preload.js');
const ICON = path.join(__dirname, '..', '..', 'build', 'icon.png');

let prefs = {}, main = null;
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
const readPrefs = () => { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) || {}; } catch (e) { return {}; } };
const savePrefs = () => { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch (e) {} };
// only reuse a saved position if it is still on a connected screen
const onScreen = (b) => screen.getAllDisplays().some(({ workArea: a }) =>
  b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y >= a.y - 10 && b.y < a.y + a.height - 40);

function createWindow() {
  prefs = readPrefs();
  const saved = prefs.bounds && onScreen(prefs.bounds) ? prefs.bounds : null;
  const win = new BrowserWindow({
    ...SIZE, ...(saved || {}),
    useContentSize: true, minWidth: 300, minHeight: 112, autoHideMenuBar: true, title: 'TE Work Tracker',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#161618' : '#f2f2f5',
    alwaysOnTop: !!prefs.pinned,
    icon: fs.existsSync(ICON) ? ICON : undefined,
    webPreferences: {
      preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  trust(win.webContents);
  main = win;
  win.on('close', () => { if (!win.isMaximized() && !win.isMinimized()) { prefs.bounds = win.getContentBounds(); savePrefs(); } });
  win.on('closed', () => { main = null; });
  win.loadFile(PAGE);
}

// bring the open window forward when the app is started a second time
function focusWindow() {
  if (!main) return;
  if (main.isMinimized()) main.restore();
  main.focus();
}

const winOf = (e) => BrowserWindow.fromWebContents(e.sender);
handle('window-state', () => ({ pinned: !!prefs.pinned }));
handle('window-pin', (e, on) => {
  const w = winOf(e);
  w.setAlwaysOnTop(!!on, 'floating');
  prefs.pinned = w.isAlwaysOnTop(); savePrefs();
  return prefs.pinned;
});
handle('window-minimize', (e) => winOf(e).minimize());
handle('window-mini', (e, on) => {
  const w = winOf(e);
  const [width, height] = w.getContentSize();
  if (!!on === height <= 230) return;
  if (w.isMaximized()) w.unmaximize();
  if (on) { prefs.full = { width, height }; w.setContentSize(MINI.width, MINI.height); }
  else { const full = prefs.full || SIZE; w.setContentSize(full.width, full.height); }
  savePrefs();
});

module.exports = { createWindow, focusWindow };
