// Tracker settings, set by Human Resources or the Company Admin and not editable by the user.
// This build has no server, so these are the defaults the app uses until settings are received.
// idleSec is 10 seconds for testing only; the product default is 5 minutes.
export const RULES = { idleSec: 10, everySec: 10 * 60, syncSec: 10 * 60, workStart: '09:00', workEnd: '18:00', manualDays: 7 };

export const STATUS = { pending: 'Pending HR approval', approved: 'Approved', rejected: 'Rejected' };
export const COMPANY = 'Tech Exactly';
export const SESSION_MS = 8 * 3600000; // signed out after 8 hours without activity
export const LOCK_TRIES = 5;
export const LOCK_MS = 15 * 60000;
