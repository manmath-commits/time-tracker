import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lastTaskId } from '../src/renderer/js/lib/records.js';
const { desktopEntry, FLAG } = createRequire(import.meta.url)('../src/main/desktop-entry.js');

test('last task is the one of the most recent session', () => {
  const days = { '2026-03-09': [{ taskId: 'a', end: 100 }], '2026-03-10': [{ taskId: 'b', end: 300 }, { taskId: 'c', end: 200 }] };
  assert.equal(lastTaskId(days), 'b');
  assert.equal(lastTaskId({}), null);
  assert.equal(lastTaskId(undefined), null);
});

test('linux autostart file quotes the program and passes the flag', () => {
  const text = desktopEntry('/home/a b/TE Work Tracker.AppImage');
  assert.match(text, /^Exec="\/home\/a b\/TE Work Tracker\.AppImage" --autostart$/m);
  assert.equal(FLAG, '--autostart');
});
