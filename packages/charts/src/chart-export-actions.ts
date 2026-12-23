import { buildSelfContainedSvg, type ExportLegendItem } from './export-svg.js';
import { toNumber } from './svg-helpers.js';
import type { ChartExportOptions, ChartOptions, ChartSeries } from './types.js';

export interface ChartTooltipLine {
  label: string;
  value?: string;
  color?: string;
  isHeader?: boolean;
}

export interface ChartTooltipPositionInput {
  pointerX: number;
  pointerY: number;
  containerWidth: number;
  containerHeight: number;
  tooltipWidth: number;
  tooltipHeight: number;
  offset?: number;
  padding?: number;
}

export interface ChartTooltipPositionResult {
  x: number;
  y: number;
  placementX: 'right' | 'left';
  placementY: 'top' | 'bottom';
}

/** Computes clamped, edge-flipping tooltip coordinates relative to the chart container. */
export function computeChartTooltipPosition(
  input: ChartTooltipPositionInput
): ChartTooltipPositionResult {
  const offset = input.offset ?? 10;
  const padding = input.padding ?? 8;
  const maxX = Math.max(padding, input.containerWidth - input.tooltipWidth - padding);
  const maxY = Math.max(padding, input.containerHeight - input.tooltipHeight - padding);

  let placementX: 'right' | 'left' = 'right';
  let rawX = input.pointerX + offset;
  if (rawX + input.tooltipWidth > input.containerWidth - padding) {
    placementX = 'left';
    rawX = input.pointerX - input.tooltipWidth - offset;
  }

  let placementY: 'top' | 'bottom' = 'top';
  let rawY = input.pointerY - input.tooltipHeight - offset;
  if (rawY < padding) {
    placementY = 'bottom';
    rawY = input.pointerY + offset;
  }

  return {
    x: Math.max(padding, Math.min(maxX, rawX)),
    y: Math.max(padding, Math.min(maxY, rawY)),
    placementX,
    placementY,
  };
}

function applyTooltipPlacement(
  rootEl: HTMLElement,
  tooltipEl: HTMLElement,
  clientX: number,
  clientY: number,
  offset = 10
): void {
  const rect = rootEl.getBoundingClientRect();
  tooltipEl.style.display = 'block';
  const pos = computeChartTooltipPosition({
    pointerX: clientX - rect.left,
    pointerY: clientY - rect.top,
    containerWidth: rect.width,
    containerHeight: rect.height,
    tooltipWidth: tooltipEl.offsetWidth,
    tooltipHeight: tooltipEl.offsetHeight,
    offset,
  });
  tooltipEl.style.left = `${pos.x}px`;
  tooltipEl.style.top = `${pos.y}px`;
  tooltipEl.dataset.pcTooltipPlacement = `${pos.placementY}-${pos.placementX}`;
}

/** Positions and displays the hover/focus tooltip as a structured card within chart bounds. */
export function positionChartTextTooltip(
  rootEl: HTMLElement,
  tooltipEl: HTMLElement,
  clientX: number,
  clientY: number,
  text: string
): void {
  tooltipEl.innerHTML = '';
  const parts = text.split(/\r?\n/).filter((p) => p.length > 0);
  if (parts.length > 1) {
    parts.forEach((part, idx) => {
      const row = document.createElement('div');
      row.className = idx === 0 ? 'pc-tooltip-header' : 'pc-tooltip-row';
      row.textContent = part;
      tooltipEl.appendChild(row);
    });
  } else {
    const colonIdx = text.indexOf(': ');
    if (colonIdx > 0 && colonIdx < text.length - 2) {
      const row = document.createElement('div');
      row.className = 'pc-tooltip-row';
      const lbl = document.createElement('span');
      lbl.className = 'pc-tooltip-label';
      lbl.textContent = text.slice(0, colonIdx + 2);
      const val = document.createElement('span');
      val.className = 'pc-tooltip-value';
      val.textContent = text.slice(colonIdx + 2);
      row.append(lbl, val);
      tooltipEl.appendChild(row);
    } else {
      const row = document.createElement('div');
      row.className = 'pc-tooltip-row';
      row.textContent = text;
      tooltipEl.appendChild(row);
    }
  }
  applyTooltipPlacement(rootEl, tooltipEl, clientX, clientY, 10);
}

/** Renders and positions a multi-row shared series HTML tooltip. */
export function positionChartHtmlTooltip(
  rootEl: HTMLElement,
  tooltipEl: HTMLElement,
  clientX: number,
  clientY: number,
  lines: ChartTooltipLine[]
): void {
  tooltipEl.innerHTML = '';
  for (const line of lines) {
    const row = document.createElement('div');
    row.className = line.isHeader ? 'pc-tooltip-header' : 'pc-tooltip-row';

    const left = document.createElement('span');
    left.className = 'pc-tooltip-left';
    if (line.color) {
      const dot = document.createElement('span');
      dot.className = 'pc-tooltip-swatch';
      dot.style.background = line.color;
      left.appendChild(dot);
    }
    const lbl = document.createElement('span');
    lbl.className = 'pc-tooltip-label';
    lbl.textContent = line.label;
    left.appendChild(lbl);
    row.appendChild(left);

    if (line.value !== undefined) {
      const val = document.createElement('span');
      val.className = 'pc-tooltip-value';
      val.textContent = line.value;
      row.appendChild(val);
    }
    tooltipEl.appendChild(row);
  }
  applyTooltipPlacement(rootEl, tooltipEl, clientX, clientY, 12);
}

