// Desktop notifications.
import { me, S, info, timer } from './state.js';
import { log } from './ui.js';

// One notification each time the timer pauses for idle. It stays up while the user is
// away (where the system allows) and is removed once the timer resumes or stops.
let idleNote = null;
export function updateIdleNotice() {
  if (timer.run === 'idle' && !idleNote) {
    idleNote = new Notification('Timer paused: you are idle', {
      body: `${info(S.selected).task.name}. Click or press any key to resume.`,
      requireInteraction: true,
    });
    log('idle · notification shown');
  } else if (timer.run !== 'idle' && idleNote) {
    idleNote.close(); idleNote = null;
  }
}

// Tell the user when the computer goes offline. Short drops are ignored, and a
// connection that keeps dropping notifies at most once every 5 minutes.
const OFFLINE_WAIT_MS = 10000, OFFLINE_REPEAT_MS = 5 * 60000;
let offlineTimer = null, offlineToldAt = 0;
export function onOffline() {
  clearTimeout(offlineTimer);
  offlineTimer = setTimeout(() => {
    if (!me || navigator.onLine || Date.now() - offlineToldAt < OFFLINE_REPEAT_MS) return;
    offlineToldAt = Date.now();
    const body = 'Tracking still works. Your data is saved on this computer and will be sent when you are back online.';
    new Notification('You are offline', { body });
    log('offline · notification shown');
  }, OFFLINE_WAIT_MS);
}
export const onOnline = () => clearTimeout(offlineTimer);
