// The "More" tab: idle state, last and next screenshot and the active window.
import { RULES } from '../config.js';
import { timer, S, save } from '../state.js';
import { pad, clock } from '../lib/time.js';
import { esc } from '../lib/html.js';
import { $ } from '../ui.js';

export function renderChecks(idle) {
  const isIdle = idle.s >= RULES.idleSec || timer.run === 'idle';
  $('idleOut').innerHTML = `<span class="pill"><i class="dot ${isIdle ? 'idle' : 'tracking'}"></i>${isIdle ? 'Idle' : 'Active'}</span> <span class="muted small mono">· ${Number(idle.s)}s</span><br><span class="muted small">${timer.run === 'idle' ? 'Waiting for a click or key press' : esc(idle.src || '')}</span>`;
  const next = timer.run === 'tracking' ? Math.max(0, Math.ceil((timer.lastShotAt + RULES.everySec * 1000 - Date.now()) / 1000)) : null;
  const left = next === null ? '–' : `${pad(Math.floor(next / 60))}:${pad(next % 60)}`;
  $('nextOut').textContent = left;
  $('nextLine').textContent = $('nextWide').textContent = next === null ? '' : `Screenshot in ${left}`;
}

export function clearNextShot() {
  $('nextLine').textContent = $('nextWide').textContent = ''; $('nextOut').textContent = '–';
}

export function renderWin(win) {
  $('winOut').innerHTML = win && win.ok ? `${esc(win.app)}<br><span class="muted small">${esc(win.title)}</span>` : `<span class="muted">${win ? esc(win.error) : '–'}</span>`;
}

export function renderShot(r) {
  $('alert').hidden = r.ok;
  if (!r.ok) $('alert').textContent = 'Screenshot failed. Tracking continues. See details';
  $('shotOut').innerHTML = r.ok
    ? `<span class="mono">${clock(Date.now())}</span> <span class="muted small">· ${esc(r.files.map((f) => f.kb + ' KB').join(' + '))} · OK</span><br><span class="muted small">${esc(r.method || '')}</span>`
    : `<span style="color:var(--red-deep)">Failed</span><br><span class="muted small">${esc(r.error)}</span>`;
}

export function initStatus() {
  const idleLimit = RULES.idleSec >= 60 ? `${RULES.idleSec / 60} min` : `${RULES.idleSec} s`;
  const every = RULES.everySec % 60 === 0 ? `${RULES.everySec / 60} min` : `${RULES.everySec} s`;
  $('everyText').textContent = `A screenshot of your screen every ${every} while the timer runs.`;
  $('idleText').textContent = `Time pauses after ${idleLimit} without keyboard or mouse input.`;
  $('open').onclick = () => window.api.openFolder();
  initAutostart();
}

// Two switches: open with the computer (a setting of this computer) and start the timer then (a setting of this user).
async function initAutostart() {
  const login = $('optLogin'), auto = $('optAuto');
  const { on, supported } = await window.api.autostartState();
  const show = () => { auto.checked = S.autoTimer !== false; auto.disabled = !login.checked || !supported; };
  login.checked = on; login.disabled = !supported;
  if (!supported) login.title = auto.title = 'Available in the installed app';
  login.onchange = async () => { login.checked = await window.api.setAutostart(login.checked); show(); };
  auto.onchange = () => { S.autoTimer = auto.checked; save(); };
  show();
}
