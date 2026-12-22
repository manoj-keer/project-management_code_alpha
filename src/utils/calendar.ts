export interface CalendarCell {
  isoKey: string;
  dayOfMonth: number;
  monthIndex: number;
  year: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  weekdayIndex: number; // 0 (Sun) - 6 (Sat)
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getWeekdayOfKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function buildMonthCells(
  year: number,
  monthIndex: number,
  todayKey: string = toDateKey(),
): CalendarCell[] {
  const firstKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
  const startDayOfWeek = getWeekdayOfKey(firstKey);
  const gridStartKey = addDaysToKey(firstKey, -startDayOfWeek);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const isoKey = addDaysToKey(gridStartKey, i);
    const [cy, cm, cd] = isoKey.split('-').map(Number);
    cells.push({
      isoKey,
      dayOfMonth: cd,
      monthIndex: cm - 1,
      year: cy,
      inCurrentMonth: cy === year && cm - 1 === monthIndex,
      isToday: isoKey === todayKey,
      weekdayIndex: i % 7,
    });
  }
  return cells;
}

export function buildWeekCells(
  anchorKey: string,
  todayKey: string = toDateKey(),
): CalendarCell[] {
  const safeAnchor = isValidDateKey(anchorKey) ? anchorKey : todayKey;
  const dow = getWeekdayOfKey(safeAnchor);
  const sundayKey = addDaysToKey(safeAnchor, -dow);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const isoKey = addDaysToKey(sundayKey, i);
    const [cy, cm, cd] = isoKey.split('-').map(Number);
    cells.push({
      isoKey,
      dayOfMonth: cd,
      monthIndex: cm - 1,
      year: cy,
      inCurrentMonth: true,
      isToday: isoKey === todayKey,
      weekdayIndex: i,
    });
  }
  return cells;
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  deltaMonths: number,
): { year: number; monthIndex: number } {
  const dt = new Date(Date.UTC(year, monthIndex + deltaMonths, 1));
  return {
    year: dt.getUTCFullYear(),
    monthIndex: dt.getUTCMonth(),
  };
}

export function formatMonthHeading(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export function formatWeekRangeHeading(anchorKey: string): string {
  const cells = buildWeekCells(anchorKey);
  const first = cells[0];
  const last = cells[cells.length - 1];
  const fmtMonthDay = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const fmtFull = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const firstDate = new Date(Date.UTC(first.year, first.monthIndex, first.dayOfMonth));
  const lastDate = new Date(Date.UTC(last.year, last.monthIndex, last.dayOfMonth));

  if (first.year === last.year) {
    return `${fmtMonthDay.format(firstDate)} – ${fmtFull.format(lastDate)}`;
  }
  return `${fmtFull.format(firstDate)} – ${fmtFull.format(lastDate)}`;
}

export function diffDaysUtc(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
}

export function computeTimelineSpan(params: {
  startKey: string | null;
  dueKey: string | null;
  rangeStartKey: string;
  rangeEndKey: string;
}): { leftPercent: number; widthPercent: number } | null {
  const effectiveStart = params.startKey ?? params.dueKey;
  const effectiveEnd = params.dueKey ?? params.startKey;
  if (!effectiveStart || !effectiveEnd) return null;

  const totalDays = Math.max(1, diffDaysUtc(params.rangeStartKey, params.rangeEndKey) + 1);
  const rawStartOffset = diffDaysUtc(params.rangeStartKey, effectiveStart);
  const rawEndOffset = diffDaysUtc(params.rangeStartKey, effectiveEnd) + 1;

  if (rawEndOffset <= 0 || rawStartOffset >= totalDays) {
    return null;
  }

  const clampedStart = Math.max(0, rawStartOffset);
  const clampedEnd = Math.min(totalDays, rawEndOffset);
  const leftPercent = (clampedStart / totalDays) * 100;
  const widthPercent = Math.max(((clampedEnd - clampedStart) / totalDays) * 100, 1.5);

  return {
    leftPercent: Number(leftPercent.toFixed(2)),
    widthPercent: Number(Math.min(100 - leftPercent, widthPercent).toFixed(2)),
  };
}
