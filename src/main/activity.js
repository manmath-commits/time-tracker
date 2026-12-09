// Idle time, click detection and the active window.
const { powerMonitor } = require('electron');
const { handle } = require('./security');
const { isWayland, run } = require('./platform');

let activeWin = null;
try { activeWin = require('active-win'); } catch (e) { activeWin = null; }

// Global click / key listener, so the timer only resumes from idle on a real click or key press,
// not on mouse movement. Only the time of the last one is kept, never which key or button.
// Not used on Wayland (it cannot see native Wayland windows); there any input resumes.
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
function stopClickHook() { try { if (uio) uio.stop(); } catch (e) {} }

handle('last-click', () => ({ t: lastClick, alive: hookEvents > 0, mode: clickHook }));

// On Wayland Electron's idle time is unreliable, so ask GNOME's idle monitor over D-Bus.
let mutterOk = true;
handle('idle', async () => {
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

// Only the app name and window title are passed on.
handle('active-window', async () => {
  if (!activeWin) return { ok: false, error: 'active-win module not loaded' };
  try {
    // Accessibility is only needed for a browser's address, which the app does not read. Asking for it
    // made macOS show its permission prompt again every 2 seconds.
    const w = await activeWin({ accessibilityPermission: false });
    if (!w) return { ok: false, error: 'No active window returned (null)' };
    return { ok: true, title: w.title, app: w.owner && w.owner.name };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

module.exports = { startClickHook, stopClickHook };
