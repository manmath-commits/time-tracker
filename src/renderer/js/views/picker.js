// Assigned tasks grouped by project.
import { ASSIGNED } from '../data/sample.js';
import { S, save, today, manualToday, timer } from '../state.js';
import { dur } from '../lib/time.js';
import { trackedMs } from '../lib/records.js';
import { esc } from '../lib/html.js';
import { $ } from '../ui.js';

const minutesToday = (taskId) => today().filter((s) => s.taskId === taskId).reduce((a, s) => a + trackedMs(s) / 60000, 0)
  + manualToday().filter((m) => m.taskId === taskId && m.status === 'approved').reduce((a, m) => a + (m.end - m.start) / 60000, 0);

export function renderPicker() {
  const running = timer.run !== 'stopped';
  // each project opens and closes on its own; at first only the one holding the selected task is open
  S.open = S.open || {};
  delete S.collapsed;
  $('picker').innerHTML = ASSIGNED.map((p) => {
    const hasSel = p.tasks.some((t) => t.id === S.selected);
    if (S.open[p.id] === undefined) S.open[p.id] = hasSel;
    const open = S.open[p.id];
    const total = p.tasks.reduce((a, t) => a + minutesToday(t.id), 0);
    return `
    <button class="grp${hasSel && !open ? ' has-sel' : ''}" data-grp="${esc(p.id)}" aria-expanded="${open}">
      <span class="chev" aria-hidden="true"></span>
      <i class="swatch" style="background:${esc(p.color)}"></i>
      <b class="grp__name">${esc(p.name)}</b>
      <span class="grp__n">${p.isDefault ? 'Default' : ''}</span>
      <span class="grp__t">${dur(total)}</span>
    </button>
    ${open ? p.tasks.map((t) => {
      const mins = minutesToday(t.id);
      return `
      <button class="pick${t.id === S.selected ? ' on' : ''}" role="radio" aria-checked="${t.id === S.selected}" data-id="${esc(t.id)}" ${running && t.id !== S.selected ? 'disabled' : ''}>
        <b>${esc(t.name)}</b><span class="pick__t">${dur(mins)}</span>
      </button>`;
    }).join('') : ''}`;
  }).join('');
}

export function bindPicker(onSelect) {
  $('picker').addEventListener('click', (e) => {
    const group = e.target.closest('.grp');
    if (group) { // expand or collapse a project's tasks
      S.open[group.dataset.grp] = !S.open[group.dataset.grp];
      save(); renderPicker(); return;
    }
    const task = e.target.closest('.pick');
    if (!task || timer.run !== 'stopped') return;
    S.selected = task.dataset.id; timer.cur = null; save(); onSelect();
  });
}
