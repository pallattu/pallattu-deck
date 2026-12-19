import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiChipGroupSpec,
  UiChipItemSpec,
  UiSegmentedSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiChipGroupSpec,
  UiChipItemSpec,
  UiDirection,
  UiSegmentedOptionSpec,
  UiSegmentedSpec,
  UiTheme,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiSegmentedChangeEvent {
  value: string | string[];
}

export interface SegmentedOptions extends UiSegmentedSpec {
  onChange?: (event: UiSegmentedChangeEvent) => void;
}

export interface SegmentedHandle {
  getValue: () => string | string[];
  setValue: (value: string | string[]) => void;
  destroy: () => void;
}

export interface UiChipGroupChangeEvent {
  action: 'toggle' | 'remove' | 'clear';
  chipId: string | null;
  selectedIds: string[];
  items: UiChipItemSpec[];
}

export interface ChipGroupOptions extends UiChipGroupSpec {
  onChange?: (event: UiChipGroupChangeEvent) => void;
}

export interface ChipGroupHandle {
  getItems: () => UiChipItemSpec[];
  getSelectedIds: () => string[];
  toggleChip: (id: string) => void;
  removeChip: (id: string) => void;
  clearAll: () => void;
  destroy: () => void;
}

const TONES = new Set(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);
const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateSegmentedSpec(spec: UiSegmentedSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'segmented', code: 'INVALID_OBJECT', message: 'Segmented spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'segmented.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'segmented.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (spec.size !== undefined && spec.size !== 'sm' && spec.size !== 'md') {
    issues.push({ path: 'segmented.size', code: 'INVALID_ENUM', message: 'size must be "sm" or "md".' });
  }
  if (!Array.isArray(spec.options) || spec.options.length === 0) {
    issues.push({ path: 'segmented.options', code: 'REQUIRED_ARRAY', message: 'options must be a non-empty array.' });
    return { valid: false, issues };
  }
  const seen = new Set<string>();
  spec.options.forEach((opt, idx) => {
    if (!isRecord(opt)) {
      issues.push({ path: `segmented.options[${idx}]`, code: 'INVALID_OBJECT', message: 'Option must be an object.' });
      return;
    }
    if (typeof opt.id !== 'string' || !opt.id.trim()) {
      issues.push({ path: `segmented.options[${idx}].id`, code: 'REQUIRED_STRING', message: 'Option id is required.' });
    } else if (seen.has(opt.id)) {
      issues.push({ path: `segmented.options[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate option id "${opt.id}".` });
    } else {
      seen.add(opt.id);
    }
    if (typeof opt.label !== 'string' || !opt.label.trim()) {
      issues.push({ path: `segmented.options[${idx}].label`, code: 'REQUIRED_STRING', message: 'Option label is required.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

export function validateChipGroupSpec(spec: UiChipGroupSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'chipGroup', code: 'INVALID_OBJECT', message: 'ChipGroup spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'chipGroup.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'chipGroup.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items)) {
    issues.push({ path: 'chipGroup.items', code: 'INVALID_ARRAY', message: 'items must be an array.' });
    return { valid: false, issues };
  }
  const seen = new Set<string>();
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `chipGroup.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Chip item must be an object.' });
      return;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `chipGroup.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Chip id is required.' });
    } else if (seen.has(item.id)) {
      issues.push({ path: `chipGroup.items[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate chip id "${item.id}".` });
    } else {
      seen.add(item.id);
    }
    if (typeof item.label !== 'string' || !item.label.trim()) {
      issues.push({ path: `chipGroup.items[${idx}].label`, code: 'REQUIRED_STRING', message: 'Chip label is required.' });
    }
    if (item.tone !== undefined && !TONES.has(String(item.tone))) {
      issues.push({ path: `chipGroup.items[${idx}].tone`, code: 'INVALID_ENUM', message: 'Invalid chip tone.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

function resolveSelectedSet(spec: UiSegmentedSpec): Set<string> {
  const options = Array.isArray(spec.options) ? spec.options : [];
  if (spec.multiple) {
    return new Set(Array.isArray(spec.value) ? spec.value : typeof spec.value === 'string' && spec.value ? [spec.value] : []);
  }
  const candidate = Array.isArray(spec.value) ? spec.value[0] : spec.value;
  if (candidate && options.some((o) => o.id === candidate)) {
    return new Set([candidate]);
  }
  const firstEnabled = options.find((o) => !o.disabled);
  return firstEnabled ? new Set([firstEnabled.id]) : new Set();
}

/**
 * Renders SSR-ready Segmented Control HTML with radio/toggle semantics.
 */
export function renderSegmentedHtml(spec: UiSegmentedSpec): string {
  const options = Array.isArray(spec.options) ? spec.options : [];
  const multiple = Boolean(spec.multiple);
  const selected = resolveSelectedSet(spec);
  const firstSelectedOrEnabled = options.find((o) => selected.has(o.id) && !o.disabled) ?? options.find((o) => !o.disabled);
  const cls = [
    'pui-surface',
    'pui-segmented',
    spec.size === 'sm' ? 'pui-segmented--sm' : '',
    spec.fullWidth ? 'pui-segmented--full' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const btnsHtml = options
    .map((opt) => {
      const isSelected = selected.has(opt.id);
      const isFocusTarget = firstSelectedOrEnabled?.id === opt.id;
      const iconHtml = opt.icon ? renderUiIconSvg(opt.icon, 14) : '';
      const badgeHtml = opt.badge ? `<span class="pui-seg-badge">${escapeHtml(opt.badge)}</span>` : '';
      return (
        `<button${renderAttrs({
          type: 'button',
          class: 'pui-seg-btn',
          role: multiple ? undefined : 'radio',
          'aria-checked': multiple ? undefined : isSelected ? 'true' : 'false',
          'aria-pressed': multiple ? (isSelected ? 'true' : 'false') : undefined,
          disabled: opt.disabled ? true : undefined,
          tabindex: opt.disabled ? undefined : multiple ? '0' : isFocusTarget ? '0' : '-1',
          'data-pui-seg-id': opt.id,
        })}>${iconHtml}<span>${escapeHtml(opt.label)}</span>${badgeHtml}</button>`
      );
    })
    .join('');

  return `<div${renderAttrs({
    id: safeId(spec.id),
    class: cls,
    'data-theme': spec.theme,
    dir: spec.dir,
    role: multiple ? 'group' : 'radiogroup',
    'aria-label': spec.ariaLabel ?? 'Options',
    'data-pui-segmented': 'true',
    'data-multiple': multiple ? 'true' : undefined,
  })}>${btnsHtml}</div>`;
}

export function enhanceSegmented(
  root: HTMLElement,
  options?: { onChange?: (event: UiSegmentedChangeEvent) => void }
): SegmentedHandle {
  const group = root.matches('[data-pui-segmented]') ? root : root.querySelector<HTMLElement>('[data-pui-segmented]');
  const multiple = group?.getAttribute('data-multiple') === 'true';
  const buttons = group ? Array.from(group.querySelectorAll<HTMLButtonElement>('[data-pui-seg-id]')) : [];

  const readValue = (): string | string[] => {
    const active = buttons
      .filter((b) => b.getAttribute(multiple ? 'aria-pressed' : 'aria-checked') === 'true')
      .map((b) => b.getAttribute('data-pui-seg-id') ?? '')
      .filter(Boolean);
    return multiple ? active : active[0] ?? '';
  };

  const applySelection = (next: string | string[], emit: boolean, focusBtn?: HTMLButtonElement): void => {
    const nextSet = new Set(Array.isArray(next) ? next : next ? [next] : []);
    for (const btn of buttons) {
      const id = btn.getAttribute('data-pui-seg-id') ?? '';
      const isSelected = nextSet.has(id);
      if (multiple) {
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      } else {
        btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        btn.tabIndex = !btn.disabled && isSelected ? 0 : -1;
      }
    }
    if (focusBtn) focusBtn.focus();
    if (emit) options?.onChange?.({ value: readValue() });
  };

  const onClick = (ev: MouseEvent): void => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-pui-seg-id]');
    if (!target || target.disabled) return;
    const id = target.getAttribute('data-pui-seg-id') ?? '';
    if (!id) return;
    if (multiple) {
      const cur = new Set(readValue() as string[]);
      if (cur.has(id)) cur.delete(id);
      else cur.add(id);
      applySelection([...cur], true, target);
    } else {
      applySelection(id, true, target);
    }
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    const enabled = buttons.filter((b) => !b.disabled);
    if (enabled.length === 0) return;
    const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-pui-seg-id]');
    const idx = target ? enabled.indexOf(target) : 0;
    const isRtl = (group?.closest('[dir]')?.getAttribute('dir') ?? group?.getAttribute('dir')) === 'rtl';
    let nextIdx: number | null = null;
    if (ev.key === 'ArrowRight') nextIdx = (idx + (isRtl ? -1 : 1) + enabled.length) % enabled.length;
    else if (ev.key === 'ArrowLeft') nextIdx = (idx + (isRtl ? 1 : -1) + enabled.length) % enabled.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = enabled.length - 1;
    if (nextIdx === null) return;
    ev.preventDefault();
    const nextBtn = enabled[nextIdx]!;
    if (multiple) {
      nextBtn.focus();
    } else {
      const nextId = nextBtn.getAttribute('data-pui-seg-id') ?? '';
      applySelection(nextId, true, nextBtn);
    }
  };

  group?.addEventListener('click', onClick);
  group?.addEventListener('keydown', onKeyDown);

  return {
    getValue: readValue,
    setValue: (value) => applySelection(value, true),
    destroy() {
      group?.removeEventListener('click', onClick);
      group?.removeEventListener('keydown', onKeyDown);
    },
  };
}

export class Segmented {
  private container: HTMLElement;
  private options: SegmentedOptions;
  private handle: SegmentedHandle | null = null;

  constructor(container: HTMLElement, options: SegmentedOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderSegmentedHtml(this.options);
    this.handle = enhanceSegmented(this.container, {
      onChange: (ev) => {
        this.options.value = ev.value;
        this.options.onChange?.(ev);
      },
    });
  }

  getValue(): string | string[] {
    return this.handle?.getValue() ?? (this.options.value ?? '');
  }

  setValue(value: string | string[]): void {
    this.options.value = value;
    this.handle?.setValue(value);
  }

  update(nextOptions: Partial<SegmentedOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class SegmentedElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['value', 'multiple', 'size', 'theme', 'dir', 'config'];
  }
  private _ctrl: Segmented | null = null;
  private _opts: SegmentedOptions | null = null;
  set options(next: SegmentedOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): SegmentedOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) this._opts = { ...(this._opts ?? { options: [] }), value: this._ctrl.getValue() };
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiSegmentedSpec>>(rawCfg) : null;
    const opts: SegmentedOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      options: this._opts?.options ?? cfg?.options ?? [],
      ...(this.getAttribute('value') ? { value: this.getAttribute('value')! } : {}),
      ...(this.hasAttribute('multiple') ? { multiple: this.getAttribute('multiple') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Segmented(this, opts);
  }
}

export function registerSegmentedElement(tagName = 'pallattu-segmented'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, SegmentedElement);
}

/**
 * Renders SSR-ready selectable and dismissible filter chips HTML.
 */
export function renderChipGroupHtml(spec: UiChipGroupSpec): string {
  const items = Array.isArray(spec.items) ? spec.items : [];
  const selectable = spec.selectable !== false;
  const showClearAll = Boolean(spec.showClearAll) && items.length > 0;
  const clearAllLabel = spec.clearAllLabel ?? 'Clear all';

  const chipsHtml = items
    .map((item) => {
      const tone = item.tone && TONES.has(item.tone) ? item.tone : 'neutral';
      const selected = Boolean(item.selected);
      const removable = item.removable !== false;
      const bodyBtn = selectable
        ? `<button${renderAttrs({
            type: 'button',
            class: 'pui-chip-btn',
            'aria-pressed': selected ? 'true' : 'false',
            disabled: item.disabled ? true : undefined,
            'data-pui-chip-toggle': item.id,
          })}>${escapeHtml(item.label)}</button>`
        : `<span class="pui-chip-btn">${escapeHtml(item.label)}</span>`;
      const removeBtn = removable && !item.disabled
        ? `<button${renderAttrs({
            type: 'button',
            class: 'pui-chip-remove',
            'aria-label': `Remove ${item.label}`,
            'data-pui-chip-remove': item.id,
          })}>${renderUiIconSvg('close', 12)}</button>`
        : '';
      return `<div class="pui-chip pui-tone-${tone}" data-selected="${selected ? 'true' : 'false'}" data-pui-chip-id="${escapeHtml(item.id)}">${bodyBtn}${removeBtn}</div>`;
    })
    .join('');

  const clearBtnHtml = showClearAll
    ? `<button type="button" class="pui-btn pui-btn--ghost" data-pui-chips-clear="true">${escapeHtml(clearAllLabel)}</button>`
    : '';

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-chips',
      'data-theme': spec.theme,
      dir: spec.dir,
      role: 'group',
      'aria-label': spec.ariaLabel ?? 'Filter chips',
      'data-pui-chips': 'true',
    })}>${chipsHtml}${clearBtnHtml}<span class="pui-sr-only" aria-live="polite" data-pui-chips-live="true"></span></div>`
  );
}

export class ChipGroup {
  private container: HTMLElement;
  private options: ChipGroupOptions;

  constructor(container: HTMLElement, options: ChipGroupOptions) {
    this.container = container;
    this.options = { ...options, items: (options.items ?? []).map((i) => ({ ...i })) };
    this.onClickBound = this.onClick.bind(this);
    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    this.render();
  }

  private onClickBound: (ev: MouseEvent) => void;
  private onKeyDownBound: (ev: KeyboardEvent) => void;

  private render(announcement?: string): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderChipGroupHtml(this.options);
    if (announcement) {
      const live = this.container.querySelector<HTMLElement>('[data-pui-chips-live]');
      if (live) live.textContent = announcement;
    }
  }

  private emit(action: UiChipGroupChangeEvent['action'], chipId: string | null): void {
    this.options.onChange?.({
      action,
      chipId,
      selectedIds: this.getSelectedIds(),
      items: this.getItems(),
    });
  }

  getItems(): UiChipItemSpec[] {
    return this.options.items.map((i) => ({ ...i }));
  }

  getSelectedIds(): string[] {
    return this.options.items.filter((i) => i.selected).map((i) => i.id);
  }

  toggleChip(id: string): void {
    if (this.options.selectable === false) return;
    const item = this.options.items.find((i) => i.id === id);
    if (!item || item.disabled) return;
    item.selected = !item.selected;
    this.render(`${item.label} ${item.selected ? 'selected' : 'deselected'}`);
    this.emit('toggle', id);
  }

  removeChip(id: string): void {
    const idx = this.options.items.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const [removed] = this.options.items.splice(idx, 1);
    this.render(`Removed ${removed?.label ?? id}`);
    this.emit('remove', id);
  }

  clearAll(): void {
    if (this.options.items.some((i) => i.removable !== false && !i.disabled)) {
      this.options.items = this.options.items.filter((i) => i.removable === false || i.disabled);
      this.render('Cleared filters');
      this.emit('clear', null);
    } else {
      for (const item of this.options.items) item.selected = false;
      this.render('Cleared selection');
      this.emit('clear', null);
    }
  }

  private onClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    const clearBtn = target?.closest('[data-pui-chips-clear]');
    if (clearBtn) {
      this.clearAll();
      return;
    }
    const remBtn = target?.closest<HTMLElement>('[data-pui-chip-remove]');
    if (remBtn) {
      const id = remBtn.getAttribute('data-pui-chip-remove') ?? '';
      this.removeChip(id);
      return;
    }
    const togBtn = target?.closest<HTMLElement>('[data-pui-chip-toggle]');
    if (togBtn) {
      const id = togBtn.getAttribute('data-pui-chip-toggle') ?? '';
      this.toggleChip(id);
    }
  }

  private onKeyDown(ev: KeyboardEvent): void {
    if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
    const chip = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-pui-chip-id]');
    if (!chip) return;
    const id = chip.getAttribute('data-pui-chip-id') ?? '';
    const item = this.options.items.find((i) => i.id === id);
    if (item && item.removable !== false && !item.disabled) {
      ev.preventDefault();
      this.removeChip(id);
    }
  }

  update(nextOptions: Partial<ChipGroupOptions>): void {
    this.options = {
      ...this.options,
      ...nextOptions,
      items: nextOptions.items ? nextOptions.items.map((i) => ({ ...i })) : this.options.items,
    };
    this.render();
  }

  destroy(): void {
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
    this.container.innerHTML = '';
  }
}

export class ChipGroupElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['show-clear-all', 'theme', 'dir', 'config'];
  }
  private _ctrl: ChipGroup | null = null;
  private _opts: ChipGroupOptions | null = null;
  set options(next: ChipGroupOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): ChipGroupOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) this._opts = { ...(this._opts ?? { items: [] }), items: this._ctrl.getItems() };
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiChipGroupSpec>>(rawCfg) : null;
    const opts: ChipGroupOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      items: this._opts?.items ?? cfg?.items ?? [],
      ...(this.hasAttribute('show-clear-all') ? { showClearAll: this.getAttribute('show-clear-all') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new ChipGroup(this, opts);
  }
}

export function registerChipGroupElement(tagName = 'pallattu-chip-group'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, ChipGroupElement);
}

/** @deprecated Use `Segmented` instead. */
export { Segmented as PallattuSegmented };
/** @deprecated Use `SegmentedElement` instead. */
export { SegmentedElement as PallattuSegmentedElement };
/** @deprecated Use `registerSegmentedElement` instead. */
export { registerSegmentedElement as registerPallattuSegmentedElement };
/** @deprecated Use `ChipGroup` instead. */
export { ChipGroup as PallattuChipGroup };
/** @deprecated Use `ChipGroupElement` instead. */
export { ChipGroupElement as PallattuChipGroupElement };
/** @deprecated Use `registerChipGroupElement` instead. */
export { registerChipGroupElement as registerPallattuChipGroupElement };
/** @deprecated Use `SegmentedOptions` instead. */
export type PallattuSegmentedOptions = SegmentedOptions;
/** @deprecated Use `SegmentedHandle` instead. */
export type PallattuSegmentedHandle = SegmentedHandle;
/** @deprecated Use `ChipGroupOptions` instead. */
export type PallattuChipGroupOptions = ChipGroupOptions;
/** @deprecated Use `ChipGroupHandle` instead. */
export type PallattuChipGroupHandle = ChipGroupHandle;
