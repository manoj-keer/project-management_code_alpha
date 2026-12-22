import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ROUTES,
  buildMonthGrid,
  filterRoutesByQuery,
  formatDateKey,
  getRouteMeta,
} from './routes';

test('getRouteMeta resolves root and known routes', () => {
  assert.equal(getRouteMeta('/')?.path, '/dashboard');
  assert.equal(getRouteMeta('/projects')?.label, 'Projects');
  assert.equal(getRouteMeta('/my-tasks/')?.label, 'My Tasks');
  assert.equal(getRouteMeta('/does-not-exist'), undefined);
});

test('filterRoutesByQuery matches label, keywords, and path', () => {
  assert.equal(filterRoutesByQuery(APP_ROUTES, '').length, APP_ROUTES.length);

  const themeMatches = filterRoutesByQuery(APP_ROUTES, 'dark mode');
  assert.ok(themeMatches.some((route) => route.path === '/settings'));

  const kanbanMatches = filterRoutesByQuery(APP_ROUTES, 'kanban');
  assert.ok(kanbanMatches.some((route) => route.path === '/projects'));

  const emptyMatches = filterRoutesByQuery(APP_ROUTES, 'zzzz-no-match');
  assert.equal(emptyMatches.length, 0);
});

test('buildMonthGrid returns 42 aligned calendar cells with accurate today flag', () => {
  const today = new Date(2026, 11, 21); // Dec 21, 2026
  const cells = buildMonthGrid(2026, 11, today);
  assert.equal(cells.length, 42);
  assert.equal(cells[0].date.getDay(), 0); // Sunday start

  const decDays = cells.filter((cell) => cell.inCurrentMonth);
  assert.equal(decDays.length, 31);

  const todayCells = cells.filter((cell) => cell.isToday);
  assert.equal(todayCells.length, 1);
  assert.equal(todayCells[0].isoKey, formatDateKey(today));
});
