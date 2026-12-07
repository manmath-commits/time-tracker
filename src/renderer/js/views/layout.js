// Tabs or sidebar, the account menu and the window buttons.
import { S, save } from '../state.js';
import { $ } from '../ui.js';
import { renderTimeline } from './timeline.js';

const TABS = ['tasks', 'today', 'manual', 'more'];
// keep in step with the full-size rules in app.css
const wide = window.matchMedia('(min-width: 860px) and (min-height: 421px)');

export function showTab(chosen) {
  if (!TABS.includes(chosen)) chosen = 'tasks';
  // The full-size window shows tasks, today, the week and manual time together; only "More" swaps in.
  const full = wide.matches;
  const more = chosen === 'more';
  TABS.forEach((t) => {
    $(`tab-${t}`).setAttribute('aria-selected', t === chosen);
    $(`tab-${t}`).tabIndex = t === chosen ? 0 : -1;
    $(`pane-${t}`).hidden = full ? (t !== 'tasks' && (t === 'more') !== more) : t !== chosen;
  });
  $('week').hidden = !full || more;
  $('pageTitle').textContent = more ? 'More' : 'Today';
  $('navHome').toggleAttribute('aria-current', !more);
  $('navMore').toggleAttribute('aria-current', more);
  S.tab = chosen; save();
  if (full || chosen === 'today') renderTimeline();
}

function bindTabs() {
  const tabs = document.querySelector('.tabs');
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  tabs.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(e.target.dataset.tab) + step + TABS.length) % TABS.length];
    showTab(next); $(`tab-${next}`).focus();
  });
  wide.addEventListener('change', () => showTab(S.tab));
  window.addEventListener('resize', () => { if (wide.matches || S.tab === 'today') renderTimeline(); });
  $('navHome').onclick = () => showTab('today');
  $('navMore').onclick = () => showTab('more');
  $('navShots').onclick = () => window.api.openFolder();
  $('day').onclick = () => showTab('today');
  $('alert').onclick = () => { window.api.setMini(false); showTab('more'); };
}

function bindMenu() {
  const buttons = [$('menuBtn'), $('accountBtn')];
  let opener = buttons[0];
  const showMenu = (on) => { $('menu').hidden = !on; buttons.forEach((b) => b.setAttribute('aria-expanded', on)); };
  buttons.forEach((b) => { b.onclick = () => { opener = b; showMenu($('menu').hidden); }; });
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu, #menuBtn, #accountBtn')) showMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('menu').hidden) { showMenu(false); opener.focus(); } });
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
