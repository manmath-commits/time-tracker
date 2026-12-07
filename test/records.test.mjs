import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segs, trackedMs, validateManual, freeSlots, splitAtMidnight, weekTotals, taskMsOn } from '../src/renderer/js/lib/records.js';
import { esc } from '../src/renderer/js/lib/html.js';

const at = (time) => new Date(`2026-03-10T${time}:00`).getTime();
const session = { start: at('10:00'), end: at('11:00'), idle: [{ start: at('10:20'), end: at('10:30') }] };
const context = { days: { '2026-03-10': [session] }, manual: [], now: at('18:00') };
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
});

test('manual time can be added for any past date', () => {
  assert.equal(ask('12:00', '13:00', { date: '2025-01-15' }).minutes, 60);
});

test('free slots are the gaps of 5 minutes or more', () => {
  assert.deepEqual(freeSlots([{ a: 600, b: 660 }, { a: 663, b: 700 }], 540, 720), [[540, 600], [700, 720]]);
});

test('escaping covers every character that can end text or an attribute', () => {
  assert.equal(esc(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
});

test('a session past midnight is split between the two days', () => {
  const night = (day, time) => new Date(`2026-03-${day}T${time}:00`).getTime();
  const s = {
    taskId: 't1', start: night(10, '23:00'), end: night(11, '01:00'),
    idle: [{ start: night(10, '23:50'), end: night(11, '00:10') }],
    shots: [night(10, '23:00'), night(11, '00:30')],
  };
  const whole = trackedMs(s);
  const rest = splitAtMidnight(s);
  assert.equal(s.end, night(11, '00:00'));
  assert.equal(rest.start, night(11, '00:00'));
  assert.equal(trackedMs(s), 50 * 60000);
  assert.equal(trackedMs(rest), 50 * 60000);
  assert.equal(trackedMs(s) + trackedMs(rest), whole);
  assert.deepEqual([s.shots.length, rest.shots.length], [1, 1]);
  assert.equal(splitAtMidnight(s), null);
  assert.equal(splitAtMidnight(rest), null);
});

test('week totals run Monday to Sunday and count approved manual time only', () => {
  const at = (day, time) => new Date(`2026-03-${day}T${time}:00`).getTime();
  const days = { '2026-03-09': [{ start: at('09', '09:00'), end: at('09', '10:00'), idle: [], shots: [] }] };
  const manual = [
    { start: at('11', '09:00'), end: at('11', '09:30'), status: 'approved' },
    { start: at('11', '10:00'), end: at('11', '11:00'), status: 'pending' },
  ];
  const week = weekTotals(days, manual, at('15', '12:00')); // a Sunday
  assert.equal(week[0].key, '2026-03-09');
  assert.equal(week[6].key, '2026-03-15');
  assert.deepEqual(week.map((d) => d.minutes), [60, 0, 30, 0, 0, 0, 0]);
});

test("a task's total covers all its sessions of the day", () => {
  const run = (taskId, from, to) => ({ taskId, start: at(from), end: at(to), idle: [] });
  const days = {
    '2026-03-10': [run('a1', '09:00', '10:00'), run('a2', '10:00', '11:00'), run('b1', '11:00', '13:00'), run('a1', '13:00', '13:30')],
    '2026-03-09': [run('a1', '09:00', '10:00')],
  };
  const manual = [
    { taskId: 'a2', start: at('14:00'), end: at('14:30'), status: 'approved' },
    { taskId: 'a1', start: at('15:00'), end: at('15:30'), status: 'pending' },
  ];
  const minutes = (id) => taskMsOn(days, manual, id, '2026-03-10') / 60000;
  assert.equal(minutes('a1'), 90);
  assert.equal(minutes('a2'), 90);
  assert.equal(minutes('b1'), 120);
});
