// The timer: start, stop, idle pause, screenshots and the clock that drives them.
import { RULES, SESSION_MS } from './config.js';
import { me, session, S, save, today, info, timer, app, ALL } from './state.js';
import { dur, dayKey } from './lib/time.js';
import { trackedMs, nextMidnight, splitAtMidnight, lastTaskId } from './lib/records.js';
import { writeJson } from './store.js';
import { $, toast } from './ui.js';
import { syncIfDue } from './sync.js';
import { renderRun, renderTimer } from './views/card.js';
import { renderPicker } from './views/picker.js';
import { renderTimeline } from './views/timeline.js';
import { renderChecks, clearNextShot, renderWin, renderShot } from './views/status.js';

const api = window.api;
let lastTick = Date.now(), idleSince = 0, shownDay = dayKey();

const redraw = () => { renderRun(); renderTimeline(); };

// move whatever ran past midnight into the new day's records
function rollOver() {
  let moved = false;
  for (let rest; (rest = splitAtMidnight(timer.cur)); moved = true) {
    timer.carried += trackedMs(timer.cur);
    const key = dayKey(new Date(rest.start));
    (S.days[key] = S.days[key] || []).push(rest);
    timer.cur = rest;
  }
  return moved;
}

async function shot() {
  const { task, project } = info(S.selected);
  const r = await api.screenshot(`${project.name} ${task.name}`);
  renderShot(r);
  if (r.ok && timer.cur) timer.cur.shots.push(Date.now());
}

function start() {
  if (app.leaving) return;
  const now = Date.now();
  timer.cur = { id: 's' + now, taskId: S.selected, start: now, end: now, idle: [], shots: [] };
  today().push(timer.cur); timer.run = 'tracking'; timer.carried = 0; timer.lastShotAt = 0; lastTick = now;
  save(); redraw();
}

// When the computer starts the app (not the user), carry on with the task worked on last.
// It runs once per run, only for a signed-in user who has not turned it off.
export async function autoStart() {
  const { atLogin } = await api.launchInfo();
  if (!atLogin || S.autoTimer === false || timer.run !== 'stopped' || app.leaving) return;
  const id = lastTaskId(S.days) || S.selected;
  if (!ALL.some((x) => x.task.id === id)) return; // that task is no longer assigned
  S.selected = id;
  start();
  const { task, project } = info(id);
  toast(`Timer started on ${task.name}`);
  new Notification('Timer started', { body: `${task.name} · ${project.name}. Press stop if you are not working yet.` });
  api.minimize();
}

export function stop() {
  timer.cur.end = Date.now();
  rollOver();
  const mins = (timer.carried + trackedMs(timer.cur)) / 60000;
  timer.run = 'stopped';
  clearNextShot(); renderWin(null);
  toast(`Saved ${dur(mins)} to ${info(timer.cur.taskId).task.name}`);
  save(); redraw();
}

// Clicking the amber pause button resumes. It never stops the timer.
function bindButton() {
  const button = $('startStop');
  let pressedWhileIdle = false;
  const notePress = () => { pressedWhileIdle = timer.run === 'idle'; };
  button.addEventListener('pointerdown', notePress);
  button.addEventListener('keydown', notePress);
  button.onclick = () => {
    const wasIdle = pressedWhileIdle || timer.run === 'idle';
    pressedWhileIdle = false;
    if (timer.run === 'stopped') return start();
    if (!wasIdle) return stop();
    if (timer.run === 'idle') {
      timer.cur.idle[timer.cur.idle.length - 1].end = timer.cur.end = Date.now();
      timer.run = 'tracking'; redraw();
    }
  };
}

// 1-second heartbeat
async function tick(onSessionExpired) {
  const now = Date.now(), gap = now - lastTick; lastTick = now;
  const idle = await api.idle(); renderChecks(idle);
  if (app.leaving) return;
  syncIfDue(now);
  // 8 hours without keyboard or mouse input ends the session
  if (now - session.at > SESSION_MS) { onSessionExpired(); return; }
  const lastInput = now - idle.s * 1000;
  if (lastInput - session.at > 30000) { session.at = lastInput; writeJson('tt-session', session); }
  // a new day starts its totals at zero, also when the timer is not running
  const newDay = shownDay !== dayKey();
  shownDay = dayKey();
  if (timer.run === 'stopped') { if (newDay) redraw(); return; }
  const cur = timer.cur;

  // computer slept or app was suspended: do not count that time
  if (gap > 15000 && idle.s * 1000 < gap - 2000) cur.idle.push({ start: now - gap, end: now });

  const isIdle = idle.s >= RULES.idleSec;
  if (isIdle && timer.run === 'tracking') {
    idleSince = Math.max(cur.start, now - idle.s * 1000);
    timer.run = 'idle'; cur.idle.push({ start: idleSince, end: now }); redraw();
  } else if (timer.run === 'idle') {
    // Moving the mouse is not enough: resume only after a click or key press since idle began.
    // If click detection is unavailable (or has never reported anything), fall back to any input.
    let resume = !isIdle;
    if (resume) {
      const click = await api.lastClick();
      if (timer.run !== 'idle' || timer.cur !== cur) return; // stopped or resumed while waiting
      if (click.alive && click.t < idleSince) resume = false;
    }
    if (resume) { timer.run = 'tracking'; redraw(); }
    else cur.idle[cur.idle.length - 1].end = now;
  }
  cur.end = now;
  // With no input since before midnight, wait for the idle pause first, so that
  // the idle minutes before midnight are not counted for the old day.
  const due = timer.run === 'idle' || lastInput >= nextMidnight(cur.start);
  if (due && rollOver()) { save(); redraw(); } else renderTimer();

  if (timer.run === 'tracking' && now - timer.lastShotAt >= RULES.everySec * 1000) { timer.lastShotAt = now; shot(); }
}

// The active window is read only while the timer is running.
async function readWindow() {
  if (timer.run !== 'tracking') return;
  const win = await api.activeWindow();
  if (timer.run !== 'tracking') return;
  renderWin(win);
}

export function startTracker({ onSessionExpired }) {
  bindButton();
  if (!me) return;
  // a slow system call must not let two ticks run at once
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await tick(onSessionExpired); } finally { busy = false; }
  }, 1000);
  setInterval(() => { if (timer.run !== 'stopped') { save(); renderTimeline(); renderPicker(); } }, 5000);
  setInterval(readWindow, 2000);
}
