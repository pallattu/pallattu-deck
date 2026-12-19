import { escapeHtml, parseUiSpec, renderAttrs, safeHref } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiCalendarEventSpec,
  UiCalendarSpec,
  UiCalendarView,
  UiDirection,
  UiTheme,
  UiTone,
} from './types.js';
import {
  addCalendarDays,
  addCalendarMonths,
  buildAgendaGroups,
  buildMonthGrid,
  buildWeekDays,
  createCalendarState,
  daysInCalendarMonth,
  diffCalendarDays,
  formatIsoDate,
  getDefaultTodayIso,
  getEventsForDate,
  getStartOfCalendarWeek,
  isoDateToUtcMs,
  isValidIsoDate,
  parseIsoDate,
  rescheduleCalendarEvent,
  type UiCalendarState,
} from './calendar-model.js';

export * from './calendar-model.js';
export type {
  UiCalendarEventSpec,
  UiCalendarSpec,
  UiCalendarView,
} from './types.js';

export interface UiCalendarEventClickEvent {
  event: UiCalendarEventSpec;
  date?: string;
  view: UiCalendarView;
}

export interface UiCalendarDateSelectEvent {
  date: string;
  events: UiCalendarEventSpec[];
  view: UiCalendarView;
}

export interface UiCalendarViewChangeEvent {
  view: UiCalendarView;
  focusDate: string;
}

export interface UiCalendarRescheduleEvent {
  event: UiCalendarEventSpec;
  previousStart: string;
  previousEnd: string;
  newStart: string;
  newEnd: string;
}

export interface CalendarOptions extends UiCalendarSpec {
  onEventClick?: (detail: UiCalendarEventClickEvent) => void;
  onDateSelect?: (detail: UiCalendarDateSelectEvent) => void;
  onViewChange?: (detail: UiCalendarViewChangeEvent) => void;
  onNavigate?: (detail: { focusDate: string; view: UiCalendarView }) => void;
  onEventReschedule?: (detail: UiCalendarRescheduleEvent) => void;
}

export interface CalendarElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  view?: UiCalendarView;
  'focus-date'?: string;
  config?: string;
}

const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);
const VIEW_ORDER: readonly UiCalendarView[] = ['month', 'week', 'day', 'agenda'];
const VIEW_LABELS: Record<UiCalendarView, string> = {
  month: 'Month',
  week: 'Week',
  day: 'Day',
  agenda: 'Agenda',
};

function resolveTone(tone?: UiTone): UiTone {
  return tone && VALID_TONES.has(tone) ? tone : 'accent';
}

function formatUtcDate(
  isoDate: string,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
  fallback?: string,
): string {
  const ms = isoDateToUtcMs(isoDate);
  if (!Number.isFinite(ms)) return fallback ?? isoDate;
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      timeZone: 'UTC',
      ...options,
    }).format(new Date(ms));
  } catch {
    return fallback ?? isoDate;
  }
}

