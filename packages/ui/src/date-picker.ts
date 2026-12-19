import {
  addCalendarDays,
  addCalendarMonths,
  buildMonthGrid,
  getDefaultTodayIso,
  getStartOfCalendarWeek,
  isoDateToUtcMs,
  isValidIsoDate,
  resolveWeekStartsOn,
} from './calendar-model.js';
import { escapeHtml, parseUiSpec, renderAttrs } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDatePickerMode,
  UiDatePickerSpec,
  UiDatePresetSpec,
  UiDateRangeValue,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDatePickerMode,
  UiDatePickerSpec,
  UiDatePresetSpec,
  UiDateRangeValue,
} from './types.js';

export interface UiDateChangeEvent {
  mode: UiDatePickerMode;
  value: string | null;
  range: UiDateRangeValue;
  presetId?: string;
}

export interface UiDatePickerState {
  mode: UiDatePickerMode;
  value: string | null;
  range: UiDateRangeValue;
  today: string;
  focusDate: string;
  open: boolean;
  activePresetId: string | null;
}

export interface DatePickerOptions extends UiDatePickerSpec {
  onChange?: (detail: UiDateChangeEvent) => void;
  onOpenChange?: (open: boolean) => void;
}

export interface DatePickerElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  mode?: UiDatePickerMode;
  value?: string;
  config?: string;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Normalizes a start/end date range so start <= end whenever both are present.
 */
export function normalizeDateRange(start: string | null, end: string | null): UiDateRangeValue {
  const s = start && isValidIsoDate(start) ? start : null;
  const e = end && isValidIsoDate(end) ? end : null;
  if (s && e && e < s) {
    return { start: e, end: s };
  }
  return { start: s, end: e };
}

/**
 * Checks if an ISO calendar date lies within optional [minDate, maxDate] inclusive bounds.
 */
export function isDateInBounds(isoDate: string, minDate?: string, maxDate?: string): boolean {
  if (!isValidIsoDate(isoDate)) return false;
  if (minDate && isValidIsoDate(minDate) && isoDate < minDate) return false;
  if (maxDate && isValidIsoDate(maxDate) && isoDate > maxDate) return false;
  return true;
}

/**
 * Resolves a static or relative date preset strictly in UTC against todayIso.
 */
export function resolveDatePreset(preset: UiDatePresetSpec, todayIso: string): UiDateRangeValue {
  const base = isValidIsoDate(todayIso) ? todayIso : getDefaultTodayIso();
  if (preset.start && isValidIsoDate(preset.start)) {
    const end = preset.end && isValidIsoDate(preset.end) ? preset.end : preset.start;
    return normalizeDateRange(preset.start, end);
  }
  const days =
    typeof preset.relativeDays === 'number' && Number.isFinite(preset.relativeDays)
      ? Math.max(0, Math.floor(preset.relativeDays))
      : 0;
  if (days === 0) {
    return { start: base, end: base };
  }
  if (preset.direction === 'future') {
    return { start: base, end: addCalendarDays(base, days) };
  }
  return { start: addCalendarDays(base, -days), end: base };
}

/**
 * Validates a UiDatePickerSpec structurally without DOM access.
 */
