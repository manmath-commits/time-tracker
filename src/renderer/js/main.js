// Page entry: connects the parts and draws the first screen.
import { COMPANY } from './config.js';
import { me, S, save } from './state.js';
import { $ } from './ui.js';
import { syncData } from './sync.js';
import { onOffline, onOnline } from './notifications.js';
import { renderRun } from './views/card.js';
import { bindPicker } from './views/picker.js';
import { renderTimeline, bindTooltip } from './views/timeline.js';
import { renderManual, bindManual } from './views/manual.js';
import { initStatus } from './views/status.js';
import { bindLayout, showTab } from './views/layout.js';
import { startTracker, autoStart } from './tracker.js';
import { bindAuth, signOut } from './auth.js';

bindPicker(renderRun);
bindTooltip();
bindManual();
bindLayout();
bindAuth();
initStatus();
startTracker({ onSessionExpired: signOut });

window.addEventListener('offline', onOffline);
window.addEventListener('online', () => { onOnline(); syncData('reconnect'); });
window.addEventListener('beforeunload', save);

document.body.classList.toggle('signed-out', !me);
renderRun(); renderTimeline(); renderManual(); showTab(S.tab);
$('auth').hidden = !!me; $('appMain').hidden = !me; $('topRight').hidden = !me; $('side').hidden = !me;

if (me) {
  $('whoName').textContent = $('menuName').textContent = $('sideName').textContent = me.name;
  $('initials').textContent = me.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  $('whoRole').textContent = $('menuRole').textContent = `${me.roleLabel} · ${COMPANY}`;
  syncData('start'); // anything left from before goes out first
  autoStart();
  if (!navigator.onLine) onOffline();
} else {
  window.api.setMini(false);
  $('lEmail').focus();
}