function formatPeriodTitle(
  view: UiCalendarView,
  focusDate: string,
  weekStartsOn: number,
  locale?: string,
): string {
  if (view === 'month') {
    return formatUtcDate(focusDate, locale, { month: 'long', year: 'numeric' }, focusDate);
  }
  if (view === 'day') {
    return formatUtcDate(
      focusDate,
      locale,
      { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
      focusDate,
    );
  }
  if (view === 'week') {
    const start = getStartOfCalendarWeek(focusDate, weekStartsOn);
    const end = addCalendarDays(start, 6);
    const startLbl = formatUtcDate(start, locale, { month: 'short', day: 'numeric' }, start);
    const endLbl = formatUtcDate(end, locale, { month: 'short', day: 'numeric', year: 'numeric' }, end);
    return `${startLbl} to ${endLbl}`;
  }
  return `Agenda (${formatUtcDate(focusDate, locale, { month: 'short', year: 'numeric' }, focusDate)})`;
}

function formatTimeRange(ev: UiCalendarEventSpec): string {
  if (ev.allDay || !ev.startTime) return 'All day';
  return ev.endTime ? `${ev.startTime} - ${ev.endTime}` : ev.startTime;
}

function renderEventChipHtml(ev: UiCalendarEventSpec, date: string): string {
  const tone = resolveTone(ev.tone);
  const href = safeHref(ev.href);
  const timeHtml = ev.startTime && !ev.allDay
    ? `<span class="pui-cal-event-time">${escapeHtml(ev.startTime)}</span>`
    : '';
  const body = `${timeHtml}<span class="pui-cal-event-title">${escapeHtml(ev.title)}</span>`;

  if (href) {
    return `<a${renderAttrs({
      class: `pui-cal-event pui-tone-${tone}`,
      href,
      'data-pui-cal-event': ev.id,
      'data-pui-cal-event-date': date,
    })}>${body}</a>`;
  }
  return `<button${renderAttrs({
    type: 'button',
    class: `pui-cal-event pui-tone-${tone}`,
    'data-pui-cal-event': ev.id,
    'data-pui-cal-event-date': date,
  })}>${body}</button>`;
}

function renderRichEventCardHtml(
  ev: UiCalendarEventSpec,
  date: string,
  allowReschedule: boolean,
): string {
  const tone = resolveTone(ev.tone);
  const href = safeHref(ev.href);
  const titleHtml = href
    ? `<a${renderAttrs({
        class: 'pui-cal-event-link',
        href,
        'data-pui-cal-event': ev.id,
        'data-pui-cal-event-date': date,
      })}>${escapeHtml(ev.title)}</a>`
    : `<button${renderAttrs({
        type: 'button',
        class: 'pui-btn pui-btn--ghost',
        style: 'padding:0;min-height:auto;justify-content:flex-start;text-align:start;font-weight:700;',
        'data-pui-cal-event': ev.id,
        'data-pui-cal-event-date': date,
      })}>${escapeHtml(ev.title)}</button>`;

  const metaParts: string[] = [formatTimeRange(ev)];
  if (ev.location) metaParts.push(ev.location);
  if (ev.end && ev.end > ev.start) {
    const span = diffCalendarDays(ev.start, ev.end) + 1;
    metaParts.push(`${span}d (${ev.start} to ${ev.end})`);
  }

  const badgeHtml = ev.badge
    ? `<span class="pui-badge pui-badge--sm pui-badge--subtle pui-tone-${tone}">${escapeHtml(ev.badge)}</span>`
    : '';

  const rescheduleHtml = allowReschedule
    ? `<div class="pui-cal-reschedule-btns">` +
      `<button${renderAttrs({
        type: 'button',
        class: 'pui-btn pui-btn--secondary',
        style: 'min-height:26px;padding:2px 8px;font-size:11px;',
        'data-pui-cal-shift': '-1',
        'data-pui-cal-event-id': ev.id,
        'aria-label': `Move ${ev.title} 1 day earlier`,
      })}>-1d</button>` +
      `<button${renderAttrs({
        type: 'button',
        class: 'pui-btn pui-btn--secondary',
        style: 'min-height:26px;padding:2px 8px;font-size:11px;',
        'data-pui-cal-shift': '1',
        'data-pui-cal-event-id': ev.id,
        'aria-label': `Move ${ev.title} 1 day later`,
      })}>+1d</button>` +
      `</div>`
    : '';

  return (
    `<article${renderAttrs({
      class: `pui-cal-agenda-card pui-tone-${tone}`,
      'data-pui-cal-card': ev.id,
    })}>` +
    `<div class="pui-cal-agenda-main">` +
    `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${titleHtml}${badgeHtml}</div>` +
    `<span class="pui-cal-agenda-meta">${escapeHtml(metaParts.join(' · '))}</span>` +
    (ev.description ? `<span class="pui-cal-agenda-meta">${escapeHtml(ev.description)}</span>` : '') +
    `</div>${rescheduleHtml}</article>`
  );
}

function renderMonthBodyHtml(
  state: UiCalendarState,
  locale: string | undefined,
  maxEventsPerDay: number,
): string {
  const weeks = buildMonthGrid(
    state.focusDate,
    state.weekStartsOn,
    state.today,
    state.selectedDate,
  );
  const firstRow = weeks[0] ?? [];
  const weekdayHeaders = firstRow
    .map((cell) => {
      const shortName = formatUtcDate(cell.date, locale, { weekday: 'short' }, cell.date);
      const longName = formatUtcDate(cell.date, locale, { weekday: 'long' }, cell.date);
      return `<div role="columnheader" class="pui-cal-weekday" aria-label="${escapeHtml(longName)}">${escapeHtml(shortName)}</div>`;
    })
    .join('');

  const rowsHtml = weeks
    .map((row) => {
      const cellsHtml = row
        .map((cell) => {
          const dayEvents = getEventsForDate(state.events, cell.date);
          const visible = dayEvents.slice(0, maxEventsPerDay);
          const overflow = Math.max(0, dayEvents.length - visible.length);
          const fullLabel = formatUtcDate(
            cell.date,
            locale,
            { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
            cell.date,
          );
          const cellClass = [
            'pui-cal-cell',
            !cell.inCurrentMonth ? 'pui-cal-cell--outside' : '',
            cell.isToday ? 'pui-cal-cell--today' : '',
            cell.isSelected ? 'pui-cal-cell--selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const eventsHtml = visible.map((ev) => renderEventChipHtml(ev, cell.date)).join('');
          const moreHtml =
            overflow > 0 ? `<span class="pui-cal-more">+${overflow} more</span>` : '';

          return (
            `<div${renderAttrs({
              role: 'gridcell',
              class: cellClass,
              'aria-selected': cell.isSelected ? 'true' : 'false',
            })}>` +
            `<div class="pui-cal-cell-header">` +
            `<button${renderAttrs({
              type: 'button',
              class: 'pui-cal-day-btn',
              'data-pui-cal-date': cell.date,
              tabindex: cell.isFocused ? '0' : '-1',
              'aria-current': cell.isToday ? 'date' : undefined,
              'aria-label': `${fullLabel}, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`,
            })}>${cell.day}</button>` +
            (dayEvents.length > 0
              ? `<span class="pui-cal-cell-count">${dayEvents.length}</span>`
              : '') +
            `</div>` +
            `<div class="pui-cal-cell-events">${eventsHtml}${moreHtml}</div>` +
            `</div>`
          );
        })
        .join('');
      return `<div role="row" class="pui-cal-row">${cellsHtml}</div>`;
    })
    .join('');

  return (
    `<div role="grid" class="pui-cal-grid" aria-label="Calendar dates">` +
    `<div role="row" class="pui-cal-weekdays">${weekdayHeaders}</div>` +
    `${rowsHtml}</div>`
  );
}

function renderWeekBodyHtml(
  state: UiCalendarState,
  locale: string | undefined,
  allowReschedule: boolean,
): string {
  const days = buildWeekDays(state.focusDate, state.weekStartsOn);
  const colsHtml = days
    .map((date) => {
      const dayEvents = getEventsForDate(state.events, date);
      const isToday = date === state.today;
      const isSelected = date === state.selectedDate;
      const label = formatUtcDate(date, locale, { weekday: 'short', month: 'short', day: 'numeric' }, date);
      const cardsHtml =
        dayEvents.length > 0
          ? dayEvents.map((ev) => renderRichEventCardHtml(ev, date, allowReschedule)).join('')
          : `<div class="pui-cal-empty" style="padding:10px;font-size:12px;">Free</div>`;

      return (
        `<section${renderAttrs({
          class: `pui-cal-week-col${isToday ? ' pui-cal-week-col--today' : ''}`,
          'data-pui-cal-week-day': date,
        })}>` +
        `<div class="pui-cal-week-col-header">` +
        `<button${renderAttrs({
          type: 'button',
          class: 'pui-btn pui-btn--ghost',
          style: 'padding:2px 6px;min-height:26px;font-size:12px;font-weight:700;',
          'data-pui-cal-date': date,
          'aria-pressed': isSelected ? 'true' : 'false',
        })}>${escapeHtml(label)}</button>` +
        `<span class="pui-cal-cell-count">${dayEvents.length}</span>` +
        `</div>` +
        `${cardsHtml}</section>`
      );
    })
    .join('');

  return `<div class="pui-cal-week">${colsHtml}</div>`;
}

function renderDayBodyHtml(
  state: UiCalendarState,
  locale: string | undefined,
  allowReschedule: boolean,
): string {
  const date = state.selectedDate || state.focusDate;
  const dayEvents = getEventsForDate(state.events, date);
  const heading = formatUtcDate(
    date,
    locale,
    { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
    date,
  );
  const cardsHtml =
    dayEvents.length > 0
      ? dayEvents.map((ev) => renderRichEventCardHtml(ev, date, allowReschedule)).join('')
      : `<div class="pui-cal-empty">No events scheduled for ${escapeHtml(heading)}.</div>`;

  return (
    `<div class="pui-cal-day-view">` +
    `<div class="pui-cal-agenda-group">` +
    `<h4 class="pui-cal-agenda-date">${escapeHtml(heading)}</h4>` +
    `<div class="pui-cal-agenda-list">${cardsHtml}</div>` +
    `</div></div>`
  );
}

/**
 * Renders an SSR-safe accessible agenda list for events within the active month window.
 */
export function renderCalendarAgendaHtml(spec: UiCalendarSpec): string {
  const state = createCalendarState(spec);
  const parsed = parseIsoDate(state.focusDate) ?? parseIsoDate(getDefaultTodayIso())!;
  const startDate = formatIsoDate({ year: parsed.year, month: parsed.month, day: 1 });
  const endDate = formatIsoDate({
    year: parsed.year,
    month: parsed.month,
    day: daysInCalendarMonth(parsed.year, parsed.month),
  });
  const groups = buildAgendaGroups(state.events, startDate, endDate);
  const allowReschedule = Boolean(spec.allowReschedule);

  if (groups.length === 0) {
    return `<div class="pui-cal-agenda"><div class="pui-cal-empty">No events scheduled in this period.</div></div>`;
  }

  const groupsHtml = groups
    .map((group) => {
      const heading = formatUtcDate(
        group.date,
        spec.locale,
        { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' },
        group.date,
      );
      const cards = group.events
        .map((ev) => renderRichEventCardHtml(ev, group.date, allowReschedule))
        .join('');
      return (
        `<section class="pui-cal-agenda-group" aria-label="${escapeHtml(heading)}">` +
        `<h4 class="pui-cal-agenda-date">${escapeHtml(heading)}</h4>` +
        `<div class="pui-cal-agenda-list">${cards}</div>` +
        `</section>`
      );
    })
    .join('');

  return `<div class="pui-cal-agenda">${groupsHtml}</div>`;
}

/**
 * Renders an SSR-first, accessible Calendar & Agenda component HTML string.
 */
export function renderCalendarHtml(
  spec: UiCalendarSpec,
  announcement = '',
): string {
  const state = createCalendarState(spec);
  const allowReschedule = Boolean(spec.allowReschedule);
  const maxEventsPerDay =
    typeof spec.maxEventsPerDay === 'number' && spec.maxEventsPerDay >= 1
      ? Math.floor(spec.maxEventsPerDay)
      : 3;
  const headingId = `${escapeHtml(spec.id ?? 'pui-cal')}-title`;
  const titleText = formatPeriodTitle(state.view, state.focusDate, state.weekStartsOn, spec.locale);

  const viewsHtml = VIEW_ORDER.map((view) =>
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-cal-view-btn',
      'data-pui-cal-view': view,
      'aria-pressed': state.view === view ? 'true' : 'false',
    })}>${VIEW_LABELS[view]}</button>`,
  ).join('');

  let bodyHtml = '';
  if (state.view === 'month') {
    bodyHtml = renderMonthBodyHtml(state, spec.locale, maxEventsPerDay);
  } else if (state.view === 'week') {
    bodyHtml = renderWeekBodyHtml(state, spec.locale, allowReschedule);
  } else if (state.view === 'day') {
    bodyHtml = renderDayBodyHtml(state, spec.locale, allowReschedule);
  } else {
    bodyHtml = renderCalendarAgendaHtml({
      ...spec,
      view: 'agenda',
      focusDate: state.focusDate,
      selectedDate: state.selectedDate ?? undefined,
      today: state.today,
      weekStartsOn: state.weekStartsOn,
      events: state.events,
    });
  }

  return (
    `<section${renderAttrs({
      id: spec.id,
      class: 'pui-surface pui-calendar',
      'data-pui-calendar': 'true',
      'data-pui-cal-view-active': state.view,
      'data-theme': spec.theme,
      dir: spec.dir,
      'aria-labelledby': headingId,
    })}>` +
    `<header class="pui-cal-toolbar">` +
    `<div class="pui-cal-nav">` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      style: 'min-height:30px;padding:4px 8px;',
      'data-pui-cal-nav': '-1',
      'aria-label': `Previous ${state.view === 'agenda' ? 'month' : state.view}`,
    })}>${renderUiIconSvg('arrowLeft', 14)}</button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      style: 'min-height:30px;padding:4px 10px;font-size:12px;',
      'data-pui-cal-today': 'true',
    })}>Today</button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      style: 'min-height:30px;padding:4px 8px;',
      'data-pui-cal-nav': '1',
      'aria-label': `Next ${state.view === 'agenda' ? 'month' : state.view}`,
    })}>${renderUiIconSvg('arrowRight', 14)}</button>` +
    `<h3 id="${headingId}" class="pui-cal-title">${escapeHtml(titleText)}</h3>` +
    `</div>` +
    `<div class="pui-cal-views" role="group" aria-label="Calendar view">${viewsHtml}</div>` +
    `</header>` +
    `${bodyHtml}` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-cal-live>${escapeHtml(announcement)}</div>` +
    `</section>`
  );
}

/**
 * Interactive controller for @pallattu/ui/calendar supporting month/week/day/agenda views,
 * UTC-safe navigation, roving tabindex keyboard grid navigation, and event rescheduling.
 */
export class Calendar {
  private container: HTMLElement;
  private options: CalendarOptions;
  private state: UiCalendarState;
  private announcement = '';
  private destroyed = false;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.handleClick(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };

  constructor(target: HTMLElement | string, options: CalendarOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('Calendar target element not found.');
    this.container = el;
    this.options = { ...options, events: [...options.events] };
    this.state = createCalendarState(this.options);
    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    this.mount();
  }

  private mount(focusDateToRestore?: string): void {
    if (this.destroyed) return;
    this.container.innerHTML = renderCalendarHtml(
      {
        ...this.options,
        view: this.state.view,
        focusDate: this.state.focusDate,
        selectedDate: this.state.selectedDate ?? undefined,
        today: this.state.today,
        weekStartsOn: this.state.weekStartsOn,
        events: this.state.events,
      },
      this.announcement,
    );

    if (focusDateToRestore) {
      const btn = this.container.querySelector<HTMLElement>(
        `[data-pui-cal-date="${CSS.escape(focusDateToRestore)}"]`,
      );
      if (btn) {
        btn.focus();
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  }

  private isRtl(): boolean {
    if (this.options.dir === 'rtl') return true;
    const root = this.container.querySelector<HTMLElement>('[data-pui-calendar]');
    return root ? getComputedStyle(root).direction === 'rtl' : false;
  }

  private stepFocusDate(delta: -1 | 1): string {
    if (this.state.view === 'week') {
      return addCalendarDays(this.state.focusDate, delta * 7);
    }
    if (this.state.view === 'day') {
      return addCalendarDays(this.state.focusDate, delta);
    }
    return addCalendarMonths(this.state.focusDate, delta);
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const viewBtn = target.closest<HTMLElement>('[data-pui-cal-view]');
    if (viewBtn) {
      const nextView = viewBtn.getAttribute('data-pui-cal-view') as UiCalendarView;
      if (VIEW_ORDER.includes(nextView)) {
        this.setView(nextView);
      }
      return;
    }

    const navBtn = target.closest<HTMLElement>('[data-pui-cal-nav]');
    if (navBtn) {
      const delta = navBtn.getAttribute('data-pui-cal-nav') === '-1' ? -1 : 1;
      this.navigate(delta);
      return;
    }

    if (target.closest('[data-pui-cal-today]')) {
      this.goToToday();
      return;
    }

    const shiftBtn = target.closest<HTMLElement>('[data-pui-cal-shift]');
    if (shiftBtn) {
      const eventId = shiftBtn.getAttribute('data-pui-cal-event-id');
      const delta = Number(shiftBtn.getAttribute('data-pui-cal-shift') ?? '0');
      if (eventId && Number.isFinite(delta) && delta !== 0) {
        this.shiftEvent(eventId, delta);
      }
      return;
    }

    const eventEl = target.closest<HTMLElement>('[data-pui-cal-event]');
    if (eventEl) {
      const eventId = eventEl.getAttribute('data-pui-cal-event');
      const date = eventEl.getAttribute('data-pui-cal-event-date') ?? undefined;
      const ev = this.state.events.find((item) => item.id === eventId);
      if (ev) {
        this.options.onEventClick?.({ event: { ...ev }, date, view: this.state.view });
      }
      return;
    }

    const dateBtn = target.closest<HTMLElement>('[data-pui-cal-date]');
    if (dateBtn) {
      const iso = dateBtn.getAttribute('data-pui-cal-date');
      if (iso && isValidIsoDate(iso)) {
        this.selectDate(iso);
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented || this.state.view !== 'month') return;
    const rawTarget = (e.composedPath()[0] as HTMLElement | null) ?? (e.target as HTMLElement | null);
    if (!rawTarget || rawTarget.matches(':read-write, select, input, textarea')) return;

    const dateAttr = rawTarget.getAttribute('data-pui-cal-date');
    if (!dateAttr || !isValidIsoDate(dateAttr)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    const rtl = this.isRtl();
    let nextFocus: string | null = null;

    if (e.key === 'ArrowRight') {
      nextFocus = addCalendarDays(dateAttr, rtl ? -1 : 1);
    } else if (e.key === 'ArrowLeft') {
      nextFocus = addCalendarDays(dateAttr, rtl ? 1 : -1);
    } else if (e.key === 'ArrowDown') {
      nextFocus = addCalendarDays(dateAttr, 7);
    } else if (e.key === 'ArrowUp') {
      nextFocus = addCalendarDays(dateAttr, -7);
    } else if (e.key === 'Home') {
      nextFocus = getStartOfCalendarWeek(dateAttr, this.state.weekStartsOn);
    } else if (e.key === 'End') {
      nextFocus = addCalendarDays(getStartOfCalendarWeek(dateAttr, this.state.weekStartsOn), 6);
    } else if (e.key === 'PageDown') {
      nextFocus = addCalendarMonths(dateAttr, e.shiftKey ? 12 : 1);
    } else if (e.key === 'PageUp') {
      nextFocus = addCalendarMonths(dateAttr, e.shiftKey ? -12 : -1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.selectDate(dateAttr, true);
      return;
    }

    if (nextFocus) {
      e.preventDefault();
      this.state.focusDate = nextFocus;
      this.announcement = `Focused ${nextFocus}`;
      this.mount(nextFocus);
    }
  }

  /**
   * Switches calendar view mode cleanly.
   */
  public setView(view: UiCalendarView): void {
    if (!VIEW_ORDER.includes(view) || this.state.view === view) return;
    this.state.view = view;
    this.announcement = `Switched to ${VIEW_LABELS[view]} view`;
    this.mount();
    this.options.onViewChange?.({ view, focusDate: this.state.focusDate });
  }

  /**
   * Moves period focus backwards (-1) or forwards (1).
   */
  public navigate(delta: -1 | 1): void {
    this.state.focusDate = this.stepFocusDate(delta);
    this.announcement = formatPeriodTitle(
      this.state.view,
      this.state.focusDate,
      this.state.weekStartsOn,
      this.options.locale,
    );
    this.mount();
    this.options.onNavigate?.({ focusDate: this.state.focusDate, view: this.state.view });
  }

  /**
   * Navigates and selects today's date (or the configured today reference date).
   */
  public goToToday(): void {
    const todayIso =
      this.options.today && isValidIsoDate(this.options.today)
        ? this.options.today
        : getDefaultTodayIso();
    this.state.today = todayIso;
    this.state.focusDate = todayIso;
    this.state.selectedDate = todayIso;
    this.announcement = `Jumped to ${todayIso}`;
    this.mount();
    this.options.onDateSelect?.({
      date: todayIso,
      events: getEventsForDate(this.state.events, todayIso),
      view: this.state.view,
    });
  }

  /**
   * Selects a calendar date and focuses it.
   */
  public selectDate(isoDate: string, preserveFocus = false): void {
    if (!isValidIsoDate(isoDate)) return;
    this.state.focusDate = isoDate;
    this.state.selectedDate = isoDate;
    const events = getEventsForDate(this.state.events, isoDate);
    this.announcement = `Selected ${isoDate}, ${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    this.mount(preserveFocus ? isoDate : undefined);
    this.options.onDateSelect?.({ date: isoDate, events, view: this.state.view });
  }

  /**
   * Sets focusDate without changing selection.
   */
  public setFocusDate(isoDate: string): void {
    if (!isValidIsoDate(isoDate)) return;
    this.state.focusDate = isoDate;
    this.mount();
  }

  /**
   * Immutably moves an event to newStartDate while preserving its multi-day duration.
   */
  public rescheduleEvent(eventId: string, newStartDate: string): boolean {
    const result = rescheduleCalendarEvent(this.state.events, eventId, newStartDate);
    if (!result) return false;
    this.state.events = result.events;
    this.announcement = `Moved ${result.event.title} to ${result.newStart}`;
    this.mount();
    this.options.onEventReschedule?.({
      event: { ...result.event },
      previousStart: result.previousStart,
      previousEnd: result.previousEnd,
      newStart: result.newStart,
      newEnd: result.newEnd,
    });
    return true;
  }

  /**
   * Shifts an event's start date by deltaDays while preserving duration.
   */
  public shiftEvent(eventId: string, deltaDays: number): boolean {
    const ev = this.state.events.find((item) => item.id === eventId);
    if (!ev) return false;
    const targetDate = addCalendarDays(ev.start, deltaDays);
    return this.rescheduleEvent(eventId, targetDate);
  }

  /**
   * Returns a shallow copy of current calendar state.
   */
  public getState(): UiCalendarState {
    return {
      ...this.state,
      events: this.state.events.map((ev) => ({ ...ev })),
    };
  }

  /**
   * Updates calendar options and re-renders.
   */
  public update(nextOptions: Partial<CalendarOptions>): void {
    this.options = {
      ...this.options,
      ...nextOptions,
      events: nextOptions.events ? [...nextOptions.events] : this.state.events,
    };
    this.state = createCalendarState({
      ...this.options,
      view: nextOptions.view ?? this.state.view,
      focusDate: nextOptions.focusDate ?? this.state.focusDate,
      selectedDate:
        nextOptions.selectedDate !== undefined
          ? nextOptions.selectedDate
          : (this.state.selectedDate ?? undefined),
      today: nextOptions.today ?? this.state.today,
      weekStartsOn: nextOptions.weekStartsOn ?? this.state.weekStartsOn,
      events: this.options.events,
    });
    this.mount();
  }

  /**
   * Detaches event listeners and marks the controller destroyed.
   */
  public destroy(): void {
    this.destroyed = true;
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-calendar>` exposing Calendar over attributes or JS `.options`.
 */
export class CalendarElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'view', 'focus-date', 'config'];
  }

  private _options: CalendarOptions = { events: [] };
  private _controller: Calendar | null = null;
  private _preservedState: UiCalendarState | null = null;

  public get options(): CalendarOptions {
    return this._options;
  }

  public set options(value: CalendarOptions) {
    this._options = value;
    this._preservedState = null;
    if (this.isConnected) {
      this.mountController();
    }
  }

  public connectedCallback(): void {
    injectUiStyles();
    this.mountController();
  }

  public disconnectedCallback(): void {
    if (this._controller) {
      this._preservedState = this._controller.getState();
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'config') {
        this._preservedState = null;
        this.mountController(false);
      } else {
        this.mountController(true);
      }
    }
  }

  private readSpecFromAttributes(): CalendarOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiCalendarSpec = { events: [] };
    if (rawConfig) {
      const candidate = parseUiSpec<UiCalendarSpec>(rawConfig);
      if (candidate && Array.isArray(candidate.events)) {
        parsed = candidate;
      }
    }

    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const view = this.getAttribute('view');
    const focusDate = this.getAttribute('focus-date');
    const base = this._options.events.length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      view:
        view === 'month' || view === 'week' || view === 'day' || view === 'agenda'
          ? view
          : this._preservedState?.view ?? base.view,
      focusDate:
        focusDate && isValidIsoDate(focusDate)
          ? focusDate
          : this._preservedState?.focusDate ?? base.focusDate,
      selectedDate: this._preservedState?.selectedDate ?? base.selectedDate,
      events: this._preservedState?.events ?? base.events,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preservedState = this._controller.getState();
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preservedState = null;
    this._controller = new Calendar(this, {
      ...spec,
      onEventClick: (detail) => {
        spec.onEventClick?.(detail);
        this.dispatchEvent(new CustomEvent('pui-event-click', { detail, bubbles: true }));
      },
      onDateSelect: (detail) => {
        spec.onDateSelect?.(detail);
        this.dispatchEvent(new CustomEvent('pui-date-select', { detail, bubbles: true }));
      },
      onViewChange: (detail) => {
        spec.onViewChange?.(detail);
        this.dispatchEvent(new CustomEvent('pui-view-change', { detail, bubbles: true }));
      },
      onEventReschedule: (detail) => {
        spec.onEventReschedule?.(detail);
        this.dispatchEvent(new CustomEvent('pui-event-reschedule', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-calendar>` once in browsers; safe no-op during SSR.
 */
export function registerCalendarElement(tagName = 'pallattu-calendar'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, CalendarElement);
  }
  return true;
}

/** @deprecated Use `Calendar` instead. */
export { Calendar as PallattuCalendar };
/** @deprecated Use `CalendarElement` instead. */
export { CalendarElement as PallattuCalendarElement };
/** @deprecated Use `registerCalendarElement` instead. */
export { registerCalendarElement as registerPallattuCalendarElement };
/** @deprecated Use `CalendarOptions` instead. */
export type PallattuCalendarOptions = CalendarOptions;
/** @deprecated Use `CalendarElementAttributes` instead. */
export type PallattuCalendarElementAttributes = CalendarElementAttributes;
