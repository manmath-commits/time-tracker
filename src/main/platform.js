const { execFile } = require('child_process');

const isWayland = process.platform === 'linux' &&
  (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY);

// Runs a system tool without a shell, so nothing in the arguments is interpreted.
const run = (cmd, args, ms = 8000) => new Promise((resolve) =>
  execFile(cmd, args, { timeout: ms }, (err, out) => resolve({ err, out: String(out || '') })));

module.exports = { isWayland, run };
