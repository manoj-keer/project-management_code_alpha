import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCalendarDate,
  formatFileSize,
  getTaskDueStatus,
  toCalendarDateKey,
} from './tasks';

test('formatCalendarDate formats UTC calendar date keys without timezone day drift', () => {
  assert.equal(toCalendarDateKey('2026-12-25T00:00:00.000Z'), '2026-12-25');
  assert.equal(formatCalendarDate('2026-12-25T00:00:00.000Z'), 'Dec 25, 2026');
  assert.equal(formatCalendarDate(null), '—');
});

test('getTaskDueStatus classifies overdue, due_today, upcoming, scheduled, and completed accurately', () => {
  const today = '2026-12-21';
  assert.equal(
    getTaskDueStatus({ dueDate: '2026-12-20T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'overdue',
  );
  assert.equal(
    getTaskDueStatus({ dueDate: '2026-12-20T00:00:00.000Z', isDoneColumn: true, todayDateKey: today }),
    'completed',
  );
  assert.equal(
    getTaskDueStatus({ dueDate: '2026-12-21T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'due_today',
  );
  assert.equal(
    getTaskDueStatus({ dueDate: '2026-12-26T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'upcoming',
  );
  assert.equal(
    getTaskDueStatus({ dueDate: '2027-01-15T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'scheduled',
  );
});

test('formatFileSize formats bytes, kilobytes, and megabytes cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(3 * 1024 * 1024), '3.0 MB');
});
