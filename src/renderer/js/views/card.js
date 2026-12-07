// The timer card. The round button's colour and icon are the status.
import { S, info, timer } from '../state.js';
import { fmtHms } from '../lib/time.js';
import { trackedMs } from '../lib/records.js';
import { updateIdleNotice } from '../notifications.js';
import { renderPicker } from './picker.js';
import { $ } from '../ui.js';

export function renderRun() {
  const running = timer.run !== 'stopped';
  const button = $('startStop');
  $('card').dataset.run = timer.run;
  // the button's name says the same as its colour, for screen readers
  const label = timer.run === 'stopped' ? 'Start timer' : timer.run === 'tracking' ? 'Stop timer' : 'Paused. Click or press any key to resume';
  button.title = label; button.setAttribute('aria-label', label);
  const sel = info(S.selected);
  $('card').style.setProperty('--project', sel.project.color || 'var(--ink-3)');
  $('project').textContent = sel.project.name; $('project').title = sel.project.name;
  $('task').textContent = sel.task.name; $('task').title = sel.task.name;
  $('pickHint').textContent = running ? 'Stop the timer to switch task' : 'Pick a task, then press play';
  renderTimer(); renderPicker(); updateIdleNotice();
}

export function renderTimer() {
  const secs = timer.cur ? Math.floor((timer.carried + trackedMs(timer.cur)) / 1000) : 0;
  const full = fmtHms(secs);
  $('timerHm').textContent = full.slice(0, -3);
  $('timerS').textContent = full.slice(-2);
  $('timer').setAttribute('aria-label', full);
  document.title = timer.run === 'stopped' ? 'TE Work Tracker' : `${full} · ${info(S.selected).task.name}`;
}
