// Who is signed in, their saved records and the live timer.
import { ACCOUNTS, ASSIGNED } from './data/sample.js';
import { SESSION_MS } from './config.js';
import { dayKey } from './lib/time.js';
import { readJson, writeJson, readRaw, writeRaw } from './store.js';
import { toast } from './ui.js';

const saved = readJson('tt-session');
export const session = saved && Date.now() - saved.at <= SESSION_MS ? saved : null;
export const me = (session && ACCOUNTS.find((a) => a.email === session.email)) || null;
export const autoApprove = () => !!me && me.role === 'hr';

export const ALL = ASSIGNED.flatMap((p) => p.tasks.map((t) => ({ task: t, project: p })));
// time on a task that is no longer assigned is kept, under a neutral label
export const info = (taskId) => ALL.find((x) => x.task.id === taskId) || { task: { id: taskId, name: 'Removed task' }, project: { name: 'No longer assigned' } };

// each account keeps its own records; the employee account keeps what was saved before sign-in existed
const STORE = !me || me.role === 'employee' ? 'tt3' : `tt3:${me.email}`;

function load() {
  const data = me && readJson(STORE);
  if (data && data.days) return data;
  // never overwrite records that cannot be read: keep a copy first
  const raw = me && readRaw(STORE);
  if (raw) writeRaw(`${STORE}.unreadable`, raw);
  return { selected: ALL[0].task.id, days: {} };
}

export const S = load();
if (!ALL.some((x) => x.task.id === S.selected)) S.selected = ALL[0].task.id;
S.manual = S.manual || [];

let saveFailed = false;
export function save() {
  if (!me) return;
  const ok = writeJson(STORE, S);
  if (!ok && !saveFailed) toast('Could not save on this computer. Check the free disk space.');
  saveFailed = !ok;
}

export const today = () => (S.days[dayKey()] = S.days[dayKey()] || []);
export const manualToday = () => S.manual.filter((m) => dayKey(new Date(m.start)) === dayKey() && m.status !== 'rejected');

// run: 'stopped' | 'tracking' | 'idle'. cur: the session being recorded, or the one just stopped.
// carried: time this run already filed under earlier days, so the clock does not restart at midnight.
export const timer = { run: 'stopped', cur: null, carried: 0, lastShotAt: 0 };
// set while logging out, so nothing new starts
export const app = { leaving: false };
