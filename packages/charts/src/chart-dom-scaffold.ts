import { isFullViewport } from './exploration.js';
import type { ChartOptions, ChartViewport } from './types.js';

export interface ChartDomScaffold {
  rootEl: HTMLElement;
  canvasEl: HTMLElement;
  navigatorEl: HTMLElement;
  legendEl: HTMLElement;
  tooltipEl: HTMLElement;
  overlayActionsEl: HTMLElement;
  resetZoomBtn: HTMLButtonElement;
  clearSelectionBtn: HTMLButtonElement;
  selectionLiveEl: HTMLElement;
  downsampleBadgeEl: HTMLElement;
}

export interface ChartDomCallbacks {
  getOptions: () => ChartOptions;
  getViewport: () => ChartViewport;
  hasPointSelection: () => boolean;
  onShowMarkTooltip: (bounds: DOMRect, label: string) => void;
  onHideTooltip: () => void;
  onClearSelection: () => void;
  onZoomIn: (factor: number) => void;
  onZoomOut: (factor: number) => void;
  onPan: (deltaFraction: number) => void;
  onResetZoom: () => void;
}

const CHART_BASE_STYLE_CSS = `
@layer pallattu {
  .pc-chart-root {
    position: relative;
    container-type: inline-size;
    container-name: pc-chart;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    font-family: var(--pd-font-family, inherit);
    color: var(--pd-text, #0f172a);
  }
  .pc-chart-canvas {
    flex: 1;
    min-height: 0;
    position: relative;
  }
  .pc-chart-navigator-slot {
    flex-shrink: 0;
  }
  .pc-chart-legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
    padding-top: 6px;
    font-size: 12px;
  }
  .pc-chart-canvas svg text,
  .pc-kpi-value {
    font-variant-numeric: tabular-nums;
  }
  .pc-chart-tooltip {
    position: absolute;
    pointer-events: none;
    z-index: 30;
    min-width: 120px;
    padding: 8px 10px;
    border-radius: 6px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface-overlay, var(--pd-surface, #ffffff));
    color: var(--pd-text, #0f172a);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    max-width: calc(100% - 16px);
    box-sizing: border-box;
    overflow-wrap: anywhere;
    box-shadow: var(--pd-shadow-md, 0 6px 18px rgba(15, 23, 42, 0.14));
  }
  .pc-tooltip-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-weight: 600;
    margin-bottom: 4px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--pd-border, #cbd5e1);
  }
  .pc-tooltip-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .pc-tooltip-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .pc-tooltip-swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .pc-tooltip-label {
    color: var(--pd-text-muted, #475569);
  }
  .pc-tooltip-header .pc-tooltip-label {
    color: var(--pd-text, #0f172a);
  }
  .pc-tooltip-value {
    font-weight: 600;
    text-align: end;
    font-variant-numeric: tabular-nums;
    color: var(--pd-text, #0f172a);
  }
  .pc-chart-overlay-actions {
    position: absolute;
    top: 6px;
    inset-inline-end: 8px;
    z-index: 25;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    max-width: calc(100% - 16px);
    pointer-events: none;
  }
  .pc-chart-overlay-btn {
    pointer-events: auto;
    padding: 2px 8px;
    font-size: 11px;
    font-weight: 600;
    border-radius: 4px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface, #ffffff);
    color: var(--pd-text, #0f172a);
    cursor: pointer;
  }
  .pc-chart-overlay-btn:focus-visible {
    outline: 2px solid var(--pd-accent, #1d4ed8);
    outline-offset: 2px;
  }
  .pc-chart-selection-live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .pc-chart-downsample-badge {
    position: absolute;
    top: 6px;
    left: 8px;
    z-index: 24;
    padding: 2px 7px;
    font-size: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    border-radius: 4px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface-subtle, #f1f5f9);
    color: var(--pd-text-muted, #475569);
    pointer-events: none;
  }
  @container pc-chart (max-width: 420px) {
    .pc-chart-legend {
      gap: 6px 10px;
      font-size: 11px;
      justify-content: flex-start;
    }
    .pc-chart-overlay-actions {
      top: 4px;
      inset-inline-end: 4px;
      gap: 4px;
    }
    .pc-chart-overlay-btn {
      padding: 2px 6px;
      font-size: 10px;
    }
    .pc-chart-downsample-badge {
      top: 4px;
      left: 4px;
      font-size: 9.5px;
    }
    .pc-chart-canvas svg text {
      font-size: 10px;
    }
  }
  @media (pointer: coarse) {
    .pc-chart-overlay-btn {
      min-height: 40px;
      min-width: 40px;
      padding: 6px 12px;
      font-size: 12px;
    }
    .pc-chart-legend button,
    .pc-chart-legend [role="button"] {
      min-height: 40px;
      padding: 6px 10px;
    }
  }
  @media (forced-colors: active) {
    .pc-chart-tooltip {
      background: Canvas;
      color: CanvasText;
      border-color: CanvasText;
    }
    .pc-chart-overlay-btn {
      background: ButtonFace;
      color: ButtonText;
      border-color: ButtonBorder;
    }
    .pc-chart-overlay-btn:focus-visible,
    .pc-chart-canvas [tabindex]:focus-visible,
    .pc-chart-legend button:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  }
  .pc-chart-canvas [data-series-key],
  .pc-chart-legend [data-pc-legend-series] {
    transition: opacity var(--pd-duration-fast, 120ms) var(--pd-ease-standard, cubic-bezier(0.2, 0, 0, 1));
  }
  .pc-chart-canvas .pc-series-dimmed,
  .pc-chart-legend .pc-series-dimmed {
    opacity: 0.32;
  }
  .pc-chart-canvas .pc-series-emphasized,
  .pc-chart-legend .pc-series-emphasized {
    opacity: 1;
  }
  @media (prefers-reduced-motion: reduce) {
    .pc-chart-root,
    .pc-chart-root *,
    .pc-chart-canvas [data-series-key],
    .pc-chart-legend [data-pc-legend-series] {
      transition: none !important;
      animation: none !important;
    }
  }
}
`.trim();

