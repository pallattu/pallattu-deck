import { escapeHtml, parseUiSpec, renderAttrs, safeHref } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiTheme,
  UiTimelineItemSpec,
  UiTimelineSpec,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type { UiTimelineItemSpec, UiTimelineSpec } from './types.js';

export interface UiTimelineGroup {
  label: string;
  items: UiTimelineItemSpec[];
}

export interface UiTimelineSelectEvent {
  item: UiTimelineItemSpec;
}

export interface UiTimelineFilterEvent {
  category: string | null;
  visibleCount: number;
}

export interface TimelineOptions extends UiTimelineSpec {
  onItemSelect?: (detail: UiTimelineSelectEvent) => void;
  onFilterChange?: (detail: UiTimelineFilterEvent) => void;
}

export interface TimelineElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  'active-category'?: string;
  config?: string;
}

const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function resolveTone(tone?: UiTone): UiTone {
  return tone && VALID_TONES.has(tone) ? tone : 'neutral';
}

/**
 * Validates a UiTimelineSpec structurally without DOM access.
 */
export function validateTimelineSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Timeline spec must be an object.' }],
    };
  }
  if (!Array.isArray(spec.items)) {
    return {
      valid: false,
      issues: [{ path: 'items', code: 'REQUIRED_ARRAY', message: 'items must be an array.' }],
    };
  }

  const seenIds = new Set<string>();
  spec.items.forEach((raw, idx) => {
    const prefix = `items[${idx}]`;
    if (!isRecord(raw)) {
      issues.push({ path: prefix, code: 'INVALID_ITEM', message: 'Timeline item must be an object.' });
      return;
    }
    if (typeof raw.id !== 'string' || !raw.id.trim()) {
      issues.push({ path: `${prefix}.id`, code: 'REQUIRED_STRING', message: 'Item id must be a non-empty string.' });
    } else if (seenIds.has(raw.id)) {
      issues.push({ path: `${prefix}.id`, code: 'DUPLICATE_ID', message: `Duplicate timeline id "${raw.id}".` });
    } else {
      seenIds.add(raw.id);
    }
    if (typeof raw.title !== 'string' || !raw.title.trim()) {
      issues.push({ path: `${prefix}.title`, code: 'REQUIRED_STRING', message: 'Item title must be a non-empty string.' });
    }
    if (typeof raw.timestamp !== 'string' || !raw.timestamp.trim()) {
      issues.push({ path: `${prefix}.timestamp`, code: 'REQUIRED_STRING', message: 'Item timestamp must be a non-empty string.' });
    }
    if (raw.tone !== undefined && !VALID_TONES.has(raw.tone as UiTone)) {
      issues.push({ path: `${prefix}.tone`, code: 'INVALID_ENUM', message: 'Invalid timeline item tone.' });
    }
    if (typeof raw.href === 'string' && raw.href.trim() && !safeHref(raw.href)) {
      issues.push({ path: `${prefix}.href`, code: 'UNSAFE_URL', message: 'Item href uses a blocked protocol.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

/**
 * Collects distinct non-empty category labels in declaration order.
 */
export function getTimelineCategories(items: readonly UiTimelineItemSpec[]): string[] {
  const seen = new Set<string>();
  const cats: string[] = [];
  for (const item of items) {
    if (item.category && !seen.has(item.category)) {
      seen.add(item.category);
      cats.push(item.category);
    }
  }
  return cats;
}

/**
 * Filters timeline items by exact category label (returns all items if category is null or empty).
 */
export function filterTimelineItems(
  items: readonly UiTimelineItemSpec[],
  category?: string | null,
): UiTimelineItemSpec[] {
  if (!category) return items.map((item) => ({ ...item }));
  return items.filter((item) => item.category === category).map((item) => ({ ...item }));
}

/**
 * Groups timeline items by `dateGroup` or leading YYYY-MM-DD prefix of `timestamp`.
 */
export function groupTimelineByDate(items: readonly UiTimelineItemSpec[]): UiTimelineGroup[] {
  const groups = new Map<string, UiTimelineItemSpec[]>();
  for (const item of items) {
    const key =
      item.dateGroup?.trim() ||
      (item.timestamp.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(item.timestamp)
        ? item.timestamp.slice(0, 10)
        : 'Activity');
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      groups.set(key, [item]);
    }
  }
  return Array.from(groups.entries()).map(([label, entries]) => ({ label, items: entries }));
}

function renderTimelineEntryHtml(item: UiTimelineItemSpec): string {
  const tone = resolveTone(item.tone);
  const href = safeHref(item.href);
  const iconName = item.icon ?? 'dot';

  const titleHtml = href
    ? `<a${renderAttrs({
        class: 'pui-timeline-title-btn',
        href,
        'data-pui-timeline-item': item.id,
      })}>${escapeHtml(item.title)}</a>`
    : `<button${renderAttrs({
        type: 'button',
        class: 'pui-timeline-title-btn',
        'data-pui-timeline-item': item.id,
      })}>${escapeHtml(item.title)}</button>`;

  const descHtml = item.description
    ? `<p class="pui-timeline-desc">${escapeHtml(item.description)}</p>`
    : '';

  const categoryBadge = item.category
    ? `<span class="pui-badge pui-badge--sm pui-badge--subtle pui-tone-${tone}">${escapeHtml(item.category)}</span>`
    : '';
  const actorBadge = item.actor
    ? `<span class="pui-timeline-kv"><strong>Actor:</strong> ${escapeHtml(item.actor)}</span>`
    : '';
  const kvHtml = Array.isArray(item.metadata)
    ? item.metadata
        .map(
          (entry) =>
            `<span class="pui-timeline-kv"><strong>${escapeHtml(entry.label)}:</strong> ${escapeHtml(entry.value)}</span>`,
        )
        .join('')
    : '';
  const metaHtml =
    categoryBadge || actorBadge || kvHtml
      ? `<div class="pui-timeline-meta">${categoryBadge}${actorBadge}${kvHtml}</div>`
      : '';

  return (
    `<li${renderAttrs({
      class: `pui-timeline-item pui-tone-${tone}`,
      'data-pui-timeline-entry': item.id,
    })}>` +
    `<span class="pui-timeline-marker pui-tone-${tone}" aria-hidden="true">${renderUiIconSvg(iconName, 14)}</span>` +
    `<div class="pui-timeline-card pui-tone-${tone}">` +
    `<div class="pui-timeline-card-head">` +
    `<h4 class="pui-timeline-title">${titleHtml}</h4>` +
    `<time class="pui-timeline-time" datetime="${escapeHtml(item.timestamp)}">${escapeHtml(item.timestamp)}</time>` +
    `</div>` +
    `${descHtml}${metaHtml}</div></li>`
  );
}

/**
 * Renders SSR-first, accessible Activity & Audit Timeline HTML.
 */
export function renderTimelineHtml(
  spec: UiTimelineSpec,
  announcement = '',
): string {
  const items = Array.isArray(spec.items) ? spec.items : [];
  const categories = getTimelineCategories(items);
  const activeCategory = spec.activeCategory ?? null;
  const visibleItems = filterTimelineItems(items, activeCategory);

  const filterBar =
    categories.length > 0
      ? `<div class="pui-timeline-filters" role="group" aria-label="Filter timeline by category">` +
        `<button${renderAttrs({
          type: 'button',
          class: 'pui-timeline-filter',
          'data-pui-timeline-filter': '',
          'aria-pressed': activeCategory === null ? 'true' : 'false',
        })}>All (${items.length})</button>` +
        categories
          .map((cat) => {
            const count = items.filter((item) => item.category === cat).length;
            return `<button${renderAttrs({
              type: 'button',
              class: 'pui-timeline-filter',
              'data-pui-timeline-filter': cat,
              'aria-pressed': activeCategory === cat ? 'true' : 'false',
            })}>${escapeHtml(cat)} (${count})</button>`;
          })
          .join('') +
        `</div>`
      : '';

  let bodyHtml = '';
  if (visibleItems.length === 0) {
    bodyHtml = `<div class="pui-empty" style="padding:18px;"><p class="pui-empty-title">${escapeHtml(
      spec.emptyTitle ?? 'No timeline activity matches this filter.',
    )}</p></div>`;
  } else if (spec.groupByDate) {
    const groups = groupTimelineByDate(visibleItems);
    bodyHtml = groups
      .map(
        (group) =>
          `<section class="pui-timeline-group" aria-label="${escapeHtml(group.label)}">` +
          `<h3 class="pui-timeline-group-heading">${escapeHtml(group.label)}</h3>` +
          `<ol class="pui-timeline-list">${group.items.map(renderTimelineEntryHtml).join('')}</ol>` +
          `</section>`,
      )
      .join('');
  } else {
    bodyHtml = `<ol class="pui-timeline-list">${visibleItems.map(renderTimelineEntryHtml).join('')}</ol>`;
  }

  return (
    `<section${renderAttrs({
      id: spec.id,
      class: 'pui-surface pui-timeline',
      'data-pui-timeline': 'true',
      'data-theme': spec.theme,
      dir: spec.dir,
      'aria-label': spec.ariaLabel ?? 'Activity timeline',
    })}>` +
    `${filterBar}${bodyHtml}` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-timeline-live>${escapeHtml(announcement)}</div>` +
    `</section>`
  );
}

/**
 * Interactive controller for @pallattu/ui/timeline supporting category filters and item callbacks.
 */
export class Timeline {
  private container: HTMLElement;
  private options: TimelineOptions;
  private activeCategory: string | null;
  private announcement = '';
  private destroyed = false;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.handleClick(e);
  };

  constructor(target: HTMLElement | string, options: TimelineOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('Timeline target element not found.');
    this.container = el;
    this.options = { ...options, items: [...options.items] };
    this.activeCategory = options.activeCategory ?? null;
    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.mount();
  }

  private mount(restoreFilterValue?: string | null): void {
    if (this.destroyed) return;
    this.container.innerHTML = renderTimelineHtml(
      { ...this.options, activeCategory: this.activeCategory },
      this.announcement,
    );
    if (restoreFilterValue !== undefined) {
      const targetBtn = this.container.querySelector<HTMLElement>(
        `[data-pui-timeline-filter="${CSS.escape(restoreFilterValue ?? '')}"]`,
      );
      targetBtn?.focus();
    }
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const filterBtn = target.closest<HTMLElement>('[data-pui-timeline-filter]');
    if (filterBtn) {
      const rawCat = filterBtn.getAttribute('data-pui-timeline-filter') ?? '';
      const nextCat = rawCat === '' ? null : rawCat;
      this.setCategory(nextCat, true);
      return;
    }

    const itemBtn = target.closest<HTMLElement>('[data-pui-timeline-item]');
    if (itemBtn) {
      const id = itemBtn.getAttribute('data-pui-timeline-item');
      const item = this.options.items.find((entry) => entry.id === id);
      if (item) {
        this.options.onItemSelect?.({ item: { ...item } });
      }
    }
  }

  /**
   * Filters visible items by category (or passes null to show all items).
   */
  public setCategory(category: string | null, preserveFocus = false): void {
    this.activeCategory = category || null;
    const visibleCount = filterTimelineItems(this.options.items, this.activeCategory).length;
    this.announcement = this.activeCategory
      ? `Showing ${visibleCount} ${this.activeCategory} entries`
      : `Showing all ${visibleCount} timeline entries`;
    this.mount(preserveFocus ? this.activeCategory ?? '' : undefined);
    this.options.onFilterChange?.({ category: this.activeCategory, visibleCount });
  }

  /**
   * Returns the active category filter label or null.
   */
  public getActiveCategory(): string | null {
    return this.activeCategory;
  }

  /**
   * Updates timeline items or options and re-renders.
   */
  public update(next: Partial<TimelineOptions>): void {
    this.options = {
      ...this.options,
      ...next,
      items: next.items ? [...next.items] : this.options.items,
    };
    if (next.activeCategory !== undefined) {
      this.activeCategory = next.activeCategory;
    }
    this.mount();
  }

  /**
   * Detaches event listeners and marks the controller destroyed.
   */
  public destroy(): void {
    this.destroyed = true;
    this.container.removeEventListener('click', this.onClickBound);
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-timeline>` supporting SSR attributes and reconnect preservation.
 */
export class TimelineElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'active-category', 'config'];
  }

  private _options: TimelineOptions = { items: [] };
  private _controller: Timeline | null = null;
  private _preservedCategory: string | null | undefined = undefined;

  public get options(): TimelineOptions {
    return this._options;
  }

  public set options(value: TimelineOptions) {
    this._options = value;
    this._preservedCategory = undefined;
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
      this._preservedCategory = this._controller.getActiveCategory();
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'config') {
        this._preservedCategory = undefined;
        this.mountController(false);
      } else {
        this.mountController(true);
      }
    }
  }

  private readSpecFromAttributes(): TimelineOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiTimelineSpec = { items: [] };
    if (rawConfig) {
      const candidate = parseUiSpec<UiTimelineSpec>(rawConfig);
      if (candidate && Array.isArray(candidate.items)) {
        parsed = candidate;
      }
    }

    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const activeCategoryAttr = this.getAttribute('active-category');
    const base = this._options.items.length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      activeCategory:
        activeCategoryAttr !== null
          ? activeCategoryAttr || null
          : this._preservedCategory !== undefined
            ? this._preservedCategory
            : base.activeCategory,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preservedCategory = this._controller.getActiveCategory();
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preservedCategory = undefined;
    this._controller = new Timeline(this, {
      ...spec,
      onItemSelect: (detail) => {
        spec.onItemSelect?.(detail);
        this.dispatchEvent(new CustomEvent('pui-timeline-select', { detail, bubbles: true }));
      },
      onFilterChange: (detail) => {
        spec.onFilterChange?.(detail);
        this.dispatchEvent(new CustomEvent('pui-timeline-filter', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-timeline>` once in browsers; safe no-op during SSR.
 */
export function registerTimelineElement(tagName = 'pallattu-timeline'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, TimelineElement);
  }
  return true;
}

/** @deprecated Use `Timeline` instead. */
export { Timeline as PallattuTimeline };
/** @deprecated Use `TimelineElement` instead. */
export { TimelineElement as PallattuTimelineElement };
/** @deprecated Use `registerTimelineElement` instead. */
export { registerTimelineElement as registerPallattuTimelineElement };
/** @deprecated Use `TimelineOptions` instead. */
export type PallattuTimelineOptions = TimelineOptions;
/** @deprecated Use `TimelineElementAttributes` instead. */
export type PallattuTimelineElementAttributes = TimelineElementAttributes;
