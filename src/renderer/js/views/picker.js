// Assigned work: tasks in the company folder first, then each project with its tasks.
import { ASSIGNED } from '../data/sample.js';
import { S, save, timer } from '../state.js';
import { dur, dayKey } from '../lib/time.js';
import { taskMsOn } from '../lib/records.js';
import { esc } from '../lib/html.js';
import { $ } from '../ui.js';

const minutesToday = (taskId) => taskMsOn(S.days, S.manual, taskId, dayKey()) / 60000;

export function renderPicker() {
  const running = timer.run !== 'stopped';
  // each project opens and closes on its own; at first only the one holding the selected task is open
  S.open = S.open || {};
  delete S.collapsed;
  const firstProject = ASSIGNED.find((p) => !p.isCompany);
  $('picker').innerHTML = ASSIGNED.filter((p) => p.tasks.length).map((p) => {
    const hasSel = p.tasks.some((t) => t.id === S.selected);
    if (S.open[p.id] === undefined) S.open[p.id] = hasSel;
    const open = S.open[p.id];
    const total = p.tasks.reduce((a, t) => a + minutesToday(t.id), 0);
    return `${p === firstProject ? '<p class="eyebrow sect">Projects</p>' : ''}
    <button class="grp${hasSel && !open ? ' has-sel' : ''}" data-grp="${esc(p.id)}" aria-expanded="${open}">
      <span class="chev" aria-hidden="true"></span>
      <i class="swatch" style="background:${esc(p.color)}"></i>
      <b class="grp__name">${esc(p.name)}</b>
      <span class="grp__n"></span>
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
