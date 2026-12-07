// Today: totals and a timeline. Blocks take their project's colour, blank = not tracked.
import { RULES } from '../config.js';
import { info, today, manualToday } from '../state.js';
import { pad, clock, dur, midnight, hhmm } from '../lib/time.js';
import { segs } from '../lib/records.js';
import { esc } from '../lib/html.js';
import { $ } from '../ui.js';
import { renderWeek } from './week.js';

const colour = (taskId) => info(taskId).project.color || 'var(--ink-3)';
// "2h 05m" with the units set smaller than the numbers
const bigDur = (min) => dur(min).replace(/[hm]/g, '<i>$&</i>');

export function renderTimeline() {
  const list = today();
  const mid = midnight(), nowMin = (Date.now() - mid) / 60000;
  const toMin = (ms) => (ms - mid) / 60000;
  const manual = manualToday().map((m) => ({ a: toMin(m.start), b: toMin(m.end), taskId: m.taskId, status: m.status }));
  // approved manual time counts as tracked; pending time is shown but not counted
  const all = list.flatMap((s) => segs(s).map(([a, b]) => ({ a: toMin(a), b: toMin(b), taskId: s.taskId })))
    .concat(manual.filter((m) => m.status === 'approved'));
  const pending = manual.filter((m) => m.status === 'pending');
  const total = all.reduce((x, g) => x + (g.b - g.a), 0);
  const pendingTotal = pending.reduce((x, g) => x + (g.b - g.a), 0);
  $('todayTotal').textContent = dur(total);
  renderDayLane(all, pending, nowMin);
  renderWeek();
  $('pageDate').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const ws = hhmm(RULES.workStart), we = hhmm(RULES.workEnd);
  let lo = ws, hi = we;
  all.concat(pending).forEach((g) => { lo = Math.min(lo, Math.floor(g.a / 60) * 60); hi = Math.max(hi, Math.ceil(g.b / 60) * 60); });
  const pct = (m) => ((m - lo) / (hi - lo)) * 100;
  const room = Math.max(3, Math.floor(($('timeline').clientWidth || window.innerWidth) / 56));
  const step = Math.max(1, Math.ceil((hi - lo) / 60 / room));
  const hours = []; for (let h = lo; h <= hi; h += 60 * step) hours.push(h);

  const block = (g, cls, note) => {
    const { task, project } = info(g.taskId);
    const fill = cls === ' pending' ? '' : `;background-color:${esc(colour(g.taskId))}`;
    return `<div class="tl__block${cls}" style="left:${pct(g.a)}%;width:${pct(g.b) - pct(g.a)}%${fill}" data-t="${esc(task.name)}" data-s="${esc(project.name)} · ${clock(mid + g.a * 60000)}–${clock(mid + g.b * 60000)} · ${dur(g.b - g.a)}${note}" data-x="${pct((g.a + g.b) / 2)}"></div>`;
  };
  const blocks = all.map((g) => (g.status === 'approved' ? block(g, ' manual', ' · manual, approved') : block(g, '', ' · tracker'))).join('')
    + pending.map((g) => block(g, ' pending', ' · manual, pending approval')).join('');

  // not tracked = working hours so far, minus tracked and pending time inside them
  const limit = Math.min(we, nowMin);
  const trackedIn = all.concat(pending).reduce((x, g) => x + Math.max(0, Math.min(g.b, limit) - Math.max(g.a, ws)), 0);
  const notTracked = Math.max(0, limit - ws - trackedIn);
  const started = all.length ? clock(mid + Math.min(...all.map((g) => g.a)) * 60000) : '–';

  const projects = [...new Map(all.map((g) => [info(g.taskId).project.name, colour(g.taskId)]))];
  const legend = projects.map(([name, c]) => `<span><i style="background:${esc(c)}"></i>${esc(name)}</span>`).join('')
    + (all.some((g) => g.status === 'approved') ? '<span><i class="man"></i>Striped: manual, approved</span>' : '')
    + (pending.length ? '<span><i class="pend"></i>Requested, not approved</span>' : '');

  $('timeline').innerHTML = `
    <div class="sum">
      <div><span class="label">Tracked today</span><b class="sum__total">${bigDur(total)}</b></div>
      <div class="stats">
        <div><span class="label">Started</span><b>${started}</b></div>
        <div><span class="label">Pending</span><b>${dur(pendingTotal)}</b></div>
        <div><span class="label">Not tracked</span><b>${dur(notTracked)}</b></div>
      </div>
    </div>
    <div class="tl" id="tl">
      <div class="tl__row"><div style="position:relative;flex:1"><div class="tl__lane big">${blocks}</div></div></div>
      <div class="tl__axis">${hours.map((h) => `<span style="left:${pct(h)}%;transform:translateX(-${pct(h)}%)">${pad(h / 60)}:00</span>`).join('')}</div>
    </div>
    <div class="legend">${legend || '<span class="muted">Nothing tracked yet today. Press play to begin.</span>'}</div>`;
}

// the thin strip under "Today"
function renderDayLane(all, pending, nowMin) {
  let lo = Math.min(hhmm(RULES.workStart), nowMin), hi = Math.max(hhmm(RULES.workEnd), nowMin);
  all.concat(pending).forEach((g) => { lo = Math.min(lo, g.a); hi = Math.max(hi, g.b); });
  const pct = (m) => ((m - lo) / (hi - lo)) * 100;
  const bar = (g, cls) => `<i class="tl__block${cls}" style="left:${pct(g.a)}%;width:${pct(g.b) - pct(g.a)}%${cls === ' pending' ? '' : `;background-color:${esc(colour(g.taskId))}`}"></i>`;
  $('dayLane').innerHTML = all.map((g) => bar(g, g.status === 'approved' ? ' manual' : '')).join('')
    + pending.map((g) => bar(g, ' pending')).join('') + `<i class="tl__now" style="left:${pct(nowMin)}%"></i>`;
}

export function bindTooltip() {
  const clear = (root) => root.querySelectorAll('.tl__tip').forEach((n) => n.remove());
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[data-t]'); const root = $('tl'); if (!root) return;
    clear(root);
    if (!el || !root.contains(el)) return;
    const tip = document.createElement('div'); tip.className = 'tl__tip';
    tip.style.left = `clamp(110px, ${Number(el.dataset.x)}%, calc(100% - 110px))`;
    // textContent, not innerHTML: dataset values come back unescaped
    const title = document.createElement('b'); title.textContent = el.dataset.t;
    const detail = document.createElement('span'); detail.textContent = el.dataset.s;
    tip.append(title, detail);
    el.closest('.tl__lane').parentElement.appendChild(tip);
  });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-t]')) clear(document); });
}