/** Builds slice-level export legend items for pie and donut charts. */
export function buildPieExportLegendItems(
  options: ChartOptions,
  palette: readonly string[]
): ExportLegendItem[] {
  const data = options.data ?? [];
  const xField = options.xField ?? '';
  const yField = options.yField ?? options.series?.[0]?.key ?? '';
  if (!yField || data.length === 0 || palette.length === 0) return [];
  const total = data.reduce((sum, row) => sum + Math.max(0, toNumber(row[yField])), 0);
  if (total <= 0) return [];
  return data.map((row, idx) => {
    const value = Math.max(0, toNumber(row[yField]));
    const category = xField ? row[xField] : idx;
    const pct = (value / total) * 100;
    return {
      label: `${String(category)} (${pct.toFixed(0)}%)`,
      color: palette[idx % palette.length]!,
    };
  });
}

/** Resolves export legend visibility and items independently of the on-screen legend. */
export function resolveExportLegendItems(params: {
  allSeries: ChartSeries[];
  showLegend: boolean;
  includeLegend?: boolean;
  hiddenSeries: ReadonlySet<string>;
  getSeriesColor: (series: ChartSeries, idx: number) => string;
  legendItemsOverride?: ExportLegendItem[];
}): { includeLegend: boolean; legendItems: ExportLegendItem[] } {
  const includeLegend = params.includeLegend ?? params.showLegend;
  if (!includeLegend) {
    return { includeLegend: false, legendItems: [] };
  }
  const legendItems =
    params.legendItemsOverride ??
    params.allSeries.map((s, idx) => ({
      label: s.label ?? s.key,
      color: params.getSeriesColor(s, idx),
      hidden: params.hiddenSeries.has(s.key),
      lineStyle: s.lineStyle,
      strokeDasharray: s.strokeDasharray,
      marker: s.marker,
    }));
  return { includeLegend: true, legendItems };
}

/** Serializes the active chart SVG with optional resolved legend and theme background. */
export function exportChartSvgMarkup(params: {
  rootEl: HTMLElement;
  canvasEl: HTMLElement;
  allSeries: ChartSeries[];
  showLegend: boolean;
  hiddenSeries: ReadonlySet<string>;
  getSeriesColor: (series: ChartSeries, idx: number) => string;
  exportOptions?: ChartExportOptions;
  legendItemsOverride?: ExportLegendItem[];
}): string | null {
  const svg = params.canvasEl.querySelector('svg');
  if (!svg) return null;
  const { includeLegend, legendItems } = resolveExportLegendItems({
    allSeries: params.allSeries,
    showLegend: params.showLegend,
    includeLegend: params.exportOptions?.includeLegend,
    hiddenSeries: params.hiddenSeries,
    getSeriesColor: params.getSeriesColor,
    legendItemsOverride: params.legendItemsOverride,
  });
  let rasterLayer:
    | { href: string; x: number; y: number; width: number; height: number }
    | undefined;
  const canvasLayer = params.canvasEl.querySelector<HTMLCanvasElement>('canvas[data-pc-canvas-layer="true"]');
  if (canvasLayer) {
    const rx = Number(canvasLayer.getAttribute('data-pc-plot-x'));
    const ry = Number(canvasLayer.getAttribute('data-pc-plot-y'));
    const rw = Number(canvasLayer.getAttribute('data-pc-plot-w'));
    const rh = Number(canvasLayer.getAttribute('data-pc-plot-h'));
    if (Number.isFinite(rx) && Number.isFinite(ry) && rw > 0 && rh > 0) {
      rasterLayer = {
        href: canvasLayer.toDataURL('image/png'),
        x: rx,
        y: ry,
        width: rw,
        height: rh,
      };
    }
  }
  return buildSelfContainedSvg({
    rootEl: params.rootEl,
    svg,
    legendItems,
    includeLegend,
    background: params.exportOptions?.background,
    rasterLayer,
  });
}

/** Downloads serialized SVG markup to disk via a temporary Blob URL. */
export function downloadChartSvgMarkup(markup: string | null, filename: string): boolean {
  if (!markup) return false;
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

/** Rasterizes serialized SVG markup onto an offscreen canvas and returns a PNG data URL. */
export async function exportChartPngDataUrlAsync(
  markup: string | null,
  scale = 2
): Promise<string | null> {
  if (!markup) return null;
  const parser = new DOMParser();
  const doc = parser.parseFromString(markup, 'image/svg+xml');
  const parsedSvg = doc.querySelector('svg');
  const width = Number(parsedSvg?.getAttribute('width')) || 600;
  const height = Number(parsedSvg?.getAttribute('height')) || 360;

  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Downloads a PNG image generated from serialized SVG markup. */
export async function downloadChartPngDataUrl(
  pngUrl: string | null,
  filename: string
): Promise<boolean> {
  if (!pngUrl) return false;
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = filename;
  link.click();
  return true;
}
