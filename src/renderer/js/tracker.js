// The timer: start, stop, idle pause, screenshots and the clock that drives them.
import { RULES, SESSION_MS } from './config.js';
import { me, session, S, save, today, info, timer, app } from './state.js';
import { dur } from './lib/time.js';
import { trackedMs } from './lib/records.js';
import { writeJson } from './store.js';
import { $, log, toast } from './ui.js';
import { syncIfDue } from './sync.js';
import { renderRun, renderTimer } from './views/card.js';
import { renderPicker } from './views/picker.js';
import { renderTimeline } from './views/timeline.js';
import { renderChecks, clearNextShot, renderWin, renderShot } from './views/status.js';

const api = window.api;
let lastTick = Date.now(), idleSince = 0;

const redraw = () => { renderRun(); renderTimeline(); };

async function shot() {
  const { task, project } = info(S.selected);
  const r = await api.screenshot(`${project.name} ${task.name}`);
  renderShot(r);
  if (r.ok && timer.cur) timer.cur.shots.push(Date.now());
  log(r.ok ? `screenshot OK (${r.method || 'electron'}, ${r.files.map((f) => f.kb + 'KB').join('+')})` : `screenshot FAILED: ${r.error}`);
}

function start() {
  if (app.leaving) return;
  const now = Date.now();
  timer.cur = { id: 's' + now, taskId: S.selected, start: now, end: now, idle: [], shots: [] };
  today().push(timer.cur); timer.run = 'tracking'; timer.lastShotAt = 0; lastTick = now;
  log(`START · ${info(S.selected).task.name}`); save(); redraw();
}

export function stop() {
  const mins = timer.cur ? trackedMs(timer.cur) / 60000 : 0;
  timer.run = 'stopped'; if (timer.cur) timer.cur.end = Date.now();
  clearNextShot(); renderWin(null);
  log(`STOP · +${dur(mins)}`); toast(`Saved ${dur(mins)} to ${info(timer.cur ? timer.cur.taskId : S.selected).task.name}`);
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
      timer.run = 'tracking'; log('click on pause · timer resumed'); redraw();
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
  if (timer.run === 'stopped') return;
  const cur = timer.cur;

  // computer slept or app was suspended: do not count that time
  if (gap > 15000 && idle.s * 1000 < gap - 2000) cur.idle.push({ start: now - gap, end: now });

  const isIdle = idle.s >= RULES.idleSec;
  if (isIdle && timer.run === 'tracking') {
    idleSince = Math.max(cur.start, now - idle.s * 1000);
    timer.run = 'idle'; cur.idle.push({ start: idleSince, end: now }); log(`idle (${idle.s}s) · timer paused`); redraw();
  } else if (timer.run === 'idle') {
    // Moving the mouse is not enough: resume only after a click or key press since idle began.
    // If click detection is unavailable (or has never reported anything), fall back to any input.
    let resume = !isIdle;
    if (resume) {
      const click = await api.lastClick();
      if (timer.run !== 'idle' || timer.cur !== cur) return; // stopped or resumed while waiting
      if (click.alive && click.t < idleSince) resume = false;
    }
    if (resume) { timer.run = 'tracking'; log('click / key press · timer resumed'); redraw(); }
    else cur.idle[cur.idle.length - 1].end = now;
  }
  cur.end = now;
  renderTimer();

  if (timer.run === 'tracking' && now - timer.lastShotAt >= RULES.everySec * 1000) { timer.lastShotAt = now; shot(); }
}

// The active window is read only while the timer is running.
let lastWinKey = '';
async function readWindow() {
  if (timer.run !== 'tracking') return;
  const win = await api.activeWindow();
  if (timer.run !== 'tracking') return;
  renderWin(win);
  if (win && win.ok) { const k = `${win.app}|${win.title}`; if (k !== lastWinKey) { lastWinKey = k; log(`window → ${win.app} — ${win.title}`); } }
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
