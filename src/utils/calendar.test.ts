import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDaysToKey,
  buildMonthCells,
  buildWeekCells,
  computeTimelineSpan,
  formatWeekRangeHeading,
  isValidDateKey,
  shiftMonth,
} from './calendar.ts';

test('isValidDateKey validates leap years and calendar bounds accurately', () => {
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('2025-02-29'), false);
  assert.equal(isValidDateKey('2026-04-31'), false);
  assert.equal(isValidDateKey('2026-12-31'), true);
});

test('buildMonthCells produces 42 cells across month/year boundaries and highlights todayKey', () => {
  const cells = buildMonthCells(2026, 0, '2026-01-15'); // Jan 2026 starts on Thursday
  assert.equal(cells.length, 42);
  assert.equal(cells[0].isoKey, '2025-12-28');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[4].isoKey, '2026-01-01');
  assert.equal(cells[4].inCurrentMonth, true);
  assert.equal(cells.find((c) => c.isoKey === '2026-01-15')?.isToday, true);
});

test('buildWeekCells handles DST and year boundaries without duplicating or skipping days', () => {
  // US DST spring forward week (March 8, 2026)
  const dstWeek = buildWeekCells('2026-03-10', '2026-03-10');
  assert.equal(dstWeek.length, 7);
  assert.deepEqual(
    dstWeek.map((c) => c.isoKey),
    [
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
      '2026-03-13',
      '2026-03-14',
    ],
  );

  // New Year boundary week
  const nyWeek = buildWeekCells('2026-01-01', '2026-01-01');
  assert.equal(nyWeek[0].isoKey, '2025-12-28');
  assert.equal(nyWeek[6].isoKey, '2026-01-03');
  assert.match(formatWeekRangeHeading('2026-01-01'), /Dec 28, 2025.*Jan 3, 2026/);
});

test('shiftMonth and addDaysToKey roll over year edges safely', () => {
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, monthIndex: 11 });
  assert.deepEqual(shiftMonth(2025, 11, 1), { year: 2026, monthIndex: 0 });
  assert.equal(addDaysToKey('2024-02-28', 2), '2024-03-01');
  assert.equal(addDaysToKey('2025-02-28', 1), '2025-03-01');
});

test('computeTimelineSpan calculates and clamps timeline bar coordinates accurately', () => {
  const span = computeTimelineSpan({
    startKey: '2026-05-05',
    dueKey: '2026-05-10',
    rangeStartKey: '2026-05-01',
    rangeEndKey: '2026-05-20',
  });
  assert.ok(span);
  assert.equal(span.leftPercent, 20);
  assert.equal(span.widthPercent, 30);

  const outOfRange = computeTimelineSpan({
    startKey: '2026-04-01',
    dueKey: '2026-04-10',
    rangeStartKey: '2026-05-01',
    rangeEndKey: '2026-05-20',
  });
  assert.equal(outOfRange, null);
});
