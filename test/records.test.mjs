import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segs, trackedMs, validateManual, freeSlots } from '../src/renderer/js/lib/records.js';
import { esc } from '../src/renderer/js/lib/html.js';

const at = (time) => new Date(`2026-03-10T${time}:00`).getTime();
const session = { start: at('10:00'), end: at('11:00'), idle: [{ start: at('10:20'), end: at('10:30') }] };
const context = { days: { '2026-03-10': [session] }, manual: [], manualDays: 7, now: at('18:00') };
const ask = (from, to, extra = {}) => validateManual({ date: '2026-03-10', from, to, reason: 'Client call', ...extra }, context);

test('idle time is not counted', () => {
  assert.equal(trackedMs(session), 50 * 60000);
  assert.deepEqual(segs(session), [[at('10:00'), at('10:20')], [at('10:30'), at('11:00')]]);
});

test('manual time may fill an idle gap but not tracked time', () => {
  assert.equal(ask('10:20', '10:30').minutes, 10);
  assert.match(ask('10:10', '10:25').error, /already tracked/);
});

test('manual time rejects bad requests', () => {
  assert.match(ask('12:00', '11:00').error, /after start/);
  assert.match(ask('17:00', '19:00').error, /future/);
  assert.match(ask('12:00', '13:00', { reason: '  ' }).error, /reason/);
  assert.match(ask('12:00', '13:00', { date: '2026-02-01' }).error, /last 7 days/);
});

test('free slots are the gaps of 5 minutes or more', () => {
  assert.deepEqual(freeSlots([{ a: 600, b: 660 }, { a: 663, b: 700 }], 540, 720), [[540, 600], [700, 720]]);
});

test('escaping covers every character that can end text or an attribute', () => {
  assert.equal(esc(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
});