/** Injects chart base chrome styles wrapped in `@layer pallattu` once per document or shadow root. */
export function ensureChartBaseStyles(rootEl: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const rootNode = rootEl.getRootNode();
  const host = rootNode instanceof ShadowRoot ? rootNode : document.head;
  if (!host || host.querySelector('style[data-pc-base-styles="true"]')) return;
  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-pc-base-styles', 'true');
  styleEl.textContent = CHART_BASE_STYLE_CSS;
  host.appendChild(styleEl);
}

function createChartOverlayButton(
  text: string,
  dataAttr: string,
  ariaLabel: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pc-chart-overlay-btn';
  btn.textContent = text;
  btn.setAttribute(dataAttr, 'true');
  btn.setAttribute('aria-label', ariaLabel);
  btn.style.display = 'none';
  btn.addEventListener('click', onClick);
  return btn;
}

/** Creates the standalone chart DOM hierarchy, keyboard handlers, and accessibility overlays. */
export function createChartDomScaffold(callbacks: ChartDomCallbacks): ChartDomScaffold {
  const rootEl = document.createElement('div');
  rootEl.className = 'pc-chart-root';

  const canvasEl = document.createElement('div');
  canvasEl.className = 'pc-chart-canvas';

  const navigatorEl = document.createElement('div');
  navigatorEl.className = 'pc-chart-navigator-slot';
  navigatorEl.style.display = 'none';

  const legendEl = document.createElement('div');
  legendEl.className = 'pc-chart-legend';

  const tooltipEl = document.createElement('div');
  tooltipEl.className = 'pc-chart-tooltip';
  tooltipEl.style.display = 'none';

  const resetZoomBtn = createChartOverlayButton(
    'Reset zoom',
    'data-pc-reset-zoom',
    'Reset chart zoom',
    callbacks.onResetZoom
  );

  const clearSelectionBtn = createChartOverlayButton(
    'Clear selection',
    'data-pc-clear-selection',
    'Clear point selection',
    callbacks.onClearSelection
  );

  const selectionLiveEl = document.createElement('div');
  selectionLiveEl.className = 'pc-chart-selection-live';
  selectionLiveEl.setAttribute('data-pc-selection-status', 'true');

  canvasEl.addEventListener('focusin', (event) => {
    const mark = event.target;
    if (!(mark instanceof SVGElement)) return;
    if (
      mark.getAttribute('role') !== 'button' &&
      mark.getAttribute('data-pc-focusable-mark') !== 'true'
    ) {
      return;
    }
    const label = mark.getAttribute('aria-label');
    if (!label) return;
    callbacks.onShowMarkTooltip(mark.getBoundingClientRect(), label);
  });
  canvasEl.addEventListener('focusout', (event) => {
    if (event.target instanceof SVGElement) callbacks.onHideTooltip();
  });
  canvasEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && tooltipEl.style.display !== 'none') {
      ev.preventDefault();
      callbacks.onHideTooltip();
      return;
    }
    if (ev.key === 'Escape' && callbacks.hasPointSelection()) {
      ev.preventDefault();
      callbacks.onClearSelection();
      return;
    }
    const opts = callbacks.getOptions();
    if (!opts.interactiveZoom && !opts.showNavigator) return;
    const wasHitbox =
      ev.target instanceof Element &&
      (ev.target.getAttribute('data-pc-canvas-hitbox') === 'true' ||
        ev.target.getAttribute('data-pc-dense-hitbox') === 'true');
    const restoreCanvasFocus = (): void => {
      if (wasHitbox) {
        const nextHitbox = canvasEl.querySelector<SVGElement>(
          '[data-pc-canvas-hitbox="true"], [data-pc-dense-hitbox="true"]'
        );
        if (nextHitbox && typeof nextHitbox.focus === 'function') {
          nextHitbox.focus();
        }
      }
    };
    if (ev.key === '+' || ev.key === '=') {
      ev.preventDefault();
      callbacks.onZoomIn(0.75);
      restoreCanvasFocus();
    } else if (ev.key === '-' || ev.key === '_') {
      ev.preventDefault();
      callbacks.onZoomOut(1.33);
      restoreCanvasFocus();
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      callbacks.onPan(-0.12);
      restoreCanvasFocus();
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      callbacks.onPan(0.12);
      restoreCanvasFocus();
    } else if (ev.key === '0' || ev.key === 'Escape') {
      if (!isFullViewport(callbacks.getViewport())) {
        ev.preventDefault();
        callbacks.onResetZoom();
        restoreCanvasFocus();
      }
    }
  });

  const downsampleBadgeEl = document.createElement('div');
  downsampleBadgeEl.className = 'pc-chart-downsample-badge';
  downsampleBadgeEl.setAttribute('data-pc-downsample-badge', 'true');
  downsampleBadgeEl.style.display = 'none';

  const overlayActionsEl = document.createElement('div');
  overlayActionsEl.className = 'pc-chart-overlay-actions';
  overlayActionsEl.setAttribute('data-pc-overlay-actions', 'true');
  overlayActionsEl.append(clearSelectionBtn, resetZoomBtn);

  rootEl.append(
    canvasEl,
    navigatorEl,
    legendEl,
    downsampleBadgeEl,
    overlayActionsEl,
    selectionLiveEl,
    tooltipEl
  );

  return {
    rootEl,
    canvasEl,
    navigatorEl,
    legendEl,
    tooltipEl,
    overlayActionsEl,
    resetZoomBtn,
    clearSelectionBtn,
    selectionLiveEl,
    downsampleBadgeEl,
  };
}

