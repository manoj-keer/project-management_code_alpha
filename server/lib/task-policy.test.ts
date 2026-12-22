import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSubtaskProgress,
  getPriorityWeight,
  getTaskDueState,
  isValidTaskDateRange,
  toCalendarDateKey,
  wouldCreateDependencyCycle,
} from './task-policy';

test('priority weights preserve urgent > high > medium > low order', () => {
  assert.ok(getPriorityWeight('urgent') > getPriorityWeight('high'));
  assert.ok(getPriorityWeight('high') > getPriorityWeight('medium'));
  assert.ok(getPriorityWeight('medium') > getPriorityWeight('low'));
});

test('calendar date normalization and range validation reject inverted dates safely', () => {
  assert.equal(toCalendarDateKey('2026-12-25'), '2026-12-25');
  assert.equal(toCalendarDateKey('2026-12-25T00:00:00.000Z'), '2026-12-25');
  assert.equal(toCalendarDateKey('2026-02-30'), null);

  assert.equal(isValidTaskDateRange('2026-12-20', '2026-12-25'), true);
  assert.equal(isValidTaskDateRange('2026-12-20', '2026-12-20'), true);
  assert.equal(isValidTaskDateRange('2026-12-25', '2026-12-20'), false);
  assert.equal(isValidTaskDateRange(null, '2026-12-20'), true);
});

test('task due state respects timezone-normalized calendar dates and done columns', () => {
  const today = '2026-12-21';

  // Due yesterday & open -> overdue
  assert.equal(
    getTaskDueState({ dueDate: '2026-12-20T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'overdue',
  );
  // Due yesterday & done -> completed (not overdue)
  assert.equal(
    getTaskDueState({ dueDate: '2026-12-20T00:00:00.000Z', isDoneColumn: true, todayDateKey: today }),
    'completed',
  );
  // Due today -> due_today (never falsely overdue because of UTC offset)
  assert.equal(
    getTaskDueState({ dueDate: '2026-12-21T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'due_today',
  );
  // Due in 3 days -> upcoming
  assert.equal(
    getTaskDueState({ dueDate: '2026-12-24T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'upcoming',
  );
  // Due in 14 days -> scheduled
  assert.equal(
    getTaskDueState({ dueDate: '2027-01-04T00:00:00.000Z', isDoneColumn: false, todayDateKey: today }),
    'scheduled',
  );
});

test('dependency cycle detection rejects self-dependencies and circular chains', () => {
  assert.equal(wouldCreateDependencyCycle([], 't1', 't1'), true);

  const edges = [
    { predecessorTaskId: 't1', successorTaskId: 't2' }, // t1 blocks t2
    { predecessorTaskId: 't2', successorTaskId: 't3' }, // t2 blocks t3
  ];

  // Valid new dependency: t3 blocks t4, or t1 blocks t3
  assert.equal(wouldCreateDependencyCycle(edges, 't3', 't4'), false);
  assert.equal(wouldCreateDependencyCycle(edges, 't1', 't3'), false);

  // Direct reverse cycle: t2 blocks t1
  assert.equal(wouldCreateDependencyCycle(edges, 't2', 't1'), true);
  // Transitive cycle: t3 blocks t1
  assert.equal(wouldCreateDependencyCycle(edges, 't3', 't1'), true);
});

test('subtask progress calculates completed/total counts and rounded percentage', () => {
  assert.deepEqual(computeSubtaskProgress([]), { completed: 0, total: 0, percent: null });
  assert.deepEqual(
    computeSubtaskProgress([{ isCompleted: true }, { isCompleted: false }, { isCompleted: true }]),
    { completed: 2, total: 3, percent: 67 },
  );
});
