// Manual time: the list of requests and the "Add missed time" form.
import { ASSIGNED } from '../data/sample.js';
import { RULES, STATUS } from '../config.js';
import { S, save, info, autoApprove } from '../state.js';
import { clock, dur, dayKey, midnight, hhmm, minToClock } from '../lib/time.js';
import { segs, validateManual, freeSlots } from '../lib/records.js';
import { esc } from '../lib/html.js';
import { $, log, toast } from '../ui.js';
import { renderTimeline } from './timeline.js';
import { renderPicker } from './picker.js';

const dateLabel = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const earliest = () => midnight() - RULES.manualDays * 86400000;

export function renderManual() {
  const waiting = S.manual.filter((m) => m.status === 'pending').length;
  $('pendingCount').hidden = !waiting; $('pendingCount').textContent = waiting;
  const rows = [...S.manual].sort((a, b) => b.start - a.start).slice(0, 20);
  $('manualList').innerHTML = rows.length ? rows.map((m) => {
    const { task, project } = info(m.taskId);
    return `<div class="entry">
      <div class="entry__main"><b>${esc(task.name)}</b> <span class="muted small">${esc(project.name)}</span>
        <div class="mono small">${dateLabel(m.start)} · ${clock(m.start)}–${clock(m.end)} · ${dur((m.end - m.start) / 60000)}</div>
        <div class="small muted">${esc(m.reason)}</div></div>
      <div class="entry__side"><span class="tag ${esc(m.status)}">${m.auto ? 'Approved · automatically (HR)' : esc(STATUS[m.status] || m.status)}</span>
        ${m.status === 'pending' ? `<button class="btn btn--sm btn--ghost" data-withdraw="${esc(m.id)}">Withdraw</button>` : ''}</div>
    </div>`;
  }).join('') : '<div class="empty">Missed some hours? Add them here and they go for HR approval.</div>';
}

// shows the duration or what is wrong, and returns the check result
function checkForm(showError) {
  const input = { date: $('mDate').value, from: $('mFrom').value, to: $('mTo').value, reason: $('mReason').value };
  const r = validateManual(input, { days: S.days, manual: S.manual, manualDays: RULES.manualDays });
  const el = $('mInfo');
  const filled = input.from && input.to;
  el.textContent = r.error && (showError || filled) ? r.error : r.minutes ? `Duration ${dur(r.minutes)}` : '';
  el.style.color = r.error ? 'var(--red-deep)' : 'var(--ink-2)';
  return r;
}

