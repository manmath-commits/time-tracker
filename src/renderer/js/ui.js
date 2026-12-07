// Small helpers used by every screen.
export const $ = (id) => document.getElementById(id);

export function toast(text) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text; $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
