// Opening the app when the computer starts, and telling the page whether it was opened that way.
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { handle } = require('./security');
const { FLAG, desktopEntry } = require('./desktop-entry');

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const read = () => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) || {}; } catch (e) { return {}; } };
// on unless the user turned it off
const wanted = () => read().openAtLogin !== false;
const save = (on) => { try { fs.writeFileSync(settingsFile(), JSON.stringify({ ...read(), openAtLogin: on })); } catch (e) {} };

// A development run would register the Electron program itself, so only the installed app does this.
const supported = () => app.isPackaged || process.env.TT_LOGIN_ITEM === '1';
const linuxFile = () => path.join(os.homedir(), '.config', 'autostart', 'te-work-tracker.desktop');

function apply(on) {
  if (!supported()) return;
  try {
    if (process.platform === 'linux') {
      if (on) {
        fs.mkdirSync(path.dirname(linuxFile()), { recursive: true });
        fs.writeFileSync(linuxFile(), desktopEntry(process.env.APPIMAGE || process.execPath));
      } else fs.rmSync(linuxFile(), { force: true });
    } else {
      app.setLoginItemSettings({ openAtLogin: on, args: process.platform === 'win32' ? [FLAG] : [] });
    }
  } catch (e) { /* the app still works without it */ }
}

// true when this run was started by the system at sign-in, not by the user
const launchedAtLogin = () => process.argv.includes(FLAG) || (process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin);

// Registered on every start, so a new install or an update keeps the entry pointing at the right file.
const sync = () => apply(wanted());

// The page may ask once per run. A later sign-in or reload must not start the timer again.
let told = false;
handle('launch-info', () => { const atLogin = !told && launchedAtLogin(); told = true; return { atLogin }; });
handle('autostart-state', () => ({ on: wanted(), supported: supported() }));
handle('autostart-set', (_e, on) => { save(!!on); apply(!!on); return wanted(); });

module.exports = { sync };
