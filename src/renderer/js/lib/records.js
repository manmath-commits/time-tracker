// Rules about recorded time. No screen or storage access here, so it can be tested on its own.
// A tracked session: { id, taskId, start, end, idle: [{ start, end }], shots: [] }
// A manual entry:    { id, taskId, start, end, reason, status }
import { midnight, dayKey } from './time.js';

export const idleMs = (s) => s.idle.reduce((a, i) => a + (i.end - i.start), 0);
export const trackedMs = (s) => Math.max(0, s.end - s.start - idleMs(s));

// tracked intervals of a session: the session minus its idle spans
export function segs(s) {
  const out = []; let c = s.start;
  [...s.idle].sort((a, b) => a.start - b.start).forEach((i) => { if (i.start > c) out.push([c, i.start]); c = Math.max(c, i.end); });
  if (s.end > c) out.push([c, s.end]);
  return out;
}

// the first midnight after a moment
export const nextMidnight = (ms) => new Date(ms).setHours(24, 0, 0, 0);

// Records are filed by day. If a session runs past midnight, this ends it there and
// returns the remainder as a new session; otherwise it returns null.
export function splitAtMidnight(s) {
  const cut = nextMidnight(s.start);
  if (s.end <= cut) return null;
  const rest = {
    id: 's' + cut, taskId: s.taskId, start: cut, end: s.end,
    idle: s.idle.filter((i) => i.end > cut).map((i) => ({ start: Math.max(i.start, cut), end: i.end })),
    shots: s.shots.filter((t) => t >= cut),
  };
  s.idle = s.idle.filter((i) => i.start < cut).map((i) => ({ start: i.start, end: Math.min(i.end, cut) }));
  s.shots = s.shots.filter((t) => t < cut);
  s.end = cut;
  return rest;
}

// Checks a manual time request. Returns { error } or { start, end, reason, minutes }.
export function validateManual({ date, from, to, reason }, { days, manual, now = Date.now() }) {
  if (!date || !from || !to) return { error: 'Choose a date, a start time and an end time.' };
  const start = new Date(`${date}T${from}:00`).getTime(), end = new Date(`${date}T${to}:00`).getTime();
  if (end <= start) return { error: 'End time must be after start time.' };
  if (end > now) return { error: 'You cannot add time in the future.' };
  const hits = (a, b) => start < b && end > a;
  if (Object.values(days).flat().some((s) => segs(s).some(([a, b]) => hits(a, b)))) return { error: 'This overlaps time that was already tracked.' };
  if (manual.some((m) => m.status !== 'rejected' && hits(m.start, m.end))) return { error: 'This overlaps another manual entry.' };
  const minutes = (end - start) / 60000;
  const text = String(reason || '').trim();
  if (!text) return { error: 'Add a reason so it can be reviewed.', minutes };
  return { start, end, reason: text, minutes };
}

// Gaps of 5 minutes or more between first and last. `busy` is [{ a, b }] in minutes, sorted by a.
export function freeSlots(busy, first, last) {
  const free = []; let at = first;
  busy.forEach((e) => { if (e.a - at >= 5 && at < last) free.push([at, Math.min(e.a, last)]); at = Math.max(at, e.b); });
  if (last - at >= 5) free.push([at, last]);
  return free;
}

// Everything worked on one task on one day: all its sessions plus approved manual time.
// The task of the most recent session in the records, or null when there is none.
export function lastTaskId(days) {
  let best = null;
  for (const list of Object.values(days || {})) for (const s of list) if (!best || s.end > best.end) best = s;
  return best ? best.taskId : null;
}

export function taskMsOn(days, manual, taskId, key) {
  const tracked = (days[key] || []).filter((s) => s.taskId === taskId).reduce((a, s) => a + trackedMs(s), 0);
  const approved = manual.filter((m) => m.taskId === taskId && m.status === 'approved' && dayKey(new Date(m.start)) === key)
    .reduce((a, m) => a + (m.end - m.start), 0);
  return tracked + approved;
}

// Tracked plus approved manual minutes for each day of the week, Monday first.
export function weekTotals(days, manual, now = Date.now()) {
  const monday = new Date(midnight(now));
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + i);
    const key = dayKey(date);
    const tracked = (days[key] || []).reduce((a, s) => a + trackedMs(s), 0);
    const approved = manual.filter((m) => m.status === 'approved' && dayKey(new Date(m.start)) === key)
      .reduce((a, m) => a + (m.end - m.start), 0);
    return { key, date: date.getTime(), minutes: (tracked + approved) / 60000 };
  });
}