export function validateDatePickerSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Date picker spec must be an object.' }],
    };
  }
  if (spec.mode !== undefined && spec.mode !== 'single' && spec.mode !== 'range') {
    issues.push({ path: 'mode', code: 'INVALID_ENUM', message: 'mode must be "single" or "range".' });
  }
  for (const key of ['value', 'minDate', 'maxDate', 'today', 'focusDate'] as const) {
    const v = spec[key];
    if (v !== undefined && v !== null && (typeof v !== 'string' || !isValidIsoDate(v))) {
      issues.push({ path: key, code: 'INVALID_DATE', message: `${key} must be a valid YYYY-MM-DD date.` });
    }
  }
  if (
    typeof spec.minDate === 'string' &&
    typeof spec.maxDate === 'string' &&
    isValidIsoDate(spec.minDate) &&
    isValidIsoDate(spec.maxDate) &&
    spec.maxDate < spec.minDate
  ) {
    issues.push({ path: 'maxDate', code: 'DATE_ORDER', message: 'maxDate cannot precede minDate.' });
  }
  if (spec.range !== undefined) {
    if (!isRecord(spec.range)) {
      issues.push({ path: 'range', code: 'INVALID_ITEM', message: 'range must be an object.' });
    } else {
      for (const k of ['start', 'end'] as const) {
        const rv = spec.range[k];
        if (rv !== undefined && rv !== null && (typeof rv !== 'string' || !isValidIsoDate(rv))) {
          issues.push({ path: `range.${k}`, code: 'INVALID_DATE', message: `range.${k} must be a valid YYYY-MM-DD date.` });
        }
      }
    }
  }
  return { valid: issues.length === 0, issues };
}

function formatUtcLabel(isoDate: string, locale: string | undefined, opts: Intl.DateTimeFormatOptions): string {
  const ms = isoDateToUtcMs(isoDate);
  if (!Number.isFinite(ms)) return isoDate;
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', { timeZone: 'UTC', ...opts }).format(new Date(ms));
  } catch {
    return isoDate;
  }
}

function createInitialState(spec: UiDatePickerSpec): UiDatePickerState {
  const mode: UiDatePickerMode = spec.mode === 'range' ? 'range' : 'single';
  const today = spec.today && isValidIsoDate(spec.today) ? spec.today : getDefaultTodayIso();
  const value = spec.value && isValidIsoDate(spec.value) ? spec.value : null;
  const range = normalizeDateRange(spec.range?.start ?? null, spec.range?.end ?? null);
  const focusDate =
    spec.focusDate && isValidIsoDate(spec.focusDate)
      ? spec.focusDate
      : (mode === 'range' ? range.start : value) ?? today;

  return {
    mode,
    value,
    range,
    today,
    focusDate,
    open: Boolean(spec.open),
    activePresetId: null,
  };
}

function formatDisplayText(spec: UiDatePickerSpec, state: UiDatePickerState): string {
  if (state.mode === 'range') {
    if (state.range.start && state.range.end) return `${state.range.start} to ${state.range.end}`;
    if (state.range.start) return `${state.range.start} to ...`;
    return spec.placeholder ?? 'Select date range';
  }
  return state.value ?? spec.placeholder ?? 'Select date';
}

/**
 * Renders SSR-first accessible Date / Date-Range Picker HTML with relative presets and grid navigation.
 */
