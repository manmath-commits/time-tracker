const { app, BrowserWindow, ipcMain, desktopCapturer, powerMonitor, screen, shell, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const run = (cmd, args, ms = 8000) => new Promise(res =>
  execFile(cmd, args, { timeout: ms }, (err, out, errOut) => res({ err, out: String(out || ''), errOut: String(errOut || '') })));
const isWayland = process.platform === 'linux' &&
  (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY);

let activeWin = null;
try { activeWin = require('active-win'); } catch (e) { activeWin = null; }

// Global click / key listener. Used so the timer only resumes from idle on a real click or key press,
// not on mouse movement. Not used on Wayland (it cannot see native Wayland windows); there we fall back to any input.
let uio = null, clickHook = isWayland ? 'unavailable (Wayland)' : 'not started';
let lastClick = 0, hookEvents = 0;
function startClickHook() {
  if (isWayland) return;
  try {
    uio = require('uiohook-napi').uIOhook;
    const mark = () => { lastClick = Date.now(); hookEvents++; };
    uio.on('keydown', mark);
    uio.on('mousedown', mark);
    uio.start();
    clickHook = 'active';
  } catch (e) {
    uio = null; clickHook = 'unavailable (' + String(e && e.message || e).slice(0, 80) + ')';
  }
  console.log('click detection:', clickHook);
}
ipcMain.handle('last-click', () => ({ t: lastClick, alive: hookEvents > 0, mode: clickHook }));

if (process.platform === 'linux') app.commandLine.appendSwitch('no-sandbox'); // AppImage/userns restrictions on newer distros
const shotDir = path.join(app.getPath('userData'), 'screenshots');

function env() {
  return {
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
    sessionType: process.env.XDG_SESSION_TYPE || '(n/a)',
    desktop: process.env.XDG_CURRENT_DESKTOP || '(n/a)',
    wayland: isWayland,
    clickDetection: clickHook,
    displays: screen.getAllDisplays().length,
    shotDir,
  };
}

ipcMain.handle('env', () => env());

// Idle: on Wayland Electron's idle time is unreliable, so ask GNOME's idle monitor over D-Bus.
let mutterOk = true;
ipcMain.handle('idle', async () => {
  if (isWayland && mutterOk) {
    const r = await run('gdbus', ['call', '--session', '--dest', 'org.gnome.Mutter.IdleMonitor',
      '--object-path', '/org/gnome/Mutter/IdleMonitor/Core',
      '--method', 'org.gnome.Mutter.IdleMonitor.GetIdletime']);
    const m = !r.err && /(\d+)/.exec(r.out);
    if (m) return { s: Math.floor(Number(m[1]) / 1000), src: 'GNOME Mutter (D-Bus)' };
    mutterOk = false;
  }
  return { s: powerMonitor.getSystemIdleTime(), src: 'Electron' + (isWayland ? ' (unreliable on Wayland)' : '') };
});

ipcMain.handle('active-window', async () => {
  if (!activeWin) return { ok: false, error: 'active-win module not loaded' };
  try {
    const w = await activeWin();
    if (!w) return { ok: false, error: 'No active window returned (null)' };
    return { ok: true, title: w.title, app: w.owner && w.owner.name, path: w.owner && w.owner.path, url: w.url || null };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('open-folder', async () => { fs.mkdirSync(shotDir, { recursive: true }); await shell.openPath(shotDir); return shotDir; });

let cliShotOk = true;
ipcMain.handle('screenshot', async (_e, label) => {
  const slug = String(label || 'no-project').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) || 'no-project';
  const t0 = Date.now();
  try {
    fs.mkdirSync(shotDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');

    // Wayland: Electron's capture asks permission every time, so try a silent screenshot tool first.
    if (isWayland && cliShotOk) {
      const f = path.join(shotDir, `${slug}__${stamp}__screen1.png`);
      const tools = [['gnome-screenshot', ['-f', f]], ['spectacle', ['-b', '-n', '-f', '-o', f]], ['grim', [f]]];
      for (const [cmd, args] of tools) {
        const r = await run(cmd, args, 15000);
        if (!r.err && fs.existsSync(f) && fs.statSync(f).size > 0) {
          return { ok: true, method: cmd, ms: Date.now() - t0,
            files: [{ file: f, kb: Math.round(fs.statSync(f).size / 1024), w: 0, h: 0, name: cmd }] };
        }
      }
      cliShotOk = false; // no tool available: fall back to Electron capture
    }

    const displays = screen.getAllDisplays();
    const maxW = Math.max(...displays.map(d => d.size.width * d.scaleFactor));
    const maxH = Math.max(...displays.map(d => d.size.height * d.scaleFactor));
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: maxW, height: maxH } });
    if (!sources.length) return { ok: false, error: 'No screen sources returned' };
    const files = [];
    sources.forEach((s, i) => {
      if (s.thumbnail.isEmpty()) return;
      const f = path.join(shotDir, `${slug}__${stamp}__screen${i + 1}.jpg`);
      fs.writeFileSync(f, s.thumbnail.toJPEG(70));
      const size = s.thumbnail.getSize();
      files.push({ file: f, kb: Math.round(fs.statSync(f).size / 1024), w: size.width, h: size.height, name: s.name });
    });
    if (!files.length) return { ok: false, error: 'Captured images were empty (likely a permission problem)' };
    return { ok: true, method: 'electron', files, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

// ---------- widget window: small, resizable, remembers its size, can stay on top ----------
const SIZE = { width: 380, height: 640 }, MINI = { width: 340, height: 112 };
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
const readPrefs = () => { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) || {}; } catch (e) { return {}; } };
let prefs = {};
const savePrefs = () => { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch (e) {} };
// only reuse a saved position if it is still on a connected screen
const onScreen = (b) => screen.getAllDisplays().some(({ workArea: a }) =>
  b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y >= a.y - 10 && b.y < a.y + a.height - 40);

const winOf = (e) => BrowserWindow.fromWebContents(e.sender);
ipcMain.handle('window-state', () => ({ pinned: !!prefs.pinned }));
ipcMain.handle('window-pin', (e, on) => {
  const w = winOf(e);
  w.setAlwaysOnTop(!!on, 'floating');
  prefs.pinned = w.isAlwaysOnTop(); savePrefs();
  return prefs.pinned;
});
ipcMain.handle('window-mini', (e, on) => {
  const w = winOf(e);
  const [width, height] = w.getContentSize();
  if (!!on === height <= 230) return;
  if (w.isMaximized()) w.unmaximize();
  if (on) { prefs.full = { width, height }; w.setContentSize(MINI.width, MINI.height); }
  else { const full = prefs.full || SIZE; w.setContentSize(full.width, full.height); }
  savePrefs();
});

// Windows shows notifications only under the installed app's id
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'com.techexactly.worktracker' : process.execPath);

app.whenReady().then(() => {
  startClickHook();
  prefs = readPrefs();
  const saved = prefs.bounds && onScreen(prefs.bounds) ? prefs.bounds : null;
  const win = new BrowserWindow({
    ...SIZE, ...(saved || {}),
    useContentSize: true, minWidth: 300, minHeight: 112, backgroundColor: nativeTheme.shouldUseDarkColors ? '#141416' : '#f1efeb', autoHideMenuBar: true, title: 'TE Work Tracker',
    alwaysOnTop: !!prefs.pinned,
    icon: fs.existsSync(path.join(__dirname, 'build', 'icon.png')) ? path.join(__dirname, 'build', 'icon.png') : undefined,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.on('close', () => { if (!win.isMaximized() && !win.isMinimized()) { prefs.bounds = win.getContentBounds(); savePrefs(); } });
  win.loadFile('index.html');
});
app.on('will-quit', () => { try { if (uio) uio.stop(); } catch (e) {} });
app.on('window-all-closed', () => app.quit());