/** Applies directionality, reset-zoom copy, and `--pd-*` CSS custom property theme overrides. */
export function applyChartThemeOverrides(
  rootEl: HTMLElement,
  resetZoomBtn: HTMLButtonElement,
  options: ChartOptions,
  previouslyApplied: string[]
): string[] {
  for (const prop of previouslyApplied) {
    rootEl.style.removeProperty(prop);
  }
  const nextApplied: string[] = [];

  if (options.dir) {
    rootEl.setAttribute('dir', options.dir);
  } else {
    rootEl.removeAttribute('dir');
  }
  resetZoomBtn.textContent = options.messages?.resetZoom ?? 'Reset Zoom';

  const t = options.theme;
  if (!t) return nextApplied;

  const setProp = (prop: string, value: string | undefined): void => {
    if (!value) return;
    rootEl.style.setProperty(prop, value);
    nextApplied.push(prop);
  };

  setProp('--pd-font-family', t.fontFamily);
  setProp('--pd-bg', t.bg);
  setProp('--pd-surface', t.surface ?? t.background);
  setProp('--pd-surface-subtle', t.surfaceSubtle);
  setProp('--pd-surface-raised', t.surfaceRaised);
  setProp('--pd-surface-overlay', t.surfaceOverlay);
  setProp('--pd-text', t.text);
  setProp('--pd-text-muted', t.textMuted);
  setProp('--pd-border', t.border);
  setProp('--pd-accent', t.accent);
  setProp('--pd-accent-hover', t.accentHover);
  setProp('--pd-accent-text', t.accentText);
  setProp('--pd-radius', t.radius);
  setProp('--pd-shadow', t.shadow);
  if (t.colors && t.colors.length > 0) {
    t.colors.forEach((c, idx) => {
      setProp(`--pd-chart-${idx + 1}`, c);
    });
  }
  return nextApplied;
}

const CANVAS_FOCUS_ATTRS = [
  'data-pc-sankey-node',
  'data-pc-sankey-link',
  'data-pc-geo-region',
  'data-pc-point-key',
  'data-pc-canvas-hitbox',
  'data-pc-dense-hitbox',
  'aria-label',
] as const;

export interface CanvasFocusKey {
  attr: string;
  value: string;
}

export function captureCanvasFocusKey(canvasEl: HTMLElement): CanvasFocusKey | null {
  if (typeof document === 'undefined') return null;
  const active = document.activeElement;
  if (!active || !canvasEl.contains(active)) return null;
  for (const attr of CANVAS_FOCUS_ATTRS) {
    const value = active.getAttribute(attr);
    if (value) return { attr, value };
  }
  return null;
}

export function restoreCanvasFocus(canvasEl: HTMLElement, key: CanvasFocusKey | null): void {
  if (typeof document === 'undefined' || !key) return;
  const active = document.activeElement;
  if (active && canvasEl.contains(active)) return;
  const candidates = canvasEl.querySelectorAll(`[${key.attr}]`);
  for (const el of candidates) {
    if (el.getAttribute(key.attr) === key.value) {
      const focusable = el as unknown as { focus?: (options?: { preventScroll?: boolean }) => void };
      if (typeof focusable.focus === 'function') {
        focusable.focus({ preventScroll: true });
      }
      return;
    }
  }
}
