(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');

  // Sample data. In the product, projects and assigned tasks come from the company platform; users cannot create or edit them.
  const ASSIGNED = [
    { id: 'pr0', name: 'Tech Exactly', color: '#3B3B42', isDefault: true, tasks: [
      { id: 't01', name: 'Internal meeting' }, { id: 't03', name: 'Training and learning' } ] },
    { id: 'pr1', name: 'PMS Platform', color: '#2F5D8A', tasks: [
      { id: 't11', name: 'Weekly score report' }, { id: 't12', name: 'Task assignment screen' } ] },
    { id: 'pr2', name: 'FMS Workflows', color: '#1F8A7E', tasks: [
      { id: 't21', name: 'Step builder' } ] },
  ];
  // Tracker settings, set by Human Resources or the Company Admin and not editable by the user.
  // This build has no server, so these are the defaults the app uses until settings are received.
  // idleSec is 10 seconds for testing only; the product default is 5 minutes.
  const RULES = { idleSec: 10, everySec: 10 * 60, syncSec: 10 * 60, workStart: '09:00', workEnd: '18:00', manualDays: 7 };
  const STATUS = { pending: 'Pending HR approval', approved: 'Approved', rejected: 'Rejected' };

  // ---------- sign-in ----------
  // Prototype only: in the product the company platform checks the email and password. These are sample accounts.
  const ACCOUNTS = [
    { email: 'employee@example.com', password: 'demo1234', name: 'Aarav Mehta', role: 'employee', roleLabel: 'Employee' },
    { email: 'hr@example.com', password: 'demo1234', name: 'Neha Kulkarni', role: 'hr', roleLabel: 'Human Resources' },
  ];
  const COMPANY = 'Tech Exactly';
  const SESSION_MS = 8 * 3600000; // signed out after 8 hours without activity
  const LOCK_TRIES = 5, LOCK_MS = 15 * 60000;
  const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let session = readJson('tt-session');
  if (session && Date.now() - session.at > SESSION_MS) session = null;
  const me = (session && ACCOUNTS.find((a) => a.email === session.email)) || null;
  // each account keeps its own records; the employee account keeps what was saved before sign-in existed
  const STORE = !me || me.role === 'employee' ? 'tt3' : `tt3:${me.email}`;
  const autoApprove = () => !!me && me.role === 'hr';

  const ALL = ASSIGNED.flatMap((p) => p.tasks.map((t) => ({ task: t, project: p })));
  // time on a task that is no longer assigned is kept, under a neutral label
  const info = (taskId) => ALL.find((x) => x.task.id === taskId) || { task: { id: taskId, name: 'Removed task' }, project: { name: 'No longer assigned' } };

  // Preview fallback so the UI can be opened in a normal browser. In the app, preload.js provides window.api.
  const api = window.api || {
    env: async () => ({ platform: 'preview', note: 'running without Electron' }),
    idle: async () => ({ s: window.__idle || 2, src: 'preview' }),
    activeWindow: async () => ({ ok: true, app: 'VS Code', title: 'renderer.js — time-tracker' }),
    screenshot: async () => ({ ok: true, method: 'preview', ms: 120, files: [{ kb: 312 }] }),
    openFolder: async () => '',
    lastClick: async () => ({ t: window.__click || 0, alive: !!window.__alive, mode: 'preview' }),
  };

  // ---------- time helpers ----------
  const fmtHms = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  const clock = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const dur = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${pad(m)}m` : `${m}m`; };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const hhmm = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const everyLabel = () => (RULES.everySec % 60 === 0 ? `${RULES.everySec / 60} min` : `${RULES.everySec} s`);

  // ---------- state (saved locally) ----------
  function load() {
    const s = me && readJson(STORE); if (s && s.days) return s;
    return { selected: ALL[0].task.id, days: {} };
  }
  const S = load();
  if (!ALL.some((x) => x.task.id === S.selected)) S.selected = ALL[0].task.id;
  const save = () => { if (me) writeJson(STORE, S); };
  const today = () => (S.days[dayKey()] = S.days[dayKey()] || []);
  const idleMs = (s) => s.idle.reduce((a, i) => a + (i.end - i.start), 0);
  const trackedMs = (s) => Math.max(0, s.end - s.start - idleMs(s));
  // tracked intervals of a session: the session minus its idle spans
  function segs(s) {
    const out = []; let c = s.start;
    [...s.idle].sort((a, b) => a.start - b.start).forEach((i) => { if (i.start > c) out.push([c, i.start]); c = Math.max(c, i.end); });
    if (s.end > c) out.push([c, s.end]);
    return out;
  }

  // manual entries: [{ id, taskId, start, end, reason, status }]
  S.manual = S.manual || [];
  const manualToday = () => S.manual.filter((m) => dayKey(new Date(m.start)) === dayKey() && m.status !== 'rejected');

  let run = 'stopped', cur = null, lastTick = Date.now(), lastShotAt = 0, win = null, lastWinKey = '', idleSince = 0;
  let idleNote = null;

  const log = (m) => { const l = $('log'); l.textContent = `${new Date().toLocaleTimeString()}  ${m}\n${l.textContent}`.slice(0, 6000); };
  function toast(t) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  // ---------- rendering ----------
  function renderRun() {
    const running = run !== 'stopped';
    const b = $('startStop');
    const cls = running ? (run === 'idle' ? 'idle' : 'tracking') : 'stopped';
    $('card').dataset.run = cls;
    // the button's colour and icon are the status; its name says the same for screen readers
    const label = cls === 'stopped' ? 'Start timer' : cls === 'tracking' ? 'Stop timer' : 'Paused. Click or press any key to resume';
    b.title = label; b.setAttribute('aria-label', label);
    const sel = info(S.selected);
    $('project').textContent = sel.project.name; $('project').title = sel.project.name;
    $('task').textContent = sel.task.name; $('task').title = sel.task.name;
    $('pickHint').textContent = running ? 'Stop the timer to switch task' : 'Pick a task, then press play';
    renderTimer(); renderPicker(); updateIdleNotice();
  }

  // One notification each time the timer pauses for idle. It stays up while the user is
  // away (where the system allows) and is removed once the timer resumes or stops.
  function updateIdleNotice() {
    if (run === 'idle' && !idleNote) {
      idleNote = new Notification('Timer paused: you are idle', {
        body: `${info(S.selected).task.name}. Click or press any key to resume.`,
        requireInteraction: true,
      });
      log('idle · notification shown');
    } else if (run !== 'idle' && idleNote) {
      idleNote.close(); idleNote = null;
    }
  }

  function renderTimer() {
    const secs = cur ? Math.floor(trackedMs(cur) / 1000) : 0;
    const full = fmtHms(secs);
    $('timerHm').textContent = full.slice(0, -3);
    $('timerS').textContent = full.slice(-2);
    $('timer').setAttribute('aria-label', full);
    document.title = run === 'stopped' ? 'TE Work Tracker' : `${fmtHms(secs)} · ${info(S.selected).task.name}`;
  }

  function renderPicker() {
    const running = run !== 'stopped';
    const mins = (id) => today().filter((s) => s.taskId === id).reduce((a, s) => a + trackedMs(s) / 60000, 0)
      + manualToday().filter((m) => m.taskId === id && m.status === 'approved').reduce((a, m) => a + (m.end - m.start) / 60000, 0);
    const collapsed = S.collapsed || [];
    $('picker').innerHTML = ASSIGNED.map((p) => {
      const open = !collapsed.includes(p.id);
      const total = p.tasks.reduce((a, t) => a + mins(t.id), 0);
      const hasSel = p.tasks.some((t) => t.id === S.selected);
      return `
      <button class="grp" data-grp="${p.id}" aria-expanded="${open}">
        <span class="chev${open ? ' open' : ''}" aria-hidden="true"></span>
        <span class="eyebrow"><i class="swatch" style="background:${p.color}"></i>${esc(p.name)}</span>
        <span class="small muted grp__n">${p.isDefault ? 'Default · ' : ''}${p.tasks.length}${hasSel && !open ? ' · selected' : ''}</span>
        <span class="mono small grp__t">${dur(total)}</span>
      </button>
      ${open ? p.tasks.map((t) => `
        <button class="pick${t.id === S.selected ? ' on' : ''}" role="radio" aria-checked="${t.id === S.selected}" data-id="${t.id}" ${running && t.id !== S.selected ? 'disabled' : ''}>
          <span class="radio"></span><b>${esc(t.name)}</b><span class="mono small muted">${mins(t.id) >= 1 ? dur(mins(t.id)) : ''}</span>
        </button>`).join('') : ''}`;
    }).join('');
  }

  // timeline: green = tracked, blank = not tracked
  function renderTimeline() {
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

  function renderDayLane(all, pending, nowMin) {
    let lo = Math.min(hhmm(RULES.workStart), nowMin), hi = Math.max(hhmm(RULES.workEnd), nowMin);
    all.concat(pending).forEach((g) => { lo = Math.min(lo, g.a); hi = Math.max(hi, g.b); });
    const pct = (m) => ((m - lo) / (hi - lo)) * 100;
    const bar = (g, cls) => `<i class="tl__block${cls}" style="left:${pct(g.a)}%;width:${pct(g.b) - pct(g.a)}%"></i>`;
    $('dayLane').innerHTML = all.map((g) => bar(g, g.status === 'approved' ? ' manual' : '')).join('')
      + pending.map((g) => bar(g, ' pending')).join('') + `<i class="tl__now" style="left:${pct(nowMin)}%"></i>`;
  }

  // tooltip via delegation
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[data-t]'); const root = $('tl'); if (!root) return;
    root.querySelectorAll('.tl__tip').forEach((n) => n.remove());
    if (!el || !root.contains(el)) return;
    const lane = el.closest('.tl__lane').parentElement; const tip = document.createElement('div'); tip.className = 'tl__tip';
    tip.style.left = `clamp(110px, ${el.dataset.x}%, calc(100% - 110px))`; tip.innerHTML = `<b>${el.dataset.t}</b><span>${el.dataset.s}</span>`; lane.appendChild(tip);
  });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-t]')) document.querySelectorAll('.tl__tip').forEach((n) => n.remove()); });

  function renderChecks(ir) {
    const isIdle = ir.s >= RULES.idleSec || run === 'idle';
    $('idleOut').innerHTML = `<span class="pill"><i class="dot ${isIdle ? 'idle' : 'tracking'}"></i>${isIdle ? 'Idle' : 'Active'}</span> <span class="muted small mono">· ${ir.s}s</span><br><span class="muted small">${run === 'idle' ? 'Waiting for a click or key press' : esc(ir.src || '')}</span>`;
    const next = run === 'tracking' ? Math.max(0, Math.ceil((lastShotAt + RULES.everySec * 1000 - Date.now()) / 1000)) : null;
    const left = next === null ? '–' : `${pad(Math.floor(next / 60))}:${pad(next % 60)}`;
    $('nextOut').textContent = left;
    $('nextLine').textContent = next === null ? '' : `Screenshot in ${left}`;
  }
  function renderWin() {
    $('winOut').innerHTML = win && win.ok ? `${esc(win.app)}<br><span class="muted small">${esc(win.title)}</span>` : `<span class="muted">${win ? esc(win.error) : '–'}</span>`;
  }
  function renderShot(r) {
    $('alert').hidden = r.ok;
    if (!r.ok) $('alert').textContent = 'Screenshot failed. Tracking continues. See details';
    $('shotOut').innerHTML = r.ok
      ? `<span class="mono">${clock(Date.now())}</span> <span class="muted small">· ${r.files.map((f) => f.kb + ' KB').join(' + ')} · OK</span><br><span class="muted small">${esc(r.method || '')}</span>`
      : `<span style="color:var(--red-deep)">Failed</span><br><span class="muted small">${esc(r.error)}</span>`;
  }

  // ---------- actions ----------
  async function shot() {
    const { task, project } = info(S.selected);
    const r = await api.screenshot(`${project.name} ${task.name}`);
    renderShot(r);
    if (r.ok && cur) cur.shots.push(Date.now());
    log(r.ok ? `screenshot OK (${r.method || 'electron'}, ${r.files.map((f) => f.kb + 'KB').join('+')})` : `screenshot FAILED: ${r.error}`);
  }

  function start() {
    const now = Date.now();
    cur = { id: 's' + now, taskId: S.selected, start: now, end: now, idle: [], shots: [] };
    today().push(cur); run = 'tracking'; lastTick = now; lastShotAt = 0;
    log(`START · ${info(S.selected).task.name}`); save(); renderRun(); renderTimeline();
  }
  function stop() {
    const mins = cur ? trackedMs(cur) / 60000 : 0;
    run = 'stopped'; if (cur) cur.end = Date.now();
    $('nextLine').textContent = ''; $('nextOut').textContent = '–';
    log(`STOP · +${dur(mins)}`); toast(`Saved ${dur(mins)} to ${info(cur ? cur.taskId : S.selected).task.name}`);
    save(); renderRun(); renderTimeline();
  }

  let pressedWhileIdle = false;
  const notePress = () => { pressedWhileIdle = run === 'idle'; };
  $('startStop').addEventListener('pointerdown', notePress);
  $('startStop').addEventListener('keydown', notePress);
  $('startStop').onclick = () => {
    const wasIdle = pressedWhileIdle || run === 'idle';
    pressedWhileIdle = false;
    if (run === 'stopped') return start();
    if (!wasIdle) return stop();
    if (run === 'idle') {
      cur.idle[cur.idle.length - 1].end = cur.end = Date.now();
      run = 'tracking'; log('click on pause · timer resumed'); renderRun(); renderTimeline();
    }
  };
  $('picker').addEventListener('click', (e) => {
    const g = e.target.closest('.grp');
    if (g) { // expand or collapse a project's tasks
      S.collapsed = S.collapsed || [];
      const i = S.collapsed.indexOf(g.dataset.grp);
      if (i >= 0) S.collapsed.splice(i, 1); else S.collapsed.push(g.dataset.grp);
      save(); renderPicker(); return;
    }
    const b = e.target.closest('.pick'); if (!b || run !== 'stopped') return;
    S.selected = b.dataset.id; cur = null; save(); renderRun();
  });
  $('open').onclick = () => api.openFolder();
  $('everyText').textContent = `A screenshot of your screen every ${everyLabel()} while the timer runs.`;
  $('idleText').textContent = `Time pauses after ${RULES.idleSec >= 60 ? RULES.idleSec / 60 + ' min' : RULES.idleSec + ' s'} without keyboard or mouse input.`;

  // ---------- manual time ----------
  const dateLabel = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  function renderManual() {
    const waiting = S.manual.filter((m) => m.status === 'pending').length;
    $('pendingCount').hidden = !waiting; $('pendingCount').textContent = waiting;
    const rows = [...S.manual].sort((a, b) => b.start - a.start).slice(0, 20);
    $('manualList').innerHTML = rows.length ? rows.map((m) => {
      const { task, project } = info(m.taskId);
      return `<div class="entry">
        <div class="entry__main"><b>${esc(task.name)}</b> <span class="muted small">${esc(project.name)}</span>
          <div class="mono small">${dateLabel(m.start)} · ${clock(m.start)}–${clock(m.end)} · ${dur((m.end - m.start) / 60000)}</div>
          <div class="small muted">${esc(m.reason)}</div></div>
        <div class="entry__side"><span class="tag ${m.status}">${m.auto ? 'Approved · automatically (HR)' : STATUS[m.status]}</span>
          ${m.status === 'pending' ? `<button class="btn btn--sm btn--ghost" data-withdraw="${m.id}">Withdraw</button>` : ''}</div>
      </div>`;
    }).join('') : '<div class="empty">Missed some hours? Add them here and they go for HR approval.</div>';
  }

  // returns { entry } when the form is valid, otherwise { error }
  function readManual() {
    const date = $('mDate').value, from = $('mFrom').value, to = $('mTo').value, reason = $('mReason').value.trim();
    if (!date || !from || !to) return { error: 'Choose a date, a start time and an end time.' };
    const start = new Date(`${date}T${from}:00`).getTime(), end = new Date(`${date}T${to}:00`).getTime();
    if (end <= start) return { error: 'End time must be after start time.' };
    if (end > Date.now()) return { error: 'You cannot add time in the future.' };
    if (start < midnight() - RULES.manualDays * 86400000) return { error: `You can only add time from the last ${RULES.manualDays} days.` };
    const hits = (a, b) => start < b && end > a;
    const tracked = Object.values(S.days).flat().some((s) => segs(s).some(([a, b]) => hits(a, b)));
    if (tracked) return { error: 'This overlaps time that was already tracked.' };
    if (S.manual.some((m) => m.status !== 'rejected' && hits(m.start, m.end))) return { error: 'This overlaps another manual entry.' };
    const minutes = (end - start) / 60000;
    if (!reason) return { error: 'Add a reason so HR can review it.', minutes };
    const decision = autoApprove() ? { status: 'approved', auto: true } : { status: 'pending' };
    return { entry: { id: 'm' + Date.now(), taskId: $('mTask').value, start, end, reason, ...decision }, minutes };
  }
  function manualInfo(showError) {
    const r = readManual(), el = $('mInfo');
    const filled = $('mFrom').value && $('mTo').value;
    el.textContent = r.error && (showError || filled) ? r.error : r.minutes ? `Duration ${dur(r.minutes)}` : '';
    el.style.color = r.error ? 'var(--red-deep)' : 'var(--ink-2)';
    return r;
  }
  // What is already on the chosen day, plus the not tracked slots the user can click to fill the form.
  function renderSlots() {
    const date = $('mDate').value, box = $('mSlots');
    const dayStart = date ? new Date(`${date}T00:00:00`).getTime() : NaN;
    box.hidden = !(date && dayStart <= midnight() && dayStart >= midnight() - RULES.manualDays * 86400000);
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
    const free = []; let at = first;
    list.forEach((e) => { if (e.a - at >= 5 && at < last) free.push([at, Math.min(e.a, last)]); at = Math.max(at, e.b); });
    if (last - at >= 5) free.push([at, last]);

    const hh = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    const lo = Math.floor(Math.min(8 * 60, first) / 60) * 60, hi = Math.min(1440, Math.ceil(Math.max(20 * 60, ...list.map((e) => e.b)) / 60) * 60);
    const pct = (m) => ((m - lo) / (hi - lo)) * 100;
    const manual = list.filter((e) => e.cls);
    box.innerHTML = `
      <div class="slots__scale mono"><span>${hh(lo)}</span><span>${hh(hi)}</span></div>
      <div class="tl__lane slots__lane">${list.map((e) => `<i class="tl__block${e.cls}" style="left:${pct(e.a)}%;width:${pct(e.b) - pct(e.a)}%" title="${hh(e.a)}–${hh(e.b)} · ${esc(info(e.taskId).task.name)}"></i>`).join('')}</div>
      <div class="legend"><span><i class="trk"></i>Tracked</span><span><i class="man"></i>Manual (approved)</span><span><i class="pend"></i>Requested</span><span><i class="blank"></i>Not tracked</span></div>
      <span class="eyebrow">Not tracked slots · click to fill</span>
      <div class="slots__list">${free.length ? free.map(([a, b]) => `<button type="button" class="slot${$('mFrom').value === hh(a) && $('mTo').value === hh(b) ? ' on' : ''}" data-from="${hh(a)}" data-to="${hh(b)}">${hh(a)}–${hh(b)} <small>${dur(b - a)}</small></button>`).join('') : '<span class="small muted">No free slot on this day.</span>'}</div>
      ${manual.length ? `<span class="eyebrow">Manual time on this day</span>${manual.map((e) => `<div class="small"><span class="mono">${hh(e.a)}–${hh(e.b)}</span> · ${esc(info(e.taskId).task.name)} · ${e.cls === ' manual' ? 'Approved' : 'Not approved yet'}</div>`).join('')}` : ''}`;
  }
  $('mSlots').addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b) return;
    $('mFrom').value = b.dataset.from; $('mTo').value = b.dataset.to; manualInfo(false); renderSlots();
  });
  const closeManual = () => { $('manualModal').hidden = true; };
  $('manualOpen').onclick = () => {
    $('manualForm').reset();
    $('mTask').innerHTML = ASSIGNED.map((p) => `<optgroup label="${esc(p.name)}">${p.tasks.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
    $('mTask').value = S.selected;
    $('mDate').value = dayKey(); $('mDate').max = dayKey(); $('mDate').min = dayKey(new Date(midnight() - RULES.manualDays * 86400000));
    $('mInfo').textContent = ''; $('manualModal').hidden = false;
    const hr = autoApprove();
    $('mNote').textContent = hr ? 'As HR, your time is approved automatically. Test build: it is saved on this computer only.' : 'The time counts only after HR approves it. Test build: requests are saved on this computer and are not sent to HR yet.';
    $('mSubmit').textContent = hr ? 'Add time' : 'Submit for approval';
    renderSlots(); $('mFrom').focus();
  };
  $('manualClose').onclick = closeManual;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeManual(); });
  $('manualForm').addEventListener('input', () => { manualInfo(false); renderSlots(); });
  $('manualForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const r = manualInfo(true); if (!r.entry) return;
    S.manual.push(r.entry); save(); closeManual(); renderManual(); renderTimeline();
    const auto = r.entry.status === 'approved';
    log(`manual entry · ${dur(r.minutes)} · ${auto ? 'auto-approved (HR)' : 'pending approval'}`); toast(auto ? `${dur(r.minutes)} added and approved` : `${dur(r.minutes)} submitted for HR approval`);
    renderPicker();
  });
  $('manualList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-withdraw]'); if (!b || !confirm('Withdraw this entry?')) return;
    S.manual = S.manual.filter((m) => m.id !== b.dataset.withdraw); save(); renderManual(); renderTimeline();
  });

  // ---------- sync with the server ----------
  // Runs every 10 minutes, when the connection returns, on opening the app signed in,
  // and at once on Refresh data and Log out.
  // There is no server yet: sendToServer is the single place to connect it. Until then
  // nothing leaves this computer and the app says so.
  let lastSyncAt = Date.now(), syncing = null, leaving = false;
  async function sendToServer() {
    return { ok: false, reason: 'No server connected yet' };
  }
  function syncData(why) {
    if (!me) return Promise.resolve({ ok: false });
    if (syncing) return syncing;
    lastSyncAt = Date.now();
    save();
    syncing = sendToServer({ email: me.email, days: S.days, manual: S.manual })
      .catch((e) => ({ ok: false, reason: e.message }))
      .then((res) => {
        syncing = null;
        $('syncOut').textContent = res.ok ? `Synced at ${clock(Date.now())}` : `Not sent at ${clock(Date.now())}. ${res.reason}. Data is kept on this computer.`;
        if (why !== 'timer') log(`sync (${why}): ${res.ok ? 'sent' : res.reason}`);
        return res;
      });
    return syncing;
  }
  // Tell the user when the computer goes offline. Short drops are ignored, and a
  // connection that keeps dropping notifies at most once every 5 minutes.
  const OFFLINE_WAIT_MS = 10000, OFFLINE_REPEAT_MS = 5 * 60000;
  let offlineTimer = null, offlineToldAt = 0;
  function onOffline() {
    clearTimeout(offlineTimer);
    offlineTimer = setTimeout(() => {
      if (!me || navigator.onLine || Date.now() - offlineToldAt < OFFLINE_REPEAT_MS) return;
      offlineToldAt = Date.now();
      const body = 'Tracking still works. Your data is saved on this computer and will be sent when you are back online.';
      new Notification('You are offline', { body });
      log('offline · notification shown');
    }, OFFLINE_WAIT_MS);
  }
  window.addEventListener('offline', onOffline);
  window.addEventListener('online', () => { clearTimeout(offlineTimer); syncData('reconnect'); });
  $('refreshBtn').onclick = async () => {
    $('refreshBtn').disabled = true;
    const res = await syncData('refresh');
    $('refreshBtn').disabled = false;
    toast(res.ok ? 'Data sent to the server' : `Nothing sent. ${res.reason}`);
  };
  const showMenu = (on) => { $('menu').hidden = !on; $('menuBtn').setAttribute('aria-expanded', on); };
  $('menuBtn').onclick = () => showMenu($('menu').hidden);
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu, #menuBtn')) showMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('menu').hidden) { showMenu(false); $('menuBtn').focus(); } });

  // ---------- sign-in screens ----------
  async function signOut() {
    if (leaving) return;
    leaving = true;
    if (run !== 'stopped') stop(); // a running timer is stopped and saved first
    save();
    // send everything before leaving, but never keep the user waiting on a slow network
    await Promise.race([syncData('logout'), new Promise((done) => setTimeout(done, 5000))]);
    try { localStorage.removeItem('tt-session'); } catch (e) {}
    location.reload();
  }
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const showForgot = (on) => {
    $('loginForm').hidden = on; $('forgotForm').hidden = !on;
    $('lError').textContent = ''; $('fError').textContent = ''; $('fDone').hidden = true; $('fSubmit').hidden = false;
    if (on) $('fEmail').value = $('lEmail').value.trim();
    $(on ? 'fEmail' : 'lEmail').focus();
  };
  $('signOut').onclick = signOut;
  $('forgotOpen').onclick = () => showForgot(true);
  $('forgotBack').onclick = () => showForgot(false);
  $('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('lEmail').value.trim().toLowerCase(), password = $('lPassword').value, error = $('lError');
    if (!email || !password) { error.textContent = 'Enter your email and password.'; return; }
    if (!validEmail(email)) { error.textContent = 'Enter a valid email address.'; return; }
    const locks = readJson('tt-lock') || {};
    let lock = locks[email] || { tries: 0, until: 0 };
    if (lock.until && lock.until <= Date.now()) lock = { tries: 0, until: 0 };
    const locked = () => `Too many failed attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 60000)} minutes.`;
    if (lock.until) { error.textContent = locked(); return; }
    const account = ACCOUNTS.find((a) => a.email === email && a.password === password);
    if (!account) {
      lock.tries += 1;
      if (lock.tries >= LOCK_TRIES) lock.until = Date.now() + LOCK_MS;
      locks[email] = lock; writeJson('tt-lock', locks);
      error.textContent = lock.until ? locked() : 'Incorrect email or password.';
      $('lPassword').value = '';
      return;
    }
    delete locks[email]; writeJson('tt-lock', locks);
    writeJson('tt-session', { email: account.email, at: Date.now() });
    location.reload();
  });
  $('forgotForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = validEmail($('fEmail').value.trim());
    $('fError').textContent = ok ? '' : 'Enter a valid email address.';
    $('fDone').hidden = !ok; $('fSubmit').hidden = ok;
  });

  // ---------- tabs and widget controls ----------
  const TABS = ['tasks', 'today', 'manual', 'more'];
  const wide = window.matchMedia('(min-width: 700px) and (min-height: 421px)');
  function showTab(chosen) {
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
  document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const shown = TABS.filter((t) => $(`tab-${t}`).offsetParent);
    const next = shown[(shown.indexOf(e.target.dataset.tab) + step + shown.length) % shown.length];
    showTab(next); $(`tab-${next}`).focus();
  });
  wide.addEventListener('change', () => showTab(S.tab));
  window.addEventListener('resize', () => { if (S.tab === 'today') renderTimeline(); });
  $('day').onclick = () => showTab('today');
  $('alert').onclick = () => { if (api.setMini) api.setMini(false); showTab('more'); };

  const showPin = (on) => { $('pinBtn').setAttribute('aria-pressed', on); $('pinBtn').title = on ? 'Stop keeping on top' : 'Keep on top'; };
  $('pinBtn').onclick = async () => { if (api.setPinned) showPin(await api.setPinned($('pinBtn').getAttribute('aria-pressed') !== 'true')); };
  $('miniBtn').onclick = () => api.setMini && api.setMini(true);
  $('expandBtn').onclick = () => api.setMini && api.setMini(false);
  if (api.windowState) api.windowState().then((w) => showPin(w.pinned));

  // ---------- 1-second heartbeat ----------
  setInterval(async () => {
    const now = Date.now(), gap = now - lastTick; lastTick = now;
    if (!me) return;
    const ir = await api.idle(); renderChecks(ir);
    if (leaving) return;
    if (now - lastSyncAt >= RULES.syncSec * 1000) syncData('timer');
    // 8 hours without keyboard or mouse input ends the session
    if (now - session.at > SESSION_MS) { signOut(); return; }
    const lastInput = now - ir.s * 1000;
    if (lastInput - session.at > 30000) { session.at = lastInput; writeJson('tt-session', session); }
    if (run === 'stopped') return;

    // computer slept or app was suspended: do not count that time
    if (gap > 15000 && ir.s * 1000 < gap - 2000) cur.idle.push({ start: now - gap, end: now });

    const isIdle = ir.s >= RULES.idleSec;
    if (isIdle && run === 'tracking') {
      idleSince = Math.max(cur.start, now - ir.s * 1000);
      run = 'idle'; cur.idle.push({ start: idleSince, end: now }); log(`idle (${ir.s}s) · timer paused`); renderRun(); renderTimeline();
    } else if (run === 'idle') {
      // Moving the mouse is not enough: resume only after a click or key press since idle began.
      // If click detection is unavailable (or has never reported anything), fall back to any input.
      let resume = !isIdle;
      if (resume) { const lc = await api.lastClick(); if (lc.alive && lc.t < idleSince) resume = false; }
      if (resume) { run = 'tracking'; log('click / key press · timer resumed'); renderRun(); renderTimeline(); }
      else cur.idle[cur.idle.length - 1].end = now;
    }
    cur.end = now;
    renderTimer();

    if (run === 'tracking' && now - lastShotAt >= RULES.everySec * 1000) { lastShotAt = now; shot(); }
  }, 1000);

  setInterval(() => { if (run !== 'stopped') { save(); renderTimeline(); renderPicker(); } }, 5000);
  setInterval(async () => {
    if (!me) return;
    win = await api.activeWindow(); renderWin();
    if (win && win.ok) { const k = `${win.app}|${win.title}`; if (k !== lastWinKey) { lastWinKey = k; log(`window → ${win.app} — ${win.title}`); } }
  }, 2000);
  window.addEventListener('beforeunload', save);

  (async () => { $('env').textContent = JSON.stringify(await api.env(), null, 2); })();
  document.body.classList.toggle('signed-out', !me);
  if (!me && api.setMini) api.setMini(false);
  renderRun(); renderTimeline(); renderManual(); showTab(S.tab);
  if (me) syncData('start'); // anything left from before goes out first
  if (me && !navigator.onLine) onOffline();
  $('auth').hidden = !!me; $('appMain').hidden = !me; $('topRight').hidden = !me;
  if (me) {
    $('whoName').textContent = $('menuName').textContent = me.name;
    $('whoRole').textContent = $('menuRole').textContent = `${me.roleLabel} · ${COMPANY}`;
  }
  else $('lEmail').focus();
})();
