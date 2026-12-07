export const pad = (n) => String(n).padStart(2, '0');
export const fmtHms = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
export const clock = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dur = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${pad(m)}m` : `${m}m`; };
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const midnight = (now = Date.now()) => new Date(now).setHours(0, 0, 0, 0);
export const hhmm = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// minutes after midnight as HH:MM
export const minToClock = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
