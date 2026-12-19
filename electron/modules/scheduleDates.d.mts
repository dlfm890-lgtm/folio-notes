type Dates = { startDate?: string; dueDate?: string };
type Range = { start: string; end: string };
export function isCalendarDate(value: unknown): value is string;
export function addCalendarDays(date: string, days: number): string;
export function hasValidScheduleDates(dates: Dates): boolean;
export function scheduleRange(dates?: Dates): Range | null;
export function shiftSchedule(dates: Dates | undefined, from: string, to: string): Dates;
export function layoutCalendarWeek<T extends Range>(
  ranges: T[], first: string, last: string,
): (T & { visibleStart: string; visibleEnd: string; lane: number })[];
