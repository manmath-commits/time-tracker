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
  const collapsed = S.collapsed || [];
  $('picker').innerHTML = ASSIGNED.map((p) => {
    const open = !collapsed.includes(p.id);
    const total = p.tasks.reduce((a, t) => a + minutesToday(t.id), 0);
    const hasSel = p.tasks.some((t) => t.id === S.selected);
    return `
    <button class="grp" data-grp="${esc(p.id)}" aria-expanded="${open}">
      <span class="chev${open ? ' open' : ''}" aria-hidden="true"></span>
      <span class="eyebrow"><i class="swatch" style="background:${esc(p.color)}"></i>${esc(p.name)}</span>
      <span class="small muted grp__n">${p.isDefault ? 'Default · ' : ''}${p.tasks.length}${hasSel && !open ? ' · selected' : ''}</span>
      <span class="mono small grp__t">${dur(total)}</span>
    </button>
    ${open ? p.tasks.map((t) => {
      const mins = minutesToday(t.id);
      return `
      <button class="pick${t.id === S.selected ? ' on' : ''}" role="radio" aria-checked="${t.id === S.selected}" data-id="${esc(t.id)}" ${running && t.id !== S.selected ? 'disabled' : ''}>
        <span class="radio"></span><b>${esc(t.name)}</b><span class="mono small muted">${mins >= 1 ? dur(mins) : ''}</span>
      </button>`;
    }).join('') : ''}`;
  }).join('');
}

export function bindPicker(onSelect) {
  $('picker').addEventListener('click', (e) => {
    const group = e.target.closest('.grp');
    if (group) { // expand or collapse a project's tasks
      S.collapsed = S.collapsed || [];
      const i = S.collapsed.indexOf(group.dataset.grp);
      if (i >= 0) S.collapsed.splice(i, 1); else S.collapsed.push(group.dataset.grp);
      save(); renderPicker(); return;
    }
    const task = e.target.closest('.pick');
    if (!task || timer.run !== 'stopped') return;
    S.selected = task.dataset.id; timer.cur = null; save(); onSelect();
  });
}
