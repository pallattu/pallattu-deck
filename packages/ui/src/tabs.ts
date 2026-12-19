import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiTabItemSpec,
  UiTabsSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiTabItemSpec,
  UiTabsSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiTabChangeEvent {
  id: string;
  previousId: string | null;
}

export interface TabsOptions extends UiTabsSpec {
  onChange?: (event: UiTabChangeEvent) => void;
}

export interface TabsHandle {
  selectTab: (id: string, focus?: boolean) => void;
  getActiveId: () => string | null;
  destroy: () => void;
}

export interface TabsElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  'active-id'?: string;
  activation?: 'automatic' | 'manual';
  config?: string;
}

let tabsIdCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a tabs specification before rendering or mounting.
 */
export function validateTabsSpec(spec: UiTabsSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'tabs', code: 'INVALID_OBJECT', message: 'Tabs spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.activation !== undefined && spec.activation !== 'automatic' && spec.activation !== 'manual') {
    issues.push({
      path: 'tabs.activation',
      code: 'INVALID_ENUM',
      message: 'activation must be "automatic" or "manual".',
    });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'tabs.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'tabs.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    issues.push({ path: 'tabs.items', code: 'REQUIRED_ARRAY', message: 'items must be a non-empty array.' });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `tabs.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Tab item must be an object.' });
      return;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `tabs.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Tab id is required.' });
    } else if (seenIds.has(item.id)) {
      issues.push({ path: `tabs.items[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate tab id "${item.id}".` });
    } else {
      seenIds.add(item.id);
    }
    if (typeof item.label !== 'string' || !item.label.trim()) {
      issues.push({ path: `tabs.items[${idx}].label`, code: 'REQUIRED_STRING', message: 'Tab label is required.' });
    }
    if (typeof item.content !== 'string') {
      issues.push({ path: `tabs.items[${idx}].content`, code: 'REQUIRED_STRING', message: 'Tab content must be a string.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

function resolveInitialActiveId(items: UiTabItemSpec[], requested?: string): string | null {
  if (requested) {
    const match = items.find((item) => item.id === requested && !item.disabled);
    if (match) return match.id;
  }
  const firstEnabled = items.find((item) => !item.disabled);
  return firstEnabled ? firstEnabled.id : (items[0]?.id ?? null);
}

/**
 * Renders SSR-ready, accessible tabs HTML with initial selected and hidden-until-found states.
 */
export function renderTabsHtml(spec: UiTabsSpec): string {
  const items = Array.isArray(spec.items) ? spec.items : [];
  const activeId = resolveInitialActiveId(items, spec.activeId);
  const activation = spec.activation === 'manual' ? 'manual' : 'automatic';
  const baseId = safeId(spec.id) ?? `pui-tabs-${++tabsIdCounter}`;

  const tabsHtml = items
    .map((item, idx) => {
      const isSelected = item.id === activeId;
      const tabDomId = `${baseId}-tab-${idx}`;
      const badgeHtml = item.badge
        ? `<span class="pui-tab-badge">${escapeHtml(item.badge)}</span>`
        : '';
      return (
        `<button${renderAttrs({
          id: tabDomId,
          type: 'button',
          role: 'tab',
          class: 'pui-tab',
          'data-pui-tab-id': item.id,
          'aria-selected': isSelected ? 'true' : 'false',
          tabindex: isSelected ? '0' : '-1',
          disabled: item.disabled ? true : undefined,
        })}><span>${escapeHtml(item.label)}</span>${badgeHtml}</button>`
      );
    })
    .join('');

  const panelsHtml = items
    .map((item, idx) => {
      const isSelected = item.id === activeId;
      const tabDomId = `${baseId}-tab-${idx}`;
      return (
        `<div${renderAttrs({
          role: 'tabpanel',
          class: 'pui-tabpanel',
          'aria-labelledby': tabDomId,
          'data-pui-panel-id': item.id,
          tabindex: isSelected ? '0' : undefined,
          hidden: isSelected ? undefined : 'until-found',
        })}><div class="pui-tabpanel-body">${escapeHtml(item.content)}</div></div>`
      );
    })
    .join('');

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-tabs',
      'data-pui-tabs': '',
      'data-pui-activation': activation,
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>` +
    `<div${renderAttrs({
      role: 'tablist',
      class: 'pui-tablist',
      'aria-label': spec.ariaLabel ?? 'Tabs',
    })}>${tabsHtml}</div>` +
    `<div class="pui-tabpanels">${panelsHtml}</div>` +
    `</div>`
  );
}

/**
 * Progressively enhances rendered tabs HTML with keyboard navigation, RTL direction support, and find-in-page sync.
 */
export function enhanceTabs(
  root: HTMLElement,
  options?: { onChange?: (event: UiTabChangeEvent) => void },
): TabsHandle {
  const container = root.matches('[data-pui-tabs]')
    ? root
    : (root.querySelector<HTMLElement>('[data-pui-tabs]') ?? root);
  const tablist = container.querySelector<HTMLElement>('[role="tablist"]');
  const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(container.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
  const activation = container.getAttribute('data-pui-activation') === 'manual' ? 'manual' : 'automatic';

  let activeId: string | null =
    tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.getAttribute('data-pui-tab-id') ??
    tabs.find((t) => !t.disabled)?.getAttribute('data-pui-tab-id') ??
    null;

  const isRtl = (): boolean => {
    const dirAttr = container.closest('[dir]')?.getAttribute('dir');
    if (dirAttr === 'rtl') return true;
    if (dirAttr === 'ltr') return false;
    return typeof getComputedStyle === 'function' && getComputedStyle(container).direction === 'rtl';
  };

  const applySelection = (nextId: string, shouldFocus: boolean, emit: boolean): void => {
    const targetTab = tabs.find((t) => t.getAttribute('data-pui-tab-id') === nextId && !t.disabled);
    if (!targetTab) return;
    const prevId = activeId;
    activeId = nextId;

    for (const tab of tabs) {
      const selected = tab === targetTab;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    }

    for (const panel of panels) {
      const match = panel.getAttribute('data-pui-panel-id') === nextId;
      if (match) {
        panel.removeAttribute('hidden');
        panel.setAttribute('tabindex', '0');
      } else {
        panel.setAttribute('hidden', 'until-found');
        panel.removeAttribute('tabindex');
      }
    }

    if (typeof targetTab.scrollIntoView === 'function') {
      targetTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (shouldFocus) {
      targetTab.focus();
    }
    if (emit && prevId !== nextId) {
      options?.onChange?.({ id: nextId, previousId: prevId });
    }
  };

  const moveFocus = (fromIndex: number, delta: number): void => {
    const enabledTabs = tabs.filter((t) => !t.disabled);
    if (enabledTabs.length === 0) return;
    const currentTab = tabs[fromIndex];
    const enabledIdx = currentTab ? enabledTabs.indexOf(currentTab) : 0;
    const baseIdx = enabledIdx >= 0 ? enabledIdx : 0;
    const nextIdx = (baseIdx + delta + enabledTabs.length) % enabledTabs.length;
    const nextTab = enabledTabs[nextIdx];
    if (!nextTab) return;
    const nextId = nextTab.getAttribute('data-pui-tab-id');
    if (activation === 'automatic' && nextId) {
      applySelection(nextId, true, true);
    } else {
      for (const tab of tabs) {
        tab.setAttribute('tabindex', tab === nextTab ? '0' : '-1');
      }
      nextTab.focus();
    }
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[role="tab"]') : null;
    if (!target || target.disabled || !tablist?.contains(target)) return;
    const id = target.getAttribute('data-pui-tab-id');
    if (id) applySelection(id, false, true);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[role="tab"]') : null;
    if (!target || !tablist?.contains(target)) return;
    const idx = tabs.indexOf(target);
    if (idx < 0) return;

    const rtl = isRtl();
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveFocus(idx, rtl ? -1 : 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveFocus(idx, rtl ? 1 : -1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = tabs.find((t) => !t.disabled);
      const firstId = first?.getAttribute('data-pui-tab-id');
      if (first && firstId) {
        if (activation === 'automatic') {
          applySelection(firstId, true, true);
        } else {
          first.focus();
        }
      }
    } else if (event.key === 'End') {
      event.preventDefault();
      const enabled = tabs.filter((t) => !t.disabled);
      const last = enabled[enabled.length - 1];
      const lastId = last?.getAttribute('data-pui-tab-id');
      if (last && lastId) {
        if (activation === 'automatic') {
          applySelection(lastId, true, true);
        } else {
          last.focus();
        }
      }
    } else if ((event.key === 'Enter' || event.key === ' ') && activation === 'manual') {
      event.preventDefault();
      const id = target.getAttribute('data-pui-tab-id');
      if (id) applySelection(id, false, true);
    }
  };

  const onBeforeMatch = (event: Event): void => {
    const panel = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="tabpanel"]') : null;
    if (!panel || !container.contains(panel)) return;
    const id = panel.getAttribute('data-pui-panel-id');
    if (id) applySelection(id, false, true);
  };

  tablist?.addEventListener('click', onClick);
  tablist?.addEventListener('keydown', onKeyDown);
  container.addEventListener('beforematch', onBeforeMatch, true);

  return {
    selectTab: (id: string, focus = false) => applySelection(id, focus, true),
    getActiveId: () => activeId,
    destroy: () => {
      tablist?.removeEventListener('click', onClick);
      tablist?.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('beforematch', onBeforeMatch, true);
    },
  };
}

/**
 * Interactive tabs controller wrapping SSR markup and keyboard behavior.
 */
export class Tabs {
  private readonly container: HTMLElement;
  private options: TabsOptions;
  private handle: TabsHandle | null = null;

  constructor(container: HTMLElement, options: TabsOptions) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.handle?.destroy();
    this.container.innerHTML = renderTabsHtml(this.options);
    this.handle = enhanceTabs(this.container, {
      onChange: (ev) => this.options.onChange?.(ev),
    });
  }

  getActiveId(): string | null {
    return this.handle?.getActiveId() ?? null;
  }

  selectTab(id: string, focus = false): void {
    this.handle?.selectTab(id, focus);
  }

  update(nextOptions: Partial<TabsOptions>): void {
    const preservedId = nextOptions.activeId ?? this.getActiveId() ?? undefined;
    this.options = { ...this.options, ...nextOptions, activeId: preservedId };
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

/**
 * SSR-safe Custom Element wrapper for Tabs (<pallattu-tabs>).
 */
export class TabsElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'active-id', 'activation', 'config'];

  private _tabs: Tabs | null = null;
  private _options: Partial<TabsOptions> | undefined;
  private _activeId: string | undefined;
  private _activation: 'automatic' | 'manual' | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _snapshotActiveId: string | null = null;

  get tabs(): Tabs | null {
    return this._tabs;
  }

  get options(): Partial<TabsOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<TabsOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._tabs) {
      this._snapshotActiveId = this._tabs.getActiveId();
      this._tabs.destroy();
      this._tabs = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'active-id') {
      this._activeId = newValue ?? undefined;
    } else if (name === 'activation') {
      this._activation = newValue === 'manual' || newValue === 'automatic' ? newValue : undefined;
    } else if (name === 'config' && newValue) {
      const parsed = parseUiSpec<Partial<TabsOptions>>(newValue);
      this._options = parsed;
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): TabsOptions | null {
    let base: Partial<TabsOptions> = this._options ? { ...this._options } : {};
    if (!base.items) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<TabsOptions>>(raw), ...base };
      }
    }
    if (!Array.isArray(base.items) || base.items.length === 0) return null;

    return {
      ...base,
      items: base.items,
      activeId: this._snapshotActiveId ?? this._activeId ?? base.activeId,
      activation: this._activation ?? base.activation,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onChange: (event) => {
        base.onChange?.(event);
        this.dispatchEvent(
          new CustomEvent<UiTabChangeEvent>('pui-tab-change', {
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
    this._tabs?.destroy();
    this._tabs = new Tabs(this, resolved);
    this._snapshotActiveId = null;
  }
}

/**
 * Registers the <pallattu-tabs> Custom Element when running in a browser environment.
 */
export function registerTabsElement(tagName = 'pallattu-tabs'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, TabsElement);
  }
}

/** @deprecated Use `Tabs` instead. */
export { Tabs as PallattuTabs };
/** @deprecated Use `TabsElement` instead. */
export { TabsElement as PallattuTabsElement };
/** @deprecated Use `registerTabsElement` instead. */
export { registerTabsElement as registerPallattuTabsElement };
/** @deprecated Use `TabsOptions` instead. */
export type PallattuTabsOptions = TabsOptions;
/** @deprecated Use `TabsHandle` instead. */
export type PallattuTabsHandle = TabsHandle;
/** @deprecated Use `TabsElementAttributes` instead. */
export type PallattuTabsElementAttributes = TabsElementAttributes;
