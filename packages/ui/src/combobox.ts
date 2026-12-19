import { escapeHtml, parseUiSpec, renderAttrs } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiComboboxOptionSpec,
  UiComboboxSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type { UiComboboxOptionSpec, UiComboboxSpec } from './types.js';

export interface UiVirtualWindow {
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
  totalHeightPx: number;
}

export interface UiComboboxChangeEvent {
  values: string[];
  selectedOptions: UiComboboxOptionSpec[];
}

export interface ComboboxOptions extends UiComboboxSpec {
  loadOptions?: (query: string, signal: AbortSignal) => Promise<UiComboboxOptionSpec[]>;
  onChange?: (detail: UiComboboxChangeEvent) => void;
  onSearch?: (query: string) => void;
}

export interface ComboboxElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  multiple?: boolean | string;
  config?: string;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a UiComboboxSpec structurally without DOM access.
 */
export function validateComboboxSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Combobox spec must be an object.' }],
    };
  }
  if (!Array.isArray(spec.options)) {
    return {
      valid: false,
      issues: [{ path: 'options', code: 'REQUIRED_ARRAY', message: 'options must be an array.' }],
    };
  }
  const seenValues = new Set<string>();
  spec.options.forEach((opt, idx) => {
    const prefix = `options[${idx}]`;
    if (!isRecord(opt)) {
      issues.push({ path: prefix, code: 'INVALID_ITEM', message: 'Option must be an object.' });
      return;
    }
    if (typeof opt.value !== 'string' || !opt.value.trim()) {
      issues.push({ path: `${prefix}.value`, code: 'REQUIRED_STRING', message: 'Option value must be non-empty.' });
    } else if (seenValues.has(opt.value)) {
      issues.push({ path: `${prefix}.value`, code: 'DUPLICATE_VALUE', message: `Duplicate option "${opt.value}".` });
    } else {
      seenValues.add(opt.value);
    }
    if (typeof opt.label !== 'string' || !opt.label.trim()) {
      issues.push({ path: `${prefix}.label`, code: 'REQUIRED_STRING', message: 'Option label must be non-empty.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

/**
 * Filters combobox options case-insensitively across label, value, description, group, and keywords.
 */
export function filterComboboxOptions(
  options: readonly UiComboboxOptionSpec[],
  query: string,
): UiComboboxOptionSpec[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...options];
  return options.filter((opt) => {
    if (opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)) return true;
    if (opt.description?.toLowerCase().includes(q)) return true;
    if (opt.group?.toLowerCase().includes(q)) return true;
    return Array.isArray(opt.keywords) && opt.keywords.some((kw) => kw.toLowerCase().includes(q));
  });
}

/**
 * Computes deterministic virtualized window indices and spacer heights for fixed-row listboxes.
 */
export function computeVirtualWindow(
  totalCount: number,
  scrollTop: number,
  viewportHeight: number,
  itemHeight: number,
  overscan = 4,
): UiVirtualWindow {
  const count = Math.max(0, Math.floor(totalCount));
  const rowH = Math.max(20, Math.floor(itemHeight));
  const viewH = Math.max(rowH, Math.floor(viewportHeight));
  const totalHeightPx = count * rowH;
  if (count === 0) {
    return { startIndex: 0, endIndex: -1, topSpacerPx: 0, bottomSpacerPx: 0, totalHeightPx: 0 };
  }
  const safeScroll = Math.max(0, Math.min(scrollTop, Math.max(0, totalHeightPx - viewH)));
  const firstVisible = Math.floor(safeScroll / rowH);
  const visibleCount = Math.ceil(viewH / rowH);
  const startIndex = Math.max(0, firstVisible - overscan);
  const endIndex = Math.min(count - 1, firstVisible + visibleCount + overscan);
  const topSpacerPx = startIndex * rowH;
  const bottomSpacerPx = Math.max(0, (count - 1 - endIndex) * rowH);
  return { startIndex, endIndex, topSpacerPx, bottomSpacerPx, totalHeightPx };
}

function resolveSelectedValues(spec: UiComboboxSpec): string[] {
  if (Array.isArray(spec.values)) return [...spec.values];
  if (typeof spec.value === 'string' && spec.value) return [spec.value];
  return [];
}

function renderChipsHtml(
  selectedValues: readonly string[],
  options: readonly UiComboboxOptionSpec[],
  multiple: boolean,
): string {
  if (!multiple || selectedValues.length === 0) return '';
  return selectedValues
    .map((val) => {
      const opt = options.find((o) => o.value === val);
      const label = opt?.label ?? val;
      return (
        `<span class="pui-cb-chip" data-pui-cb-chip="${escapeHtml(val)}">` +
        `<span>${escapeHtml(label)}</span>` +
        `<button${renderAttrs({
          type: 'button',
          class: 'pui-cb-chip-remove',
          'data-pui-cb-remove': val,
          'aria-label': `Remove ${label}`,
        })}>x</button></span>`
      );
    })
    .join('');
}

function renderHiddenInputsHtml(name: string | undefined, selectedValues: readonly string[]): string {
  if (!name) return '';
  return selectedValues
    .map((val) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(val)}" />`)
    .join('');
}

function renderListboxInner(
  baseId: string,
  filtered: readonly UiComboboxOptionSpec[],
  selectedValues: ReadonlySet<string>,
  activeIndex: number,
  scrollTop: number,
  viewportHeight: number,
  itemHeight: number,
  emptyMessage: string,
  loading: boolean,
): string {
  if (loading) {
    return `<div style="padding:12px;text-align:center;font-size:12px;">Loading options...</div>`;
  }
  if (filtered.length === 0) {
    return `<div style="padding:12px;text-align:center;font-size:12px;">${escapeHtml(emptyMessage)}</div>`;
  }

  const win = computeVirtualWindow(filtered.length, scrollTop, viewportHeight, itemHeight);
  const rows: string[] = [];
  if (win.topSpacerPx > 0) {
    rows.push(`<div style="height:${win.topSpacerPx}px;" aria-hidden="true"></div>`);
  }
  for (let i = win.startIndex; i <= win.endIndex; i++) {
    const opt = filtered[i]!;
    const isSelected = selectedValues.has(opt.value);
    const isActive = i === activeIndex;
    rows.push(
      `<button${renderAttrs({
        id: `${baseId}-opt-${i}`,
        type: 'button',
        role: 'option',
        class: `pui-cb-option${isActive ? ' pui-cb-option--active' : ''}`,
        style: `height:${itemHeight}px;`,
        'data-pui-cb-option': opt.value,
        'data-pui-cb-index': String(i),
        'aria-selected': isSelected ? 'true' : 'false',
        disabled: opt.disabled ? true : undefined,
      })}><span>${escapeHtml(opt.label)}</span>` +
        (opt.description ? `<span style="font-size:11px;">${escapeHtml(opt.description)}</span>` : '') +
        `</button>`,
    );
  }
  if (win.bottomSpacerPx > 0) {
    rows.push(`<div style="height:${win.bottomSpacerPx}px;" aria-hidden="true"></div>`);
  }
  return rows.join('');
}

/**
 * Renders SSR-first virtualized Combobox / Multi-Select HTML with tag chips and ARIA combobox roles.
 */
export function renderComboboxHtml(
  spec: UiComboboxSpec,
  internal?: { query?: string; values?: string[]; open?: boolean; activeIndex?: number; scrollTop?: number; loading?: boolean },
): string {
  const baseId = escapeHtml(spec.id ?? 'pui-cb');
  const multiple = Boolean(spec.multiple);
  const query = internal?.query ?? '';
  const values = internal?.values ?? resolveSelectedValues(spec);
  const selectedSet = new Set(values);
  const options = Array.isArray(spec.options) ? spec.options : [];
  const filtered = filterComboboxOptions(options, query);
  const itemHeight = Math.max(24, Math.floor(spec.itemHeight ?? 36));
  const viewportHeight = Math.max(100, Math.floor(spec.viewportHeight ?? 220));
  const activeIndex = internal?.activeIndex ?? (filtered.length > 0 ? 0 : -1);
  const open = Boolean(internal?.open ?? spec.open);
  const activeOptId = open && activeIndex >= 0 ? `${baseId}-opt-${activeIndex}` : undefined;

  const inputValue = !multiple && values[0] && !query
    ? options.find((o) => o.value === values[0])?.label ?? values[0]
    : query;

  const listInner = renderListboxInner(
    baseId,
    filtered,
    selectedSet,
    activeIndex,
    internal?.scrollTop ?? 0,
    viewportHeight,
    itemHeight,
    spec.emptyMessage ?? 'No matching options.',
    Boolean(internal?.loading),
  );

  return (
    `<div${renderAttrs({
      id: spec.id,
      class: 'pui-surface pui-cb',
      'data-pui-cb': baseId,
      'data-theme': spec.theme,
      dir: spec.dir,
    })}>` +
    `<label for="${baseId}-input" class="pui-cb-label">${escapeHtml(spec.label ?? 'Select option')}</label>` +
    `<div data-pui-cb-hidden>${renderHiddenInputsHtml(spec.name, values)}</div>` +
    `<div class="pui-cb-box">` +
    `<div class="pui-cb-chips" data-pui-cb-chips>${renderChipsHtml(values, options, multiple)}</div>` +
    `<input${renderAttrs({
      id: `${baseId}-input`,
      type: 'text',
      class: 'pui-cb-input',
      role: 'combobox',
      placeholder: spec.placeholder ?? 'Search options...',
      value: inputValue,
      autocomplete: 'off',
      'aria-autocomplete': 'list',
      'aria-expanded': open ? 'true' : 'false',
      'aria-controls': `${baseId}-listbox`,
      'aria-activedescendant': activeOptId,
      'data-pui-cb-input': 'true',
    })} /></div>` +
    `<div${renderAttrs({
      id: `${baseId}-listbox`,
      role: 'listbox',
      class: 'pui-cb-listbox',
      style: `max-height:${viewportHeight}px;`,
      'aria-multiselectable': multiple ? 'true' : undefined,
      'data-pui-cb-listbox': 'true',
      hidden: !open ? true : undefined,
    })}>${listInner}</div>` +
    `<span class="pui-cb-status" aria-live="polite" data-pui-cb-status>${filtered.length} options${
      values.length > 0 ? ` (${values.length} selected)` : ''
    }</span>` +
    `</div>`
  );
}

/**
 * Interactive virtualized Combobox & Multi-Select controller supporting async AbortController fetches.
 */
export class Combobox {
  private container: HTMLElement;
  private options: ComboboxOptions;
  private baseId: string;
  private values: string[];
  private query = '';
  private openState = false;
  private activeIndex = 0;
  private scrollTop = 0;
  private loading = false;
  private filtered: UiComboboxOptionSpec[] = [];
  private knownOptions: UiComboboxOptionSpec[] = [];
  private abortController: AbortController | null = null;
  private requestSeq = 0;
  private destroyed = false;
  private lastInternalClick: Event | null = null;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.lastInternalClick = e;
    this.handleClick(e);
  };
  private readonly onInputBound = (e: Event): void => {
    this.handleInput(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };
  private readonly onDocClickBound = (e: MouseEvent): void => {
    if (e === this.lastInternalClick || !this.openState) return;
    const target = e.target as Node | null;
    if (target && !this.container.contains(target)) {
      this.close();
    }
  };
  private readonly onScrollBound = (): void => {
    const lb = this.getListbox();
    if (!lb) return;
    this.scrollTop = lb.scrollTop;
    this.refreshListboxOnly();
  };

  constructor(target: HTMLElement | string, options: ComboboxOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('Combobox target element not found.');
    this.container = el;
    this.options = { ...options, options: [...options.options] };
    this.knownOptions = [...options.options];
    this.baseId = this.options.id ?? `pui-cb-${Math.random().toString(36).slice(2, 8)}`;
    this.values = resolveSelectedValues(this.options);
    this.openState = Boolean(this.options.open);
    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('input', this.onInputBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    if (typeof document !== 'undefined') {
      document.addEventListener('click', this.onDocClickBound);
    }
    this.mount();
  }

  private getInput(): HTMLInputElement | null {
    return this.container.querySelector<HTMLInputElement>('[data-pui-cb-input]');
  }

  private getListbox(): HTMLElement | null {
    return this.container.querySelector<HTMLElement>('[data-pui-cb-listbox]');
  }

  private syncFiltered(): void {
    this.filtered = filterComboboxOptions(this.options.options, this.query);
    if (this.filtered.length === 0) {
      this.activeIndex = -1;
    } else if (this.activeIndex < 0 || this.activeIndex >= this.filtered.length) {
      this.activeIndex = 0;
    }
  }

  private refreshListboxOnly(): void {
    this.syncFiltered();
    const lb = this.getListbox();
    if (!lb) return;
    const itemHeight = Math.max(24, Math.floor(this.options.itemHeight ?? 36));
    const viewportHeight = Math.max(100, Math.floor(this.options.viewportHeight ?? 220));
    lb.innerHTML = renderListboxInner(
      this.baseId,
      this.filtered,
      new Set(this.values),
      this.activeIndex,
      this.scrollTop,
      viewportHeight,
      itemHeight,
      this.options.emptyMessage ?? 'No matching options.',
      this.loading,
    );
    lb.hidden = !this.openState;

    const inputEl = this.getInput();
    if (inputEl) {
      inputEl.setAttribute('aria-expanded', this.openState ? 'true' : 'false');
      if (this.openState && this.activeIndex >= 0) {
        inputEl.setAttribute('aria-activedescendant', `${this.baseId}-opt-${this.activeIndex}`);
      } else {
        inputEl.removeAttribute('aria-activedescendant');
      }
    }

    const statusEl = this.container.querySelector<HTMLElement>('[data-pui-cb-status]');
    if (statusEl) {
      statusEl.textContent = this.loading
        ? 'Searching options...'
        : `${this.filtered.length} options${this.values.length > 0 ? ` (${this.values.length} selected)` : ''}`;
    }
  }

  private refreshSelectionChrome(): void {
    const chipsEl = this.container.querySelector<HTMLElement>('[data-pui-cb-chips]');
    if (chipsEl) {
      chipsEl.innerHTML = renderChipsHtml(this.values, this.knownOptions, Boolean(this.options.multiple));
    }
    const hiddenEl = this.container.querySelector<HTMLElement>('[data-pui-cb-hidden]');
    if (hiddenEl) {
      hiddenEl.innerHTML = renderHiddenInputsHtml(this.options.name, this.values);
    }
  }

  private mount(): void {
    if (this.destroyed) return;
    this.getListbox()?.removeEventListener('scroll', this.onScrollBound);
    this.syncFiltered();
    this.container.innerHTML = renderComboboxHtml(
      { ...this.options, id: this.baseId },
      {
        query: this.query,
        values: this.values,
        open: this.openState,
        activeIndex: this.activeIndex,
        scrollTop: this.scrollTop,
        loading: this.loading,
      },
    );
    this.getListbox()?.addEventListener('scroll', this.onScrollBound);
  }

  private scrollActiveIntoView(): void {
    const lb = this.getListbox();
    if (!lb || this.activeIndex < 0) return;
    const itemHeight = Math.max(24, Math.floor(this.options.itemHeight ?? 36));
    const viewportHeight = Math.max(100, Math.floor(this.options.viewportHeight ?? 220));
    const itemTop = this.activeIndex * itemHeight;
    const itemBottom = itemTop + itemHeight;
    if (itemTop < lb.scrollTop) {
      lb.scrollTop = itemTop;
      this.scrollTop = lb.scrollTop;
    } else if (itemBottom > lb.scrollTop + viewportHeight) {
      lb.scrollTop = itemBottom - viewportHeight;
      this.scrollTop = lb.scrollTop;
    }
  }

  private toggleValue(val: string): void {
    const opt = this.filtered.find((o) => o.value === val) ?? this.knownOptions.find((o) => o.value === val);
    if (opt?.disabled) return;
    if (opt && !this.knownOptions.some((k) => k.value === opt.value)) {
      this.knownOptions.push(opt);
    }

    if (this.options.multiple) {
      if (this.values.includes(val)) {
        this.values = this.values.filter((v) => v !== val);
      } else {
        this.values = [...this.values, val];
      }
      this.query = '';
      const inputEl = this.getInput();
      if (inputEl) inputEl.value = '';
      this.refreshSelectionChrome();
      this.refreshListboxOnly();
    } else {
      this.values = [val];
      this.query = '';
      const inputEl = this.getInput();
      if (inputEl) inputEl.value = opt?.label ?? val;
      this.openState = false;
      this.refreshSelectionChrome();
      this.refreshListboxOnly();
    }

    this.emitChange();
  }

  private emitChange(): void {
    const selectedOptions = this.values.map(
      (v) => this.knownOptions.find((o) => o.value === v) ?? { value: v, label: v },
    );
    this.options.onChange?.({ values: [...this.values], selectedOptions });
  }

  private async runAsyncSearch(query: string): Promise<void> {
    if (!this.options.loadOptions) return;
    this.abortController?.abort();
    const ac = new AbortController();
    this.abortController = ac;
    const seq = ++this.requestSeq;
    this.loading = true;
    this.refreshListboxOnly();

    try {
      const results = await this.options.loadOptions(query, ac.signal);
      if (this.destroyed || ac.signal.aborted || seq !== this.requestSeq) return;
      this.options.options = [...results];
      for (const item of results) {
        if (!this.knownOptions.some((k) => k.value === item.value)) {
          this.knownOptions.push(item);
        }
      }
      this.loading = false;
      this.scrollTop = 0;
      const lb = this.getListbox();
      if (lb) lb.scrollTop = 0;
      this.refreshListboxOnly();
    } catch {
      if (!this.destroyed && !ac.signal.aborted && seq === this.requestSeq) {
        this.loading = false;
        this.refreshListboxOnly();
      }
    }
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const removeBtn = target.closest<HTMLElement>('[data-pui-cb-remove]');
    if (removeBtn) {
      const val = removeBtn.getAttribute('data-pui-cb-remove');
      if (val) {
        this.values = this.values.filter((v) => v !== val);
        this.refreshSelectionChrome();
        this.refreshListboxOnly();
        this.emitChange();
        this.getInput()?.focus();
      }
      return;
    }

    if (target.closest('[data-pui-cb-input]')) {
      this.open();
      return;
    }

    const optBtn = target.closest<HTMLElement>('[data-pui-cb-option]');
    if (optBtn) {
      const val = optBtn.getAttribute('data-pui-cb-option');
      if (val) this.toggleValue(val);
    }
  }

  private handleInput(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target?.matches('[data-pui-cb-input]')) return;
    this.query = (target as HTMLInputElement).value;
    this.openState = true;
    this.activeIndex = 0;
    this.scrollTop = 0;
    const lb = this.getListbox();
    if (lb) lb.scrollTop = 0;
    this.options.onSearch?.(this.query);
    if (this.options.loadOptions) {
      void this.runAsyncSearch(this.query);
    } else {
      this.refreshListboxOnly();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target?.matches('[data-pui-cb-input]')) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.openState) {
        this.open();
        return;
      }
      if (this.filtered.length > 0) {
        this.activeIndex = Math.min(this.filtered.length - 1, this.activeIndex + 1);
        this.scrollActiveIntoView();
        this.refreshListboxOnly();
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.openState && this.filtered.length > 0) {
        this.activeIndex = Math.max(0, this.activeIndex - 1);
        this.scrollActiveIntoView();
        this.refreshListboxOnly();
      }
      return;
    }
    if (e.key === 'Enter') {
      if (e.isComposing || e.keyCode === 229) return;
      if (this.openState && this.activeIndex >= 0 && this.filtered[this.activeIndex]) {
        e.preventDefault();
        this.toggleValue(this.filtered[this.activeIndex]!.value);
      }
      return;
    }
    if (e.key === 'Backspace' && this.options.multiple && this.query === '' && this.values.length > 0) {
      this.values = this.values.slice(0, -1);
      this.refreshSelectionChrome();
      this.refreshListboxOnly();
      this.emitChange();
      return;
    }
    if (e.key === 'Escape' && this.openState) {
      e.preventDefault();
      this.close();
    }
  }

  public open(): void {
    if (this.openState) return;
    this.openState = true;
    this.refreshListboxOnly();
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.refreshListboxOnly();
  }

  public setValues(values: readonly string[]): void {
    this.values = [...values];
    this.refreshSelectionChrome();
    this.refreshListboxOnly();
    this.emitChange();
  }

  public getValues(): string[] {
    return [...this.values];
  }

  public setOptions(options: readonly UiComboboxOptionSpec[]): void {
    this.options.options = [...options];
    for (const item of options) {
      if (!this.knownOptions.some((k) => k.value === item.value)) {
        this.knownOptions.push(item);
      }
    }
    this.refreshListboxOnly();
  }

  public clear(): void {
    this.values = [];
    this.query = '';
    const inputEl = this.getInput();
    if (inputEl) inputEl.value = '';
    this.refreshSelectionChrome();
    this.refreshListboxOnly();
    this.emitChange();
  }

  public update(next: Partial<ComboboxOptions>): void {
    this.options = {
      ...this.options,
      ...next,
      options: next.options ? [...next.options] : this.options.options,
    };
    if (next.options) {
      this.knownOptions = [...next.options];
    }
    if (next.values !== undefined) {
      this.values = [...next.values];
    }
    this.mount();
  }

  public destroy(): void {
    this.destroyed = true;
    this.abortController?.abort();
    this.getListbox()?.removeEventListener('scroll', this.onScrollBound);
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('input', this.onInputBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', this.onDocClickBound);
    }
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-combobox>` supporting chips, virtualization, and reconnect state.
 */
export class ComboboxElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'multiple', 'config'];
  }

  private _options: ComboboxOptions = { options: [] };
  private _controller: Combobox | null = null;
  private _preservedValues: string[] | null = null;

  public get options(): ComboboxOptions {
    return this._options;
  }

  public set options(value: ComboboxOptions) {
    this._options = value;
    this._preservedValues = null;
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
      this._preservedValues = this._controller.getValues();
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'config') {
        this._preservedValues = null;
        this.mountController(false);
      } else {
        this.mountController(true);
      }
    }
  }

  private readSpecFromAttributes(): ComboboxOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiComboboxSpec = { options: [] };
    if (rawConfig) {
      const candidate = parseUiSpec<UiComboboxSpec>(rawConfig);
      if (candidate && Array.isArray(candidate.options)) parsed = candidate;
    }
    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const multAttr = this.getAttribute('multiple');
    const base = this._options.options.length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      multiple: multAttr !== null ? multAttr !== 'false' : base.multiple,
      values: this._preservedValues ?? base.values,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preservedValues = this._controller.getValues();
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preservedValues = null;
    this._controller = new Combobox(this, {
      ...spec,
      onChange: (detail) => {
        spec.onChange?.(detail);
        this.dispatchEvent(new CustomEvent('pui-combobox-change', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-combobox>` once in browsers; safe no-op during SSR.
 */
export function registerComboboxElement(tagName = 'pallattu-combobox'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, ComboboxElement);
  }
  return true;
}

/** @deprecated Use `Combobox` instead. */
export { Combobox as PallattuCombobox };
/** @deprecated Use `ComboboxElement` instead. */
export { ComboboxElement as PallattuComboboxElement };
/** @deprecated Use `registerComboboxElement` instead. */
export { registerComboboxElement as registerPallattuComboboxElement };
/** @deprecated Use `ComboboxOptions` instead. */
export type PallattuComboboxOptions = ComboboxOptions;
/** @deprecated Use `ComboboxElementAttributes` instead. */
export type PallattuComboboxElementAttributes = ComboboxElementAttributes;
