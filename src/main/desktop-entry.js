// The Linux autostart file. Kept free of Electron so it can be tested on its own.
const FLAG = '--autostart';

// The Exec line of a .desktop file: quote the path and escape the characters that have a meaning inside quotes.
const quote = (p) => `"${String(p).replace(/[\\"`$]/g, (c) => (c === '\\' ? '\\\\\\\\' : '\\' + c))}"`;

function desktopEntry(exec) {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=TE Work Tracker',
    `Exec=${quote(exec)} ${FLAG}`,
    'X-GNOME-Autostart-enabled=true',
    'Terminal=false',
    '',
  ].join('\n');
}

module.exports = { FLAG, desktopEntry };
