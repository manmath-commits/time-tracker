// Tabs, the account menu and the widget window buttons.
import { S, save } from '../state.js';
import { $ } from '../ui.js';
import { renderTimeline } from './timeline.js';

const TABS = ['tasks', 'today', 'manual', 'more'];
const wide = window.matchMedia('(min-width: 700px) and (min-height: 421px)');

export function showTab(chosen) {
  if (!TABS.includes(chosen)) chosen = 'tasks';
  // in the wide layout the task list is always on screen, so its tab hands over to the timeline
  const name = chosen === 'tasks' && wide.matches ? 'today' : chosen;
  TABS.forEach((t) => {
    $(`tab-${t}`).setAttribute('aria-selected', t === name);
    $(`tab-${t}`).tabIndex = t === name ? 0 : -1;
    $(`pane-${t}`).hidden = t !== name && !(t === 'tasks' && wide.matches);
  });
  S.tab = chosen; save();
  if (name === 'today') renderTimeline();
}

function bindTabs() {
  const tabs = document.querySelector('.tabs');
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  tabs.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const shown = TABS.filter((t) => $(`tab-${t}`).offsetParent);
    const next = shown[(shown.indexOf(e.target.dataset.tab) + step + shown.length) % shown.length];
    showTab(next); $(`tab-${next}`).focus();
  });
  wide.addEventListener('change', () => showTab(S.tab));
  window.addEventListener('resize', () => { if (S.tab === 'today') renderTimeline(); });
  $('day').onclick = () => showTab('today');
  $('alert').onclick = () => { window.api.setMini(false); showTab('more'); };
}

function bindMenu() {
  const showMenu = (on) => { $('menu').hidden = !on; $('menuBtn').setAttribute('aria-expanded', on); };
  $('menuBtn').onclick = () => showMenu($('menu').hidden);
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu, #menuBtn')) showMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('menu').hidden) { showMenu(false); $('menuBtn').focus(); } });
}

function bindWindowButtons() {
  const showPin = (on) => { $('pinBtn').setAttribute('aria-pressed', on); $('pinBtn').title = on ? 'Stop keeping on top' : 'Keep on top'; };
  $('pinBtn').onclick = async () => showPin(await window.api.setPinned($('pinBtn').getAttribute('aria-pressed') !== 'true'));
  $('miniBtn').onclick = () => window.api.setMini(true);
  $('expandBtn').onclick = () => window.api.setMini(false);
  window.api.windowState().then((w) => showPin(w.pinned));
}

export function bindLayout() {
  bindTabs(); bindMenu(); bindWindowButtons();
}
