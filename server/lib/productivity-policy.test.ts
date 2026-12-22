import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompletionTimeSeries,
  clampPagination,
  classifyTaskForMyTasks,
  computeCompletionPercent,
  resolveAnalyticsDateRange,
} from './productivity-policy.ts';

test('resolveAnalyticsDateRange computes accurate presets and rejects invalid custom ranges', () => {
  const seven = resolveAnalyticsDateRange({ preset: '7d', todayDateKey: '2026-03-01' });
  assert.equal(seven.valid, true);
  assert.equal(seven.range?.startKey, '2026-02-23');
  assert.equal(seven.range?.endKey, '2026-03-01');
  assert.equal(seven.range?.dayCount, 7);

  const inverted = resolveAnalyticsDateRange({
    preset: 'custom',
    startDate: '2026-04-10',
    endDate: '2026-04-01',
  });
  assert.equal(inverted.valid, false);
  assert.match(inverted.error ?? '', /on or after/i);

  const tooLong = resolveAnalyticsDateRange({
    preset: 'custom',
    startDate: '2025-01-01',
    endDate: '2026-06-01',
  });
  assert.equal(tooLong.valid, false);
  assert.match(tooLong.error ?? '', /366 days/i);
});

test('clampPagination clamps invalid pages and oversized page sizes safely', () => {
  assert.deepEqual(clampPagination({ page: 0, pageSize: 500, maxPageSize: 50 }), {
    page: 1,
    pageSize: 50,
    offset: 0,
  });
  assert.deepEqual(clampPagination({ page: 3, pageSize: 20 }), {
    page: 3,
    pageSize: 20,
    offset: 40,
  });
});

test('computeCompletionPercent distinguishes zero-total from 0% completion', () => {
  assert.equal(computeCompletionPercent(0, 0), null);
  assert.equal(computeCompletionPercent(0, 4), 0);
  assert.equal(computeCompletionPercent(3, 4), 75);
  assert.equal(computeCompletionPercent(10, 4), 100);
});

test('buildCompletionTimeSeries generates daily buckets for <= 35 days and weekly buckets beyond', () => {
  const daily = buildCompletionTimeSeries({
    completedDateKeys: ['2026-05-01', '2026-05-01', '2026-05-03'],
    startKey: '2026-05-01',
    endKey: '2026-05-05',
  });
  assert.equal(daily.granularity, 'day');
  assert.equal(daily.points.length, 5);
  assert.equal(daily.points[0].count, 2);
  assert.equal(daily.points[1].count, 0);
  assert.equal(daily.points[2].count, 1);

  const weekly = buildCompletionTimeSeries({
    completedDateKeys: ['2026-01-01', '2026-01-02', '2026-01-09'],
    startKey: '2026-01-01',
    endKey: '2026-02-28',
  });
  assert.equal(weekly.granularity, 'week');
  assert.equal(weekly.points[0].count, 2);
  assert.equal(weekly.points[1].count, 1);
});

test('classifyTaskForMyTasks categorizes assigned, created, due_today, upcoming, overdue, completed accurately', () => {
  const overdueAssigned = classifyTaskForMyTasks({
    isAssignedToUser: true,
    isCreatedByUser: false,
    isDoneColumn: false,
    dueKey: '2026-05-09',
    todayKey: '2026-05-10',
  });
  assert.deepEqual(overdueAssigned, {
    assigned: true,
    created: false,
    due_today: false,
    upcoming: false,
    overdue: true,
    completed: false,
  });

  const dueTodayCreated = classifyTaskForMyTasks({
    isAssignedToUser: false,
    isCreatedByUser: true,
    isDoneColumn: false,
    dueKey: '2026-05-10',
    todayKey: '2026-05-10',
  });
  assert.equal(dueTodayCreated.due_today, true);
  assert.equal(dueTodayCreated.assigned, false);
  assert.equal(dueTodayCreated.created, true);

  const completedOverdueDate = classifyTaskForMyTasks({
    isAssignedToUser: true,
    isCreatedByUser: true,
    isDoneColumn: true,
    dueKey: '2026-05-01',
    todayKey: '2026-05-10',
  });
  assert.equal(completedOverdueDate.overdue, false);
  assert.equal(completedOverdueDate.completed, true);
  assert.equal(completedOverdueDate.assigned, false);
});