// What is already on the chosen day, plus the not tracked slots the user can click to fill the form.
function renderSlots() {
  const date = $('mDate').value, box = $('mSlots');
  const dayStart = date ? new Date(`${date}T00:00:00`).getTime() : NaN;
  box.hidden = !(date && dayStart <= midnight() && dayStart >= earliest());
  if (box.hidden) return;
  // whole minutes, rounded outwards so a suggested slot never overlaps recorded time
  const span = (a, b, extra) => ({ a: Math.max(0, Math.floor((a - dayStart) / 60000)), b: Math.min(1440, Math.ceil((b - dayStart) / 60000)), ...extra });
  const onDay = (s) => s.b > 0 && s.a < 1440 && s.b > s.a;
  const list = Object.values(S.days).flat().flatMap((s) => segs(s).map(([a, b]) => span(a, b, { cls: '', taskId: s.taskId })))
    .concat(S.manual.filter((m) => m.status !== 'rejected').map((m) => span(m.start, m.end, { cls: m.status === 'approved' ? ' manual' : ' pending', taskId: m.taskId })))
    .filter(onDay).sort((x, y) => x.a - y.a);
  const isToday = dayStart === midnight(), nowMin = Math.floor((Date.now() - dayStart) / 60000);
  const first = Math.min(hhmm(RULES.workStart), ...list.map((e) => e.a));
  const last = Math.min(Math.max(hhmm(RULES.workEnd), ...list.map((e) => e.b)), isToday ? nowMin : 1439);
  const free = freeSlots(list, first, last);

  const hh = minToClock;
  const lo = Math.floor(Math.min(8 * 60, first) / 60) * 60, hi = Math.min(1440, Math.ceil(Math.max(20 * 60, ...list.map((e) => e.b)) / 60) * 60);
  const pct = (m) => ((m - lo) / (hi - lo)) * 100;
  const manual = list.filter((e) => e.cls);
  const chosen = (a, b) => $('mFrom').value === hh(a) && $('mTo').value === hh(b);
  box.innerHTML = `
    <div class="slots__scale mono"><span>${hh(lo)}</span><span>${hh(hi)}</span></div>
    <div class="tl__lane slots__lane">${list.map((e) => `<i class="tl__block${e.cls}" style="left:${pct(e.a)}%;width:${pct(e.b) - pct(e.a)}%" title="${hh(e.a)}–${hh(e.b)} · ${esc(info(e.taskId).task.name)}"></i>`).join('')}</div>
    <div class="legend"><span><i class="trk"></i>Tracked</span><span><i class="man"></i>Manual (approved)</span><span><i class="pend"></i>Requested</span><span><i class="blank"></i>Not tracked</span></div>
    <span class="eyebrow">Not tracked slots · click to fill</span>
    <div class="slots__list">${free.length ? free.map(([a, b]) => `<button type="button" class="slot${chosen(a, b) ? ' on' : ''}" data-from="${hh(a)}" data-to="${hh(b)}">${hh(a)}–${hh(b)} <small>${dur(b - a)}</small></button>`).join('') : '<span class="small muted">No free slot on this day.</span>'}</div>
    ${manual.length ? `<span class="eyebrow">Manual time on this day</span>${manual.map((e) => `<div class="small"><span class="mono">${hh(e.a)}–${hh(e.b)}</span> · ${esc(info(e.taskId).task.name)} · ${e.cls === ' manual' ? 'Approved' : 'Not approved yet'}</div>`).join('')}` : ''}`;
}

const closeForm = () => { $('manualModal').hidden = true; };

function openForm() {
  $('manualForm').reset();
  $('mTask').innerHTML = ASSIGNED.map((p) => `<optgroup label="${esc(p.name)}">${p.tasks.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
  $('mTask').value = S.selected;
  $('mDate').value = dayKey(); $('mDate').max = dayKey(); $('mDate').min = dayKey(new Date(earliest()));
  $('mInfo').textContent = ''; $('manualModal').hidden = false;
  const hr = autoApprove();
  $('mNote').textContent = hr ? 'As HR, your time is approved automatically. Test build: it is saved on this computer only.' : 'The time counts only after HR approves it. Test build: requests are saved on this computer and are not sent to HR yet.';
  $('mSubmit').textContent = hr ? 'Add time' : 'Submit for approval';
  renderSlots(); $('mFrom').focus();
}

function submit(e) {
  e.preventDefault();
  const r = checkForm(true); if (r.error) return;
  const decision = autoApprove() ? { status: 'approved', auto: true } : { status: 'pending' };
  S.manual.push({ id: 'm' + Date.now(), taskId: $('mTask').value, start: r.start, end: r.end, reason: r.reason, ...decision });
  save(); closeForm(); renderManual(); renderTimeline(); renderPicker();
  const auto = decision.status === 'approved';
  log(`manual entry · ${dur(r.minutes)} · ${auto ? 'auto-approved (HR)' : 'pending approval'}`);
  toast(auto ? `${dur(r.minutes)} added and approved` : `${dur(r.minutes)} submitted for HR approval`);
}

export function bindManual() {
  $('manualOpen').onclick = openForm;
  $('manualClose').onclick = closeForm;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeForm(); });
  $('manualForm').addEventListener('input', () => { checkForm(false); renderSlots(); });
  $('manualForm').addEventListener('submit', submit);
  $('mSlots').addEventListener('click', (e) => {
    const slot = e.target.closest('.slot'); if (!slot) return;
    $('mFrom').value = slot.dataset.from; $('mTo').value = slot.dataset.to; checkForm(false); renderSlots();
  });
  $('manualList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-withdraw]'); if (!b || !confirm('Withdraw this entry?')) return;
    S.manual = S.manual.filter((m) => m.id !== b.dataset.withdraw); save(); renderManual(); renderTimeline(); renderPicker();
  });
}
