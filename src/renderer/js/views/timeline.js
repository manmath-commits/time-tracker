// Today's timeline: green = tracked, blank = not tracked.
import { RULES } from '../config.js';
import { info, today, manualToday } from '../state.js';
import { pad, clock, dur, midnight, hhmm } from '../lib/time.js';
import { segs } from '../lib/records.js';
import { esc } from '../lib/html.js';
import { $ } from '../ui.js';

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
  if (!list.length && !manual.length) { $('timeline').innerHTML = '<div class="empty">Nothing tracked yet today. Press play to begin.</div>'; return; }

  let lo = 8 * 60, hi = 20 * 60;
  all.concat(pending).forEach((g) => { lo = Math.min(lo, Math.floor(g.a / 60) * 60); hi = Math.max(hi, Math.ceil(g.b / 60) * 60); });
  hi = Math.min(24 * 60, Math.max(hi, Math.ceil(nowMin / 60) * 60)); lo = Math.max(0, lo);
  const pct = (m) => ((m - lo) / (hi - lo)) * 100;
  const room = Math.max(4, Math.floor(($('timeline').clientWidth || window.innerWidth) / 36));
  const step = Math.max(1, Math.ceil((hi - lo) / 60 / room));
  const hours = []; for (let h = lo; h <= hi; h += 60) hours.push(h);
  const ws = hhmm(RULES.workStart), we = hhmm(RULES.workEnd);

  const grid = hours.map((h) => `<i class="tl__grid" style="left:${pct(h)}%"></i>`).join('');
  const work = `<i class="tl__work" style="left:${pct(ws)}%;width:${pct(we) - pct(ws)}%"></i>`;
  const now = `<i class="tl__now" style="left:${pct(nowMin)}%"></i>`;
  const block = (g, cls, note) => {
    const { task, project } = info(g.taskId);
    return `<div class="tl__block${cls}" style="left:${pct(g.a)}%;width:${pct(g.b) - pct(g.a)}%" data-t="${esc(task.name)}" data-s="${esc(project.name)} · ${clock(mid + g.a * 60000)}–${clock(mid + g.b * 60000)} · ${dur(g.b - g.a)}${note}" data-x="${pct((g.a + g.b) / 2)}"></div>`;
  };
  const blocks = all.map((g) => (g.status === 'approved' ? block(g, ' manual', ' · manual, approved') : block(g, '', ' · tracker'))).join('')
    + pending.map((g) => block(g, ' pending', ' · manual, pending approval')).join('');

  // not tracked = working hours so far, minus tracked and pending time inside them
  const limit = Math.min(we, nowMin);
  const trackedIn = all.concat(pending).reduce((x, g) => x + Math.max(0, Math.min(g.b, limit) - Math.max(g.a, ws)), 0);
  const notTracked = Math.max(0, limit - ws - trackedIn);

  $('timeline').innerHTML = `
    <div class="tl" id="tl">
      <div class="tl__axis">${hours.filter((_, i) => i % step === 0).map((h) => `<span style="left:${pct(h)}%">${pad(h / 60)}</span>`).join('')}</div>
      <div class="tl__row"><div style="position:relative;flex:1"><div class="tl__lane big">${grid}${work}${blocks}${now}</div></div></div>
    </div>
    <div class="legend"><span><i class="trk"></i>Tracked</span><span><i class="man"></i>Manual (approved)</span><span><i class="pend"></i>Requested (not approved)</span><span><i class="blank"></i>Not tracked</span><span class="muted">Working hours ${RULES.workStart}–${RULES.workEnd}</span></div>
    <div class="stats">
      <div><span class="eyebrow">Tracked</span><b>${dur(total)}</b></div>
      <div><span class="eyebrow">Pending approval</span><b>${dur(pendingTotal)}</b></div>
      <div class="red"><span class="eyebrow">Not tracked</span><b>${dur(notTracked)}</b></div>
    </div>`;
}

// the thin strip under "Today"
function renderDayLane(all, pending, nowMin) {
  let lo = Math.min(hhmm(RULES.workStart), nowMin), hi = Math.max(hhmm(RULES.workEnd), nowMin);
  all.concat(pending).forEach((g) => { lo = Math.min(lo, g.a); hi = Math.max(hi, g.b); });
  const pct = (m) => ((m - lo) / (hi - lo)) * 100;
  const bar = (g, cls) => `<i class="tl__block${cls}" style="left:${pct(g.a)}%;width:${pct(g.b) - pct(g.a)}%"></i>`;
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
