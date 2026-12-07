// Sign-in, forgot password and log out.
// Prototype only: this check runs on the user's computer, so it protects nothing. The server must do it.
import { ACCOUNTS } from './data/sample.js';
import { LOCK_TRIES, LOCK_MS } from './config.js';
import { save, timer, app } from './state.js';
import { readJson, writeJson, remove } from './store.js';
import { $, toast } from './ui.js';
import { syncData } from './sync.js';
import { stop } from './tracker.js';

export async function signOut() {
  if (app.leaving) return;
  app.leaving = true;
  if (timer.run !== 'stopped') stop(); // a running timer is stopped and saved first
  save();
  // send everything before leaving, but never keep the user waiting on a slow network
  await Promise.race([syncData('logout'), new Promise((done) => setTimeout(done, 5000))]);
  remove('tt-session');
  location.reload();
}

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function showForgot(on) {
  $('loginForm').hidden = on; $('forgotForm').hidden = !on;
  $('lError').textContent = ''; $('fError').textContent = ''; $('fDone').hidden = true; $('fSubmit').hidden = false;
  if (on) $('fEmail').value = $('lEmail').value.trim();
  $(on ? 'fEmail' : 'lEmail').focus();
}

function signIn(e) {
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
}

export function bindAuth() {
  $('loginForm').addEventListener('submit', signIn);
  $('forgotOpen').onclick = () => showForgot(true);
  $('forgotBack').onclick = () => showForgot(false);
  $('forgotForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = validEmail($('fEmail').value.trim());
    $('fError').textContent = ok ? '' : 'Enter a valid email address.';
    $('fDone').hidden = !ok; $('fSubmit').hidden = ok;
  });
  $('signOut').onclick = signOut;
  $('refreshBtn').onclick = async () => {
    $('refreshBtn').disabled = true;
    const res = await syncData('refresh');
    $('refreshBtn').disabled = false;
    toast(res.ok ? 'Data sent to the server' : `Nothing sent. ${res.reason}`);
  };
}
