const DAY_MS = 86_400_000;

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function addCalendarDays(date, days) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

export function hasValidScheduleDates({ startDate, dueDate }) {
  return [startDate, dueDate].every(value => value === undefined || value === '' || isCalendarDate(value))
    && (!startDate || !dueDate || startDate <= dueDate);
}

export function scheduleRange({ startDate, dueDate } = {}) {
  const start = isCalendarDate(startDate) ? startDate : '';
  const end = isCalendarDate(dueDate) ? dueDate : '';
  if (!start && !end) return null;
  // Legacy inverted ranges still show on their deadline until the dates are edited.
  return { start: start && (!end || start <= end) ? start : end, end: end || start };
}

export function shiftSchedule(dates = {}, from, to) {
  const range = scheduleRange(dates);
  if (!range) return { dueDate: to };
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  return {
    startDate: isCalendarDate(dates.startDate) ? addCalendarDays(range.start, days) : '',
    dueDate: isCalendarDate(dates.dueDate) ? addCalendarDays(range.end, days) : '',
  };
}

export function layoutCalendarWeek(ranges, first, last) {
  const segments = ranges
    .filter(({ start, end }) => start <= last && end >= first)
    .map(range => ({
      ...range,
      visibleStart: range.start < first ? first : range.start,
      visibleEnd: range.end > last ? last : range.end,
    }))
    .sort((a, b) => a.visibleStart.localeCompare(b.visibleStart) || b.visibleEnd.localeCompare(a.visibleEnd));
  const laneEnds = [];
  return segments.map(segment => {
    const available = laneEnds.findIndex(end => end < segment.visibleStart);
    const lane = available < 0 ? laneEnds.length : available;
    laneEnds[lane] = segment.visibleEnd;
    return { ...segment, lane };
  });
}
