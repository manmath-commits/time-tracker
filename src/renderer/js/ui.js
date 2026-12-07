// Small helpers used by every screen.
export const $ = (id) => document.getElementById(id);

// diagnostics list under More
export function log(message) {
  const el = $('log');
  el.textContent = `${new Date().toLocaleTimeString()}  ${message}\n${el.textContent}`.slice(0, 6000);
}

export function toast(text) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text; $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
