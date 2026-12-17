import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  addCalendarMonths,
  buildAgendaGroups,
  buildMonthGrid,
  buildWeekDays,
  diffCalendarDays,
  getCalendarWeekday,
  getEventsForDate,
  getStartOfCalendarWeek,
  isValidIsoDate,
  registerPallattuCalendarElement,
  renderCalendarAgendaHtml,
  renderCalendarHtml,
  rescheduleCalendarEvent,
  validateCalendarSpec,
} from '@pallattu/ui/calendar';

describe('@pallattu/ui/calendar UTC date math, layouts, and SSR rendering', () => {
  it('handles UTC date arithmetic, leap-year month-end clamping, and week boundaries without DST drift', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);

    expect(addCalendarDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addCalendarMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addCalendarMonths('2025-01-31', 1)).toBe('2025-02-28');
    expect(diffCalendarDays('2026-03-01', '2026-03-10')).toBe(9);

    // 2026-05-06 is a Wednesday (3)
    expect(getCalendarWeekday('2026-05-06')).toBe(3);
    expect(getStartOfCalendarWeek('2026-05-06', 0)).toBe('2026-05-03');
    expect(getStartOfCalendarWeek('2026-05-06', 1)).toBe('2026-05-04');

    const grid = buildMonthGrid('2026-05-06', 0, '2026-05-06', '2026-05-08');
    expect(grid).toHaveLength(6);
    expect(grid.every((row) => row.length === 7)).toBe(true);
    expect(grid.flat().some((cell) => cell.date === '2026-05-06' && cell.isToday && cell.isFocused)).toBe(true);
    expect(grid.flat().some((cell) => cell.date === '2026-05-08' && cell.isSelected)).toBe(true);

    const weekDays = buildWeekDays('2026-05-06', 1);
    expect(weekDays).toEqual([
      '2026-05-04',
      '2026-05-05',
      '2026-05-06',
      '2026-05-07',
      '2026-05-08',
      '2026-05-09',
      '2026-05-10',
    ]);
  });

  it('expands multi-day spans, builds agenda groups, and reschedules immutably while preserving span length', () => {
    const events = [
      { id: 'ev-multi', title: 'Maintenance Window', start: '2026-05-05', end: '2026-05-07', allDay: true },
      { id: 'ev-am', title: 'Dispatch Sync', start: '2026-05-06', startTime: '09:00', endTime: '09:30' },
      { id: 'ev-pm', title: 'Audit Handoff', start: '2026-05-06', startTime: '14:00' },
    ];

    const may6 = getEventsForDate(events, '2026-05-06');
    expect(may6.map((e) => e.id)).toEqual(['ev-multi', 'ev-am', 'ev-pm']);

    const groups = buildAgendaGroups(events, '2026-05-01', '2026-05-31');
    expect(groups.map((g) => g.date)).toEqual(['2026-05-05', '2026-05-06', '2026-05-07']);

    const rescheduled = rescheduleCalendarEvent(events, 'ev-multi', '2026-05-12');
    expect(rescheduled).not.toBeNull();
    expect(rescheduled!.newStart).toBe('2026-05-12');
    expect(rescheduled!.newEnd).toBe('2026-05-14');
    // Original input remains immutable
    expect(events[0]!.start).toBe('2026-05-05');
  });

  it('validates specs, escapes XSS payloads across views, and keeps element registration SSR-safe', () => {
    const invalid = validateCalendarSpec({
      view: 'month',
      focusDate: '2025-02-29',
      events: [{ id: 'a', title: 'Bad span', start: '2026-05-10', end: '2026-05-08', href: 'javascript:alert(1)' }],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.length).toBeGreaterThanOrEqual(3);

    const spec = {
      id: 'ops-cal',
      view: 'agenda' as const,
      focusDate: '2026-05-06',
      today: '2026-05-06',
      allowReschedule: true,
      events: [
        {
          id: 'ev-xss',
          title: '<img src=x onerror=alert(1)>Ops Review',
          start: '2026-05-06',
          href: 'javascript:alert(1)',
          badge: '<b>Urgent</b>',
        },
      ],
    };

    const agendaHtml = renderCalendarAgendaHtml(spec);
    expect(agendaHtml).not.toContain('<img src=x');
    expect(agendaHtml).not.toContain('javascript:');
    expect(agendaHtml).toContain('&lt;img src=x');
    expect(agendaHtml).toContain('data-pui-cal-shift="1"');

    const monthHtml = renderCalendarHtml({ ...spec, view: 'month' });
    expect(monthHtml).toContain('role="grid"');
    expect(monthHtml).toContain('aria-current="date"');

    const weekHtml = renderCalendarHtml({ ...spec, view: 'week' });
    expect(weekHtml).toContain('pui-cal-week');

    const dayHtml = renderCalendarHtml({ ...spec, view: 'day' });
    expect(dayHtml).toContain('pui-cal-day-view');

    expect(registerPallattuCalendarElement()).toBe(false);
  });
});
