// Sync with the server: every 10 minutes, when the connection returns, on opening the app signed in,
// and at once on Refresh data and Log out.
// There is no server yet: sendToServer is the single place to connect it. Until then
// nothing leaves this computer and the app says so.
import { RULES } from './config.js';
import { me, S, save } from './state.js';
import { clock } from './lib/time.js';
import { $, log } from './ui.js';

async function sendToServer() {
  return { ok: false, reason: 'No server connected yet' };
}

let lastSyncAt = Date.now(), syncing = null;
export function syncData(why) {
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
export const syncIfDue = (now) => { if (now - lastSyncAt >= RULES.syncSec * 1000) syncData('timer'); };