export function renderDatePickerHtml(
  spec: UiDatePickerSpec,
  overrideState?: UiDatePickerState,
  announcement = '',
): string {
  const state = overrideState ?? createInitialState(spec);
  const baseId = escapeHtml(spec.id ?? 'pui-dp');
  const labelText = spec.label ?? (state.mode === 'range' ? 'Date range' : 'Date');
  const triggerId = `${baseId}-trigger`;
  const popoverId = `${baseId}-popover`;
  const weekStartsOn = resolveWeekStartsOn(spec.weekStartsOn);
  const weeks = buildMonthGrid(state.focusDate, weekStartsOn, state.today, state.value);
  const firstRow = weeks[0] ?? [];
  const monthTitle = formatUtcLabel(state.focusDate, spec.locale, { month: 'long', year: 'numeric' });
  const presets = Array.isArray(spec.presets) ? spec.presets : [];
  const displayValue = formatDisplayText(spec, state);
  const hasValue = state.mode === 'range' ? Boolean(state.range.start) : Boolean(state.value);

  const presetsHtml =
    presets.length > 0
      ? `<div class="pui-dp-presets" role="group" aria-label="Quick presets">${presets
          .map((preset) =>
            `<button${renderAttrs({
              type: 'button',
              class: 'pui-dp-preset',
              'data-pui-dp-preset': preset.id,
              'aria-pressed': state.activePresetId === preset.id ? 'true' : 'false',
            })}>${escapeHtml(preset.label)}</button>`,
          )
          .join('')}</div>`
      : '';

  const weekdayHeaders = firstRow
    .map((cell) => {
      const shortName = formatUtcLabel(cell.date, spec.locale, { weekday: 'short' });
      return `<div role="columnheader" class="pui-dp-weekday">${escapeHtml(shortName)}</div>`;
    })
    .join('');

  const rowsHtml = weeks
    .map((row) => {
      const cellsHtml = row
        .map((cell) => {
          const disabled = !isDateInBounds(cell.date, spec.minDate, spec.maxDate);
          const isSelected =
            state.mode === 'single'
              ? cell.date === state.value
              : cell.date === state.range.start || cell.date === state.range.end;
          const isInRange =
            state.mode === 'range' &&
            Boolean(state.range.start && state.range.end && cell.date > state.range.start && cell.date < state.range.end);

          const classes = [
            'pui-dp-day',
            !cell.inCurrentMonth ? 'pui-dp-day--outside' : '',
            cell.isToday ? 'pui-dp-day--today' : '',
            isInRange ? 'pui-dp-day--in-range' : '',
            isSelected ? 'pui-dp-day--selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            `<button${renderAttrs({
              type: 'button',
              role: 'gridcell',
              class: classes,
              'data-pui-dp-date': cell.date,
              tabindex: cell.isFocused ? '0' : '-1',
              'aria-selected': isSelected ? 'true' : 'false',
              'aria-current': cell.isToday ? 'date' : undefined,
              disabled: disabled ? true : undefined,
              'aria-label': cell.date,
            })}>${cell.day}</button>`
          );
        })
        .join('');
      return `<div role="row" class="pui-dp-row">${cellsHtml}</div>`;
    })
    .join('');

  const hiddenInputs = spec.name
    ? state.mode === 'range'
      ? `<input type="hidden" name="${escapeHtml(spec.name)}Start" value="${escapeHtml(state.range.start ?? '')}" />` +
        `<input type="hidden" name="${escapeHtml(spec.name)}End" value="${escapeHtml(state.range.end ?? '')}" />`
      : `<input type="hidden" name="${escapeHtml(spec.name)}" value="${escapeHtml(state.value ?? '')}" />`
    : '';

  const clearBtn =
    spec.clearable && hasValue
      ? `<button${renderAttrs({
          type: 'button',
          class: 'pui-btn pui-btn--ghost',
          style: 'min-height:32px;padding:4px 8px;font-size:12px;',
          'data-pui-dp-clear': 'true',
          'aria-label': 'Clear selected date',
        })}>Clear</button>`
      : '';

  return (
    `<div${renderAttrs({
      id: spec.id,
      class: 'pui-surface pui-dp',
      'data-pui-dp': baseId,
      'data-theme': spec.theme,
      dir: spec.dir,
    })}>` +
    `<label for="${triggerId}" class="pui-dp-label">${escapeHtml(labelText)}</label>` +
    `${hiddenInputs}` +
    `<div class="pui-dp-control">` +
    `<button${renderAttrs({
      id: triggerId,
      type: 'button',
      class: 'pui-btn pui-btn--secondary pui-dp-trigger',
      'data-pui-dp-trigger': baseId,
      'aria-expanded': state.open ? 'true' : 'false',
      'aria-controls': popoverId,
    })}><span>${escapeHtml(displayValue)}</span>${renderUiIconSvg('calendar', 15)}</button>` +
    `${clearBtn}</div>` +
    `<div${renderAttrs({
      id: popoverId,
      class: 'pui-dp-popover',
      'data-pui-dp-popover': baseId,
      hidden: !state.open ? true : undefined,
      role: 'dialog',
      'aria-label': `${labelText} calendar`,
    })}>` +
    `${presetsHtml}` +
    `<div class="pui-dp-nav">` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      style: 'min-height:28px;padding:2px 8px;',
      'data-pui-dp-nav': '-1',
      'aria-label': 'Previous month',
    })}>${renderUiIconSvg('arrowLeft', 13)}</button>` +
    `<span class="pui-dp-month-title">${escapeHtml(monthTitle)}</span>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      style: 'min-height:28px;padding:2px 8px;',
      'data-pui-dp-nav': '1',
      'aria-label': 'Next month',
    })}>${renderUiIconSvg('arrowRight', 13)}</button>` +
    `</div>` +
    `<div role="grid" class="pui-dp-grid" aria-label="${escapeHtml(monthTitle)}">` +
    `<div role="row" class="pui-dp-row">${weekdayHeaders}</div>` +
    `${rowsHtml}</div></div>` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-dp-live>${escapeHtml(announcement)}</div>` +
    `</div>`
  );
}

/**
 * Interactive controller for @pallattu/ui/date-picker supporting single/range modes,
 * relative UTC presets, keyboard grid navigation, and outside click closing.
 */
export class DatePicker {
  private container: HTMLElement;
  private options: DatePickerOptions;
  private state: UiDatePickerState;
  private awaitingRangeEnd = false;
  private announcement = '';
  private destroyed = false;
  private lastInternalClick: Event | null = null;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.lastInternalClick = e;
    this.handleClick(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };
  private readonly onDocClickBound = (e: MouseEvent): void => {
    if (e === this.lastInternalClick || !this.state.open) return;
    const target = e.target as Node | null;
    if (target && !this.container.contains(target)) {
      this.close(false);
    }
  };

  constructor(target: HTMLElement | string, options: DatePickerOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('DatePicker target element not found.');
    this.container = el;
    this.options = { ...options };
    this.state = createInitialState(this.options);
    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    if (typeof document !== 'undefined') {
      document.addEventListener('click', this.onDocClickBound);
    }
    this.mount();
  }

  private mount(focusTarget?: string | 'trigger'): void {
    if (this.destroyed) return;
    this.container.innerHTML = renderDatePickerHtml(this.options, this.state, this.announcement);
    if (focusTarget === 'trigger') {
      this.container.querySelector<HTMLElement>('[data-pui-dp-trigger]')?.focus();
    } else if (focusTarget) {
      const cell = this.container.querySelector<HTMLElement>(
        `[data-pui-dp-date="${CSS.escape(focusTarget)}"]`,
      );
      cell?.focus();
    }
  }

  private emitChange(presetId?: string): void {
    this.options.onChange?.({
      mode: this.state.mode,
      value: this.state.value,
      range: { ...this.state.range },
      ...(presetId ? { presetId } : {}),
    });
  }

  private handleDatePick(isoDate: string): void {
    if (!isDateInBounds(isoDate, this.options.minDate, this.options.maxDate)) return;
    this.state.focusDate = isoDate;
    this.state.activePresetId = null;

    if (this.state.mode === 'single') {
      this.state.value = isoDate;
      this.state.open = false;
      this.announcement = `Selected ${isoDate}`;
      this.mount('trigger');
      this.options.onOpenChange?.(false);
      this.emitChange();
      return;
    }

    if (!this.awaitingRangeEnd || !this.state.range.start) {
      this.state.range = { start: isoDate, end: null };
      this.awaitingRangeEnd = true;
      this.announcement = `Range start ${isoDate}`;
      this.mount(isoDate);
      return;
    }

    this.state.range = normalizeDateRange(this.state.range.start, isoDate);
    this.awaitingRangeEnd = false;
    this.state.open = false;
    this.announcement = `Selected range ${this.state.range.start} to ${this.state.range.end}`;
    this.mount('trigger');
    this.options.onOpenChange?.(false);
    this.emitChange();
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-pui-dp-trigger]')) {
      if (this.state.open) {
        this.close();
      } else {
        this.open();
      }
      return;
    }

    if (target.closest('[data-pui-dp-clear]')) {
      this.clear();
      return;
    }

    const navBtn = target.closest<HTMLElement>('[data-pui-dp-nav]');
    if (navBtn) {
      const delta = navBtn.getAttribute('data-pui-dp-nav') === '-1' ? -1 : 1;
      this.state.focusDate = addCalendarMonths(this.state.focusDate, delta);
      this.mount();
      return;
    }

    const presetBtn = target.closest<HTMLElement>('[data-pui-dp-preset]');
    if (presetBtn) {
      const presetId = presetBtn.getAttribute('data-pui-dp-preset');
      if (presetId) this.applyPreset(presetId);
      return;
    }

    const dayBtn = target.closest<HTMLElement>('[data-pui-dp-date]');
    if (dayBtn && !(dayBtn as HTMLButtonElement).disabled) {
      const iso = dayBtn.getAttribute('data-pui-dp-date');
      if (iso && isValidIsoDate(iso)) {
        this.handleDatePick(iso);
      }
    }
  }

  private isRtl(): boolean {
    if (this.options.dir === 'rtl') return true;
    const root = this.container.querySelector<HTMLElement>('[data-pui-dp]');
    return root ? getComputedStyle(root).direction === 'rtl' : false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.state.open || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close(true);
      return;
    }

    const raw = (e.composedPath()[0] as HTMLElement | null) ?? (e.target as HTMLElement | null);
    const dateAttr = raw?.getAttribute('data-pui-dp-date');
    if (!dateAttr || !isValidIsoDate(dateAttr)) return;

    const rtl = this.isRtl();
    let nextFocus: string | null = null;
    if (e.key === 'ArrowRight') nextFocus = addCalendarDays(dateAttr, rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') nextFocus = addCalendarDays(dateAttr, rtl ? 1 : -1);
    else if (e.key === 'ArrowDown') nextFocus = addCalendarDays(dateAttr, 7);
    else if (e.key === 'ArrowUp') nextFocus = addCalendarDays(dateAttr, -7);
    else if (e.key === 'Home') nextFocus = getStartOfCalendarWeek(dateAttr, resolveWeekStartsOn(this.options.weekStartsOn));
    else if (e.key === 'End') nextFocus = addCalendarDays(getStartOfCalendarWeek(dateAttr, resolveWeekStartsOn(this.options.weekStartsOn)), 6);
    else if (e.key === 'PageDown') nextFocus = addCalendarMonths(dateAttr, e.shiftKey ? 12 : 1);
    else if (e.key === 'PageUp') nextFocus = addCalendarMonths(dateAttr, e.shiftKey ? -12 : -1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.handleDatePick(dateAttr);
      return;
    }

    if (nextFocus) {
      e.preventDefault();
      this.state.focusDate = nextFocus;
      this.mount(nextFocus);
    }
  }

  public open(): void {
    if (this.state.open) return;
    this.state.open = true;
    this.mount(this.state.focusDate);
    this.options.onOpenChange?.(true);
  }

  public close(restoreFocus = false): void {
    if (!this.state.open) return;
    this.state.open = false;
    this.awaitingRangeEnd = false;
    this.mount(restoreFocus ? 'trigger' : undefined);
    this.options.onOpenChange?.(false);
  }

  public setValue(isoDate: string | null): void {
    if (isoDate !== null && !isDateInBounds(isoDate, this.options.minDate, this.options.maxDate)) return;
    this.state.mode = 'single';
    this.state.value = isoDate;
    if (isoDate) this.state.focusDate = isoDate;
    this.state.activePresetId = null;
    this.mount();
    this.emitChange();
  }

  public setRange(start: string | null, end: string | null): void {
    this.state.mode = 'range';
    this.state.range = normalizeDateRange(start, end);
    if (this.state.range.start) this.state.focusDate = this.state.range.start;
    this.state.activePresetId = null;
    this.awaitingRangeEnd = false;
    this.mount();
    this.emitChange();
  }

  public applyPreset(presetId: string): boolean {
    const preset = this.options.presets?.find((p) => p.id === presetId);
    if (!preset) return false;
    const resolved = resolveDatePreset(preset, this.state.today);
    this.state.activePresetId = preset.id;
    this.awaitingRangeEnd = false;
    if (this.state.mode === 'single') {
      this.state.value = resolved.start;
    } else {
      this.state.range = resolved;
    }
    if (resolved.start) this.state.focusDate = resolved.start;
    this.state.open = false;
    this.announcement = `Applied preset ${preset.label}`;
    this.mount('trigger');
    this.options.onOpenChange?.(false);
    this.emitChange(preset.id);
    return true;
  }

  public clear(): void {
    this.state.value = null;
    this.state.range = { start: null, end: null };
    this.state.activePresetId = null;
    this.awaitingRangeEnd = false;
    this.announcement = 'Cleared date selection';
    this.mount('trigger');
    this.emitChange();
  }

  public getState(): UiDatePickerState {
    return { ...this.state, range: { ...this.state.range } };
  }

  public update(next: Partial<DatePickerOptions>): void {
    this.options = { ...this.options, ...next };
    const nextState = createInitialState({
      ...this.options,
      value: next.value !== undefined ? next.value : this.state.value,
      range: next.range !== undefined ? next.range : this.state.range,
      open: next.open !== undefined ? next.open : this.state.open,
    });
    this.state = nextState;
    this.mount();
  }

  public destroy(): void {
    this.destroyed = true;
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', this.onDocClickBound);
    }
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-date-picker>` supporting single/range attributes and reconnect safety.
 */
export class DatePickerElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'mode', 'value', 'config'];
  }

  private _options: DatePickerOptions = {};
  private _controller: DatePicker | null = null;
  private _preservedState: UiDatePickerState | null = null;

  public get options(): DatePickerOptions {
    return this._options;
  }

  public set options(value: DatePickerOptions) {
    this._options = value;
    this._preservedState = null;
    if (this.isConnected) {
      this.mountController(false);
    }
  }

  public connectedCallback(): void {
    injectUiStyles();
    this.mountController(false);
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

  private readSpecFromAttributes(): DatePickerOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiDatePickerSpec = {};
    if (rawConfig) {
      const candidate = parseUiSpec<UiDatePickerSpec>(rawConfig);
      if (candidate) parsed = candidate;
    }
    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const mode = this.getAttribute('mode');
    const valAttr = this.getAttribute('value');
    const base = Object.keys(this._options).length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      mode: mode === 'single' || mode === 'range' ? mode : this._preservedState?.mode ?? base.mode,
      value:
        valAttr && isValidIsoDate(valAttr)
          ? valAttr
          : this._preservedState?.value !== undefined
            ? this._preservedState.value
            : base.value,
      range: this._preservedState?.range ?? base.range,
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
    this._controller = new DatePicker(this, {
      ...spec,
      onChange: (detail) => {
        spec.onChange?.(detail);
        this.dispatchEvent(new CustomEvent('pui-date-change', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-date-picker>` once in browsers; safe no-op during SSR.
 */
export function registerDatePickerElement(tagName = 'pallattu-date-picker'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, DatePickerElement);
  }
  return true;
}

/** @deprecated Use `DatePicker` instead. */
export { DatePicker as PallattuDatePicker };
/** @deprecated Use `DatePickerElement` instead. */
export { DatePickerElement as PallattuDatePickerElement };
/** @deprecated Use `registerDatePickerElement` instead. */
export { registerDatePickerElement as registerPallattuDatePickerElement };
/** @deprecated Use `DatePickerOptions` instead. */
export type PallattuDatePickerOptions = DatePickerOptions;
/** @deprecated Use `DatePickerElementAttributes` instead. */
export type PallattuDatePickerElementAttributes = DatePickerElementAttributes;
