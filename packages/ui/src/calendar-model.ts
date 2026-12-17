import { safeHref } from './html.js';
import type {
  UiCalendarEventSpec,
  UiCalendarSpec,
  UiCalendarView,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiPlainDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface UiCalendarCell {
  date: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  isFocused: boolean;
}

export interface UiCalendarAgendaGroup {
  date: string;
  events: UiCalendarEventSpec[];
}

export interface UiCalendarRescheduleResult {
  events: UiCalendarEventSpec[];
  event: UiCalendarEventSpec;
  previousStart: string;
  previousEnd: string;
  newStart: string;
  newEnd: string;
}

export interface UiCalendarState {
  view: UiCalendarView;
  focusDate: string;
  selectedDate: string | null;
  today: string;
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  events: UiCalendarEventSpec[];
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const VALID_VIEWS = new Set<UiCalendarView>(['month', 'week', 'day', 'agenda']);
const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);
const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function pad4(n: number): string {
  if (n < 10) return `000${n}`;
  if (n < 100) return `00${n}`;
  if (n < 1000) return `0${n}`;
  return String(n);
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Parses an ISO calendar date string (YYYY-MM-DD) strictly without timezone shifts.
 */
export function parseIsoDate(value: string): UiPlainDate | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCFullYear(year);
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Returns true if value is a valid YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

/**
 * Formats a plain calendar date struct as YYYY-MM-DD.
 */
export function formatIsoDate(date: UiPlainDate): string {
  return `${pad4(date.year)}-${pad2(date.month)}-${pad2(date.day)}`;
}

/**
 * Returns UTC epoch milliseconds at 00:00:00 for a valid ISO date.
 */
export function isoDateToUtcMs(isoDate: string): number {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return Number.NaN;
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  utc.setUTCFullYear(parsed.year);
  return utc.getTime();
}

/**
 * Compares two YYYY-MM-DD strings chronologically (-1, 0, 1).
 */
export function compareIsoDate(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Returns the number of days in a given Gregorian year and 1-based month.
 */
export function daysInCalendarMonth(year: number, month: number): number {
  const utc = new Date(Date.UTC(year, month, 0));
  utc.setUTCFullYear(month === 12 ? year + 1 : year);
  return utc.getUTCDate();
}

/**
 * Adds a signed integer number of days using UTC arithmetic.
 */
export function addCalendarDays(isoDate: string, days: number): string {
  const ms = isoDateToUtcMs(isoDate);
  if (!Number.isFinite(ms)) return isoDate;
  const next = new Date(ms + Math.trunc(days) * MS_PER_DAY);
  return formatIsoDate({
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  });
}

/**
 * Adds months to a calendar date, clamping month-end days cleanly (e.g., Jan 31 -> Feb 28/29).
 */
export function addCalendarMonths(isoDate: string, months: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + Math.trunc(months);
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInCalendarMonth(nextYear, nextMonth);
  const nextDay = Math.min(parsed.day, maxDay);
  return formatIsoDate({ year: nextYear, month: nextMonth, day: nextDay });
}

/**
 * Returns the signed whole-day difference (endIso - startIso).
 */
export function diffCalendarDays(startIso: string, endIso: string): number {
  const startMs = isoDateToUtcMs(startIso);
  const endMs = isoDateToUtcMs(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

/**
 * Returns day of week (0 = Sunday .. 6 = Saturday) for an ISO calendar date.
 */
export function getCalendarWeekday(isoDate: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const ms = isoDateToUtcMs(isoDate);
  if (!Number.isFinite(ms)) return 0;
  return new Date(ms).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Returns the start-of-week ISO date for isoDate given weekStartsOn (0=Sun..6=Sat).
 */
export function getStartOfCalendarWeek(isoDate: string, weekStartsOn = 0): string {
  const dow = getCalendarWeekday(isoDate);
  const start = ((Math.trunc(weekStartsOn) % 7) + 7) % 7;
  const offset = (dow - start + 7) % 7;
  return addCalendarDays(isoDate, -offset);
}

/**
 * Returns today's calendar date as YYYY-MM-DD in local wall-clock time or explicit fallback.
 */
export function getDefaultTodayIso(): string {
  const now = new Date();
  return formatIsoDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

/**
 * Resolves valid week-start integer 0..6.
 */
export function resolveWeekStartsOn(value?: number): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6) {
    return value as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  }
  return 0;
}

/**
 * Validates a UiCalendarSpec object structurally without DOM access.
 */
export function validateCalendarSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Calendar spec must be an object.' }],
    };
  }

  if (spec.view !== undefined && !VALID_VIEWS.has(spec.view as UiCalendarView)) {
    issues.push({
      path: 'view',
      code: 'INVALID_ENUM',
      message: 'Calendar view must be one of month, week, day, or agenda.',
    });
  }

  for (const key of ['focusDate', 'selectedDate', 'today'] as const) {
    const val = spec[key];
    if (val !== undefined && (typeof val !== 'string' || !isValidIsoDate(val))) {
      issues.push({
        path: key,
        code: 'INVALID_DATE',
        message: `${key} must be a valid YYYY-MM-DD date.`,
      });
    }
  }

  if (
    spec.weekStartsOn !== undefined &&
    (typeof spec.weekStartsOn !== 'number' ||
      !Number.isInteger(spec.weekStartsOn) ||
      spec.weekStartsOn < 0 ||
      spec.weekStartsOn > 6)
  ) {
    issues.push({
      path: 'weekStartsOn',
      code: 'INVALID_RANGE',
      message: 'weekStartsOn must be an integer between 0 and 6.',
    });
  }

  if (!Array.isArray(spec.events)) {
    issues.push({
      path: 'events',
      code: 'REQUIRED_ARRAY',
      message: 'events must be an array.',
    });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  spec.events.forEach((ev, idx) => {
    const prefix = `events[${idx}]`;
    if (!isRecord(ev)) {
      issues.push({ path: prefix, code: 'INVALID_ITEM', message: 'Event entry must be an object.' });
      return;
    }
    if (typeof ev.id !== 'string' || !ev.id.trim()) {
      issues.push({ path: `${prefix}.id`, code: 'REQUIRED_STRING', message: 'Event id must be a non-empty string.' });
    } else if (seenIds.has(ev.id)) {
      issues.push({ path: `${prefix}.id`, code: 'DUPLICATE_ID', message: `Duplicate event id "${ev.id}".` });
    } else {
      seenIds.add(ev.id);
    }

    if (typeof ev.title !== 'string' || !ev.title.trim()) {
      issues.push({ path: `${prefix}.title`, code: 'REQUIRED_STRING', message: 'Event title must be a non-empty string.' });
    }

    if (typeof ev.start !== 'string' || !isValidIsoDate(ev.start)) {
      issues.push({ path: `${prefix}.start`, code: 'INVALID_DATE', message: 'Event start must be a valid YYYY-MM-DD date.' });
    }

    if (ev.end !== undefined) {
      if (typeof ev.end !== 'string' || !isValidIsoDate(ev.end)) {
        issues.push({ path: `${prefix}.end`, code: 'INVALID_DATE', message: 'Event end must be a valid YYYY-MM-DD date.' });
      } else if (typeof ev.start === 'string' && isValidIsoDate(ev.start) && ev.end < ev.start) {
        issues.push({
          path: `${prefix}.end`,
          code: 'DATE_ORDER',
          message: 'Event end date cannot precede event start date.',
        });
      }
    }

    if (ev.tone !== undefined && !VALID_TONES.has(ev.tone as UiTone)) {
      issues.push({ path: `${prefix}.tone`, code: 'INVALID_ENUM', message: 'Invalid event tone.' });
    }

    if (typeof ev.href === 'string' && ev.href.trim() && !safeHref(ev.href)) {
      issues.push({ path: `${prefix}.href`, code: 'UNSAFE_URL', message: 'Event href uses a blocked protocol.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

function compareEvents(a: UiCalendarEventSpec, b: UiCalendarEventSpec): number {
  const aAll = Boolean(a.allDay || !a.startTime);
  const bAll = Boolean(b.allDay || !b.startTime);
  if (aAll !== bAll) return aAll ? -1 : 1;
  if (a.startTime && b.startTime && a.startTime !== b.startTime) {
    return a.startTime < b.startTime ? -1 : 1;
  }
  if (a.start !== b.start) return a.start < b.start ? -1 : 1;
  return a.title.localeCompare(b.title);
}

/**
 * Returns sorted events active on a specific ISO calendar date (supporting single-day and multi-day spans).
 */
export function getEventsForDate(
  events: readonly UiCalendarEventSpec[],
  isoDate: string,
): UiCalendarEventSpec[] {
  if (!isValidIsoDate(isoDate)) return [];
  const matches = events.filter((ev) => {
    if (!isValidIsoDate(ev.start)) return false;
    const end = ev.end && isValidIsoDate(ev.end) && ev.end >= ev.start ? ev.end : ev.start;
    return ev.start <= isoDate && isoDate <= end;
  });
  return matches.sort(compareEvents);
}

/**
 * Builds a 6x7 month matrix for focusDate aligned to weekStartsOn.
 */
export function buildMonthGrid(
  focusDate: string,
  weekStartsOn = 0,
  today?: string,
  selectedDate?: string | null,
): UiCalendarCell[][] {
  const parsed = parseIsoDate(focusDate) ?? parseIsoDate(getDefaultTodayIso())!;
  const monthStart = formatIsoDate({ year: parsed.year, month: parsed.month, day: 1 });
  const gridStart = getStartOfCalendarWeek(monthStart, weekStartsOn);
  const todayIso = today && isValidIsoDate(today) ? today : '';
  const selectedIso = selectedDate && isValidIsoDate(selectedDate) ? selectedDate : '';
  const focusedIso = formatIsoDate(parsed);

  const weeks: UiCalendarCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const row: UiCalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const iso = addCalendarDays(gridStart, w * 7 + d);
      const cellParsed = parseIsoDate(iso)!;
      row.push({
        date: iso,
        day: cellParsed.day,
        inCurrentMonth: cellParsed.year === parsed.year && cellParsed.month === parsed.month,
        isToday: Boolean(todayIso && iso === todayIso),
        isSelected: Boolean(selectedIso && iso === selectedIso),
        isFocused: iso === focusedIso,
      });
    }
    weeks.push(row);
  }
  return weeks;
}

/**
 * Builds the 7 consecutive ISO date strings for the week containing focusDate.
 */
export function buildWeekDays(focusDate: string, weekStartsOn = 0): string[] {
  const start = getStartOfCalendarWeek(focusDate, weekStartsOn);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(addCalendarDays(start, i));
  }
  return days;
}

/**
 * Groups events day-by-day across [startDate, endDate] inclusive for Agenda view.
 */
export function buildAgendaGroups(
  events: readonly UiCalendarEventSpec[],
  startDate: string,
  endDate: string,
): UiCalendarAgendaGroup[] {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || endDate < startDate) return [];
  const totalDays = Math.min(diffCalendarDays(startDate, endDate), 366);
  const groups: UiCalendarAgendaGroup[] = [];
  for (let i = 0; i <= totalDays; i++) {
    const date = addCalendarDays(startDate, i);
    const dayEvents = getEventsForDate(events, date);
    if (dayEvents.length > 0) {
      groups.push({ date, events: dayEvents });
    }
  }
  return groups;
}

/**
 * Immutably reschedules an event to newStartDate while preserving its original multi-day span duration.
 */
export function rescheduleCalendarEvent(
  events: readonly UiCalendarEventSpec[],
  eventId: string,
  newStartDate: string,
): UiCalendarRescheduleResult | null {
  if (!isValidIsoDate(newStartDate)) return null;
  const idx = events.findIndex((ev) => ev.id === eventId);
  if (idx < 0) return null;
  const existing = events[idx]!;
  if (!isValidIsoDate(existing.start)) return null;

  const previousEnd =
    existing.end && isValidIsoDate(existing.end) && existing.end >= existing.start
      ? existing.end
      : existing.start;
  const spanDays = Math.max(0, diffCalendarDays(existing.start, previousEnd));
  const nextEnd = spanDays > 0 ? addCalendarDays(newStartDate, spanDays) : undefined;

  const updated: UiCalendarEventSpec = {
    ...existing,
    start: newStartDate,
    ...(nextEnd ? { end: nextEnd } : {}),
  };
  if (!nextEnd) {
    delete updated.end;
  }

  const nextEvents = events.map((ev, i) => (i === idx ? updated : { ...ev }));
  return {
    events: nextEvents,
    event: updated,
    previousStart: existing.start,
    previousEnd,
    newStart: newStartDate,
    newEnd: nextEnd ?? newStartDate,
  };
}

/**
 * Creates a normalized snapshot state from a UiCalendarSpec.
 */
export function createCalendarState(spec: UiCalendarSpec): UiCalendarState {
  const today = spec.today && isValidIsoDate(spec.today) ? spec.today : getDefaultTodayIso();
  const focusDate =
    spec.focusDate && isValidIsoDate(spec.focusDate)
      ? spec.focusDate
      : spec.selectedDate && isValidIsoDate(spec.selectedDate)
        ? spec.selectedDate
        : today;
  const selectedDate =
    spec.selectedDate && isValidIsoDate(spec.selectedDate) ? spec.selectedDate : null;
  const view: UiCalendarView =
    spec.view && VALID_VIEWS.has(spec.view) ? spec.view : 'month';

  return {
    view,
    focusDate,
    selectedDate,
    today,
    weekStartsOn: resolveWeekStartsOn(spec.weekStartsOn),
    events: Array.isArray(spec.events) ? spec.events.map((ev) => ({ ...ev })) : [],
  };
}
