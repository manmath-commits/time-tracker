// Screenshots, saved in the app's data folder and readable only by the signed-in OS user.
const { app, desktopCapturer, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { handle } = require('./security');
const { isWayland, run } = require('./platform');

const shotDir = () => path.join(app.getPath('userData'), 'screenshots');
const makeDir = () => fs.mkdirSync(shotDir(), { recursive: true, mode: 0o700 });
const kb = (file) => Math.round(fs.statSync(file).size / 1024);

handle('open-folder', async () => { makeDir(); await shell.openPath(shotDir()); return shotDir(); });

// Wayland: Electron's capture asks permission every time, so try a silent screenshot tool first.
let cliShotOk = true;
async function captureWithTool(base) {
  const file = `${base}__screen1.png`;
  const tools = [['gnome-screenshot', ['-f', file]], ['spectacle', ['-b', '-n', '-f', '-o', file]], ['grim', [file]]];
  for (const [cmd, args] of tools) {
    const r = await run(cmd, args, 15000);
    if (!r.err && fs.existsSync(file) && fs.statSync(file).size > 0) {
      fs.chmodSync(file, 0o600);
      return { ok: true, method: cmd, files: [{ file, kb: kb(file), w: 0, h: 0, name: cmd }] };
    }
  }
  cliShotOk = false; // no tool available: fall back to Electron capture
  return null;
}

async function captureWithElectron(base) {
  const displays = screen.getAllDisplays();
  const width = Math.max(...displays.map((d) => d.size.width * d.scaleFactor));
  const height = Math.max(...displays.map((d) => d.size.height * d.scaleFactor));
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
  if (!sources.length) return { ok: false, error: 'No screen sources returned' };
  const files = [];
  sources.forEach((s, i) => {
    if (s.thumbnail.isEmpty()) return;
    const file = `${base}__screen${i + 1}.jpg`;
    fs.writeFileSync(file, s.thumbnail.toJPEG(70), { mode: 0o600 });
    const size = s.thumbnail.getSize();
    files.push({ file, kb: kb(file), w: size.width, h: size.height, name: s.name });
  });
  if (!files.length) return { ok: false, error: 'Captured images were empty (likely a permission problem)' };
  return { ok: true, method: 'electron', files };
}

handle('screenshot', async (_e, label) => {
  // the label becomes part of the file name, so only letters, digits and dashes are kept
  const slug = String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) || 'no-project';
  const t0 = Date.now();
  try {
    makeDir();
    const base = path.join(shotDir(), `${slug}__${new Date().toISOString().replace(/[:.]/g, '-')}`);
    const result = (isWayland && cliShotOk && await captureWithTool(base)) || await captureWithElectron(base);
    return { ...result, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

module.exports = { shotDir };
