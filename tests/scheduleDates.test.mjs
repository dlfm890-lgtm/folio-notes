import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addCalendarDays, hasValidScheduleDates, layoutCalendarWeek, scheduleRange, shiftSchedule,
} from '../electron/modules/scheduleDates.mjs';

test('keep single dates, reject reversed edits, and move ranges by calendar days', () => {
  assert.equal(hasValidScheduleDates({ startDate: '2026-12-31', dueDate: '2027-01-02' }), true);
  assert.equal(hasValidScheduleDates({ startDate: '2026-12-31', dueDate: '2026-12-30' }), false);
  assert.equal(hasValidScheduleDates({ dueDate: '2026-02-29' }), false);
  assert.deepEqual(scheduleRange({ dueDate: '2026-12-29' }), { start: '2026-12-29', end: '2026-12-29' });
  assert.deepEqual(shiftSchedule({ startDate: '2026-12-31' }, '2026-12-31', '2027-01-01'), {
    startDate: '2027-01-01', dueDate: '',
  });
  assert.deepEqual(shiftSchedule({ startDate: '2026-12-31', dueDate: '2027-01-02' }, '2027-01-01', '2027-01-04'), {
    startDate: '2027-01-03', dueDate: '2027-01-05',
  });
  assert.equal(addCalendarDays('2028-02-29', 1), '2028-03-01');
});

test('clip multi-week events and assign separate lanes to overlapping inclusive spans', () => {
  const first = { name: 'first', start: '2026-12-22', end: '2027-01-02' };
  const second = { name: 'second', start: '2027-01-01', end: '2027-01-03' };
  assert.deepEqual(layoutCalendarWeek([first, second], '2026-12-27', '2027-01-02'), [
    { ...first, visibleStart: '2026-12-27', visibleEnd: '2027-01-02', lane: 0 },
    { ...second, visibleStart: '2027-01-01', visibleEnd: '2027-01-02', lane: 1 },
  ]);
  assert.deepEqual(layoutCalendarWeek([first, second], '2027-01-03', '2027-01-09'), [
    { ...second, visibleStart: '2027-01-03', visibleEnd: '2027-01-03', lane: 0 },
  ]);
});
