import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiAccordionItemSpec,
  UiAccordionSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiAccordionItemSpec,
  UiAccordionSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiAccordionChangeEvent {
  openIds: string[];
  toggledId?: string;
}

export interface AccordionOptions extends UiAccordionSpec {
  onChange?: (event: UiAccordionChangeEvent) => void;
}

export interface AccordionHandle {
  openItem: (id: string) => void;
  closeItem: (id: string) => void;
  toggleAll: (expand: boolean) => void;
  getOpenIds: () => string[];
  destroy: () => void;
}

export interface AccordionElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  exclusive?: boolean | string;
  'show-toggle-all'?: boolean | string;
  config?: string;
}

let accordionCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates an accordion specification before rendering or mounting.
 */
export function validateAccordionSpec(spec: UiAccordionSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'accordion', code: 'INVALID_OBJECT', message: 'Accordion spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'accordion.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'accordion.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    issues.push({ path: 'accordion.items', code: 'REQUIRED_ARRAY', message: 'items must be a non-empty array.' });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `accordion.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Item must be an object.' });
      return;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `accordion.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Item id is required.' });
    } else if (seenIds.has(item.id)) {
      issues.push({ path: `accordion.items[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate item id "${item.id}".` });
    } else {
      seenIds.add(item.id);
    }
    if (typeof item.summary !== 'string' || !item.summary.trim()) {
      issues.push({ path: `accordion.items[${idx}].summary`, code: 'REQUIRED_STRING', message: 'Summary text is required.' });
    }
    if (typeof item.content !== 'string') {
      issues.push({ path: `accordion.items[${idx}].content`, code: 'REQUIRED_STRING', message: 'Content must be a string.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

/**
 * Renders SSR-ready native <details>/<summary> accordion markup.
 */
export function renderAccordionHtml(spec: UiAccordionSpec): string {
  const items = Array.isArray(spec.items) ? spec.items : [];
  const exclusive = Boolean(spec.exclusive);
  const baseId = safeId(spec.id) ?? `pui-acc-${++accordionCounter}`;
  const groupName = exclusive ? (safeId(spec.groupName) ?? `${baseId}-group`) : undefined;
  const headingId = spec.heading ? `${baseId}-heading` : undefined;
  const expandLabel = spec.expandAllLabel ?? 'Expand all';
  const collapseLabel = spec.collapseAllLabel ?? 'Collapse all';

  let foundFirstOpen = false;
  const normalizedItems = items.map((item) => {
    let isOpen = Boolean(item.open);
    if (exclusive && isOpen) {
      if (foundFirstOpen) {
        isOpen = false;
      } else {
        foundFirstOpen = true;
      }
    }
    return { item, isOpen };
  });

  const allOpen = normalizedItems.length > 0 && normalizedItems.every((entry) => entry.isOpen);
  const showToggleAll = Boolean(spec.showToggleAll) && !exclusive;

  const toggleAllHtml = showToggleAll
    ? `<button${renderAttrs({
        type: 'button',
        class: 'pui-btn pui-btn--secondary pui-accordion-toggle-all',
        'data-pui-toggle-all': '',
        'data-pui-expand-label': expandLabel,
        'data-pui-collapse-label': collapseLabel,
        'aria-expanded': allOpen ? 'true' : 'false',
      })}>${escapeHtml(allOpen ? collapseLabel : expandLabel)}</button>`
    : '';

  const headerHtml = spec.heading || showToggleAll
    ? `<div class="pui-accordion-header">` +
      (spec.heading ? `<h3 id="${headingId}" class="pui-accordion-heading">${escapeHtml(spec.heading)}</h3>` : '<span></span>') +
      `${toggleAllHtml}</div>`
    : '';

  const itemsHtml = normalizedItems
    .map(({ item, isOpen }) => {
      const chevron = renderUiIconSvg('chevronDown', 16, 'pui-accordion-chevron');
      return (
        `<details${renderAttrs({
          class: 'pui-accordion-item',
          name: groupName,
          open: isOpen ? true : undefined,
          'data-pui-accordion-id': item.id,
          'data-pui-disabled': item.disabled ? 'true' : undefined,
        })}>` +
        `<summary${renderAttrs({
          class: 'pui-accordion-summary',
          'aria-disabled': item.disabled ? 'true' : undefined,
        })}>${chevron}<span>${escapeHtml(item.summary)}</span></summary>` +
        `<div class="pui-accordion-body">${escapeHtml(item.content)}</div>` +
        `</details>`
      );
    })
    .join('');

  return (
    `<section${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-accordion',
      'data-pui-accordion': '',
      'data-pui-exclusive': exclusive ? 'true' : undefined,
      'aria-labelledby': headingId,
      'aria-label': headingId ? undefined : (spec.ariaLabel ?? 'Accordion'),
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>${headerHtml}${itemsHtml}</section>`
  );
}

/**
 * Progressively enhances native <details> accordion markup with Expand/Collapse All sync and exclusive fallback.
 */
export function enhanceAccordion(
  root: HTMLElement,
  options?: { onChange?: (event: UiAccordionChangeEvent) => void },
): AccordionHandle {
  const container = root.matches('[data-pui-accordion]')
    ? root
    : (root.querySelector<HTMLElement>('[data-pui-accordion]') ?? root);
  const detailsList = Array.from(container.querySelectorAll<HTMLDetailsElement>('details.pui-accordion-item'));
  const toggleBtn = container.querySelector<HTMLButtonElement>('[data-pui-toggle-all]');
  const exclusive = container.getAttribute('data-pui-exclusive') === 'true';
  const supportsNativeName = typeof HTMLDetailsElement !== 'undefined' && 'name' in HTMLDetailsElement.prototype;

  const getOpenIds = (): string[] =>
    detailsList
      .filter((d) => d.open)
      .map((d) => d.getAttribute('data-pui-accordion-id') ?? '')
      .filter(Boolean);

  const syncToggleButton = (): void => {
    if (!toggleBtn) return;
    const enabledItems = detailsList.filter((d) => d.getAttribute('data-pui-disabled') !== 'true');
    const allOpen = enabledItems.length > 0 && enabledItems.every((d) => d.open);
    toggleBtn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
    const expandLabel = toggleBtn.getAttribute('data-pui-expand-label') ?? 'Expand all';
    const collapseLabel = toggleBtn.getAttribute('data-pui-collapse-label') ?? 'Collapse all';
    toggleBtn.textContent = allOpen ? collapseLabel : expandLabel;
  };

  let suppressEvents = false;

  const onSummaryClick = (event: MouseEvent): void => {
    const summary = event.target instanceof Element ? event.target.closest('summary') : null;
    if (!summary || !container.contains(summary)) return;
    if (summary.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
    }
  };

  const onToggleAllClick = (): void => {
    const expand = toggleBtn?.getAttribute('aria-expanded') !== 'true';
    suppressEvents = true;
    for (const details of detailsList) {
      if (details.getAttribute('data-pui-disabled') === 'true') continue;
      details.open = expand;
    }
    suppressEvents = false;
    syncToggleButton();
    options?.onChange?.({ openIds: getOpenIds() });
  };

  const onDetailsToggle = (event: Event): void => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement) || !container.contains(details)) return;

    if (exclusive && details.open && !supportsNativeName) {
      for (const other of detailsList) {
        if (other !== details && other.open) {
          other.open = false;
        }
      }
    }

    syncToggleButton();
    if (!suppressEvents) {
      const toggledId = details.getAttribute('data-pui-accordion-id') ?? undefined;
      options?.onChange?.({ openIds: getOpenIds(), toggledId });
    }
  };

  container.addEventListener('click', onSummaryClick);
  toggleBtn?.addEventListener('click', onToggleAllClick);
  container.addEventListener('toggle', onDetailsToggle, { capture: true });
  syncToggleButton();

  return {
    openItem: (id: string) => {
      const target = detailsList.find((d) => d.getAttribute('data-pui-accordion-id') === id);
      if (target && target.getAttribute('data-pui-disabled') !== 'true') {
        target.open = true;
      }
    },
    closeItem: (id: string) => {
      const target = detailsList.find((d) => d.getAttribute('data-pui-accordion-id') === id);
      if (target && target.getAttribute('data-pui-disabled') !== 'true') {
        target.open = false;
      }
    },
    toggleAll: (expand: boolean) => {
      if (exclusive && expand) return;
      for (const d of detailsList) {
        if (d.getAttribute('data-pui-disabled') !== 'true') {
          d.open = expand;
        }
      }
      syncToggleButton();
    },
    getOpenIds,
    destroy: () => {
      container.removeEventListener('click', onSummaryClick);
      toggleBtn?.removeEventListener('click', onToggleAllClick);
      container.removeEventListener('toggle', onDetailsToggle, { capture: true });
    },
  };
}

/**
 * Interactive accordion controller built on native <details> elements.
 */
export class Accordion {
  private readonly container: HTMLElement;
  private options: AccordionOptions;
  private handle: AccordionHandle | null = null;

  constructor(container: HTMLElement, options: AccordionOptions) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.handle?.destroy();
    this.container.innerHTML = renderAccordionHtml(this.options);
    this.handle = enhanceAccordion(this.container, {
      onChange: (ev) => this.options.onChange?.(ev),
    });
  }

  getOpenIds(): string[] {
    return this.handle?.getOpenIds() ?? [];
  }

  openItem(id: string): void {
    this.handle?.openItem(id);
  }

  closeItem(id: string): void {
    this.handle?.closeItem(id);
  }

  toggleAll(expand: boolean): void {
    this.handle?.toggleAll(expand);
  }

  update(nextOptions: Partial<AccordionOptions>): void {
    const currentOpen = new Set(this.getOpenIds());
    const nextItems: UiAccordionItemSpec[] = (nextOptions.items ?? this.options.items).map((item) => ({
      ...item,
      open: nextOptions.items ? item.open : currentOpen.has(item.id),
    }));
    this.options = { ...this.options, ...nextOptions, items: nextItems };
    this.mount();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function parseBoolAttr(raw: string | null): boolean | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '' || trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  return undefined;
}

/**
 * SSR-safe Custom Element wrapper for Accordion (<pallattu-accordion>).
 */
export class AccordionElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'exclusive', 'show-toggle-all', 'config'];

  private _accordion: Accordion | null = null;
  private _options: Partial<AccordionOptions> | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _exclusive: boolean | undefined;
  private _showToggleAll: boolean | undefined;
  private _snapshotOpenIds: string[] | null = null;

  get accordion(): Accordion | null {
    return this._accordion;
  }

  get options(): Partial<AccordionOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<AccordionOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._accordion) {
      this._snapshotOpenIds = this._accordion.getOpenIds();
      this._accordion.destroy();
      this._accordion = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'exclusive') {
      this._exclusive = parseBoolAttr(newValue);
    } else if (name === 'show-toggle-all') {
      this._showToggleAll = parseBoolAttr(newValue);
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<AccordionOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): AccordionOptions | null {
    let base: Partial<AccordionOptions> = this._options ? { ...this._options } : {};
    if (!base.items) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<AccordionOptions>>(raw), ...base };
      }
    }
    if (!Array.isArray(base.items) || base.items.length === 0) return null;

    const openSnapshot = this._snapshotOpenIds ? new Set(this._snapshotOpenIds) : null;
    const items = openSnapshot
      ? base.items.map((item) => ({ ...item, open: openSnapshot.has(item.id) }))
      : base.items;

    return {
      ...base,
      items,
      exclusive: this._exclusive ?? base.exclusive,
      showToggleAll: this._showToggleAll ?? base.showToggleAll,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onChange: (event) => {
        base.onChange?.(event);
        this.dispatchEvent(
          new CustomEvent<UiAccordionChangeEvent>('pui-accordion-change', {
            detail: event,
            bubbles: true,
            composed: true,
          }),
        );
      },
    };
  }

  private mount(): void {
    const resolved = this.resolveOptions();
    if (!resolved) return;
    this._accordion?.destroy();
    this._accordion = new Accordion(this, resolved);
    this._snapshotOpenIds = null;
  }
}

/**
 * Registers the <pallattu-accordion> Custom Element when running in a browser environment.
 */
export function registerAccordionElement(tagName = 'pallattu-accordion'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, AccordionElement);
  }
}

/** @deprecated Use `Accordion` instead. */
export { Accordion as PallattuAccordion };
/** @deprecated Use `AccordionElement` instead. */
export { AccordionElement as PallattuAccordionElement };
/** @deprecated Use `registerAccordionElement` instead. */
export { registerAccordionElement as registerPallattuAccordionElement };
/** @deprecated Use `AccordionOptions` instead. */
export type PallattuAccordionOptions = AccordionOptions;
/** @deprecated Use `AccordionHandle` instead. */
export type PallattuAccordionHandle = AccordionHandle;
/** @deprecated Use `AccordionElementAttributes` instead. */
export type PallattuAccordionElementAttributes = AccordionElementAttributes;
