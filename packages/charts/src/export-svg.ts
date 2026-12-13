import {
  createMarkerSvgElement,
  resolveLineDasharray,
  resolveMarkerConfig,
} from './series-style.js';
import { SVG_NS, createSvgEl } from './svg-helpers.js';
import type { SeriesLineStyle, SeriesMarkerConfig, SeriesMarkerShape } from './types.js';

export interface ExportLegendItem {
  label: string;
  color: string;
  hidden?: boolean;
  lineStyle?: SeriesLineStyle;
  strokeDasharray?: string;
  marker?: SeriesMarkerShape | SeriesMarkerConfig;
}

export interface ResolvedSvgExportOptions {
  rootEl: HTMLElement;
  svg: SVGSVGElement;
  legendItems?: ExportLegendItem[];
  includeLegend?: boolean;
  background?: string;
  rasterLayer?: { href: string; x: number; y: number; width: number; height: number };
}

const CSS_VAR_RE = /var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g;

export interface ExportThemeColors {
  background: string;
  text: string;
  textMuted: string;
  border: string;
  overrides: Record<string, string>;
}

function parseRgbColor(raw: string): [number, number, number] | null {
  const s = raw.trim().toLowerCase();
  const hex3 = s.match(/^#([0-9a-f]{3})$/);
  if (hex3) {
    const h = hex3[1]!;
    return [
      Number.parseInt(h[0]! + h[0]!, 16),
      Number.parseInt(h[1]! + h[1]!, 16),
      Number.parseInt(h[2]! + h[2]!, 16),
    ];
  }
  const hex6 = s.match(/^#([0-9a-f]{6})$/);
  if (hex6) {
    const h = hex6[1]!;
    return [
      Number.parseInt(h.slice(0, 2), 16),
      Number.parseInt(h.slice(2, 4), 16),
      Number.parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = s.match(/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const ch = [r, g, b].map((v) => {
    const n = Math.max(0, Math.min(255, v)) / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** Computes WCAG 2.x contrast ratio between two CSS hex/rgb color strings. */
export function computeColorContrast(fg: string, bg: string): number | null {
  const fgRgb = parseRgbColor(fg);
  const bgRgb = parseRgbColor(bg);
  if (!fgRgb || !bgRgb) return null;
  const l1 = relativeLuminance(fgRgb);
  const l2 = relativeLuminance(bgRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Resolves export surface, text, and border colors, enforcing >=4.5:1 contrast on background overrides. */
export function resolveExportThemeColors(
  computed: Pick<CSSStyleDeclaration, 'getPropertyValue'> | null,
  backgroundOverride?: string
): ExportThemeColors {
  const read = (name: string): string => computed?.getPropertyValue(name).trim() ?? '';
  const background = backgroundOverride || read('--pd-surface') || '#ffffff';
  const bgRgb = parseRgbColor(background);
  const isDarkBg = bgRgb ? relativeLuminance(bgRgb) < 0.25 : false;

  const fallbackText = isDarkBg ? '#f8fafc' : '#0f172a';
  const fallbackTextMuted = isDarkBg ? '#cbd5e1' : '#475569';
  const fallbackBorder = isDarkBg ? '#334155' : '#e2e8f0';

  const rawText = read('--pd-text');
  const rawTextMuted = read('--pd-text-muted');
  const rawBorder = read('--pd-border');

  let text = rawText || fallbackText;
  let textMuted = rawTextMuted || (isDarkBg ? fallbackTextMuted : '#64748b');
  let border = rawBorder || fallbackBorder;
  const overrides: Record<string, string> = {};

  if (backgroundOverride) {
    overrides['--pd-surface'] = backgroundOverride;
    const mutedContrast = rawTextMuted ? computeColorContrast(rawTextMuted, background) : 0;
    if (!rawTextMuted || (mutedContrast !== null && mutedContrast < 4.5)) {
      textMuted = fallbackTextMuted;
      overrides['--pd-text-muted'] = fallbackTextMuted;
    }
    if (!rawBorder || (mutedContrast !== null && mutedContrast < 4.5)) {
      border = fallbackBorder;
      overrides['--pd-border'] = fallbackBorder;
    }
    const textContrast = rawText ? computeColorContrast(rawText, background) : 0;
    if (!rawText || (textContrast !== null && textContrast < 4.5)) {
      text = fallbackText;
      overrides['--pd-text'] = fallbackText;
    }
  }

  return { background, text, textMuted, border, overrides };
}

function resolveCssVarsInString(
  raw: string,
  computed: CSSStyleDeclaration,
  overrides: Record<string, string>
): string {
  return raw.replace(CSS_VAR_RE, (_match, varName: string, fallback?: string) => {
    if (overrides[varName]) {
      return overrides[varName]!;
    }
    const val = computed.getPropertyValue(varName).trim();
    return val || (fallback ? fallback.trim() : '#0f172a');
  });
}

function wrapLegendLabel(label: string, maxWidth: number, measure: (text: string) => number): string[] {
  if (measure(label) <= maxWidth) return [label];

  const lines: string[] = [];
  let line = '';
  for (const word of label.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (line && measure(line + character) > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  lines.push(line);
  return lines;
}

function buildExportLegend(
  items: ExportLegendItem[],
  chartWidth: number,
  chartHeight: number,
  fontFamily: string,
  textColor: string,
  bgColor: string
): { element: SVGGElement; height: number } {
  const fontSize = 11;
  const lineHeight = 14;
  const padding = 12;
  const itemGap = 12;
  const rowGap = 6;
  const availableWidth = chartWidth - padding * 2;
  const context = document.createElement('canvas').getContext('2d');
  if (context) context.font = `${fontSize}px ${fontFamily}`;
  const measure = (text: string) => context?.measureText(text).width ?? text.length * fontSize;

  const element = createSvgEl('g', {
    'data-pc-export-legend': 'true',
    transform: `translate(0, ${chartHeight})`,
  });
  const entries = items.map(item => {
    const hasLineStyle =
      item.lineStyle !== undefined || item.strokeDasharray !== undefined;
    const markerCfg =
      item.marker !== undefined ? resolveMarkerConfig(item.marker) : null;
    const useStyledSwatch = hasLineStyle || Boolean(markerCfg && markerCfg.visible);
    const swatchWidth = hasLineStyle ? 20 : useStyledSwatch ? 12 : 10;
    const labelOffset = swatchWidth + 5;
    const lines = wrapLegendLabel(item.label, availableWidth - labelOffset - 2, measure);
    const width = labelOffset + Math.ceil(Math.max(...lines.map(measure))) + 2;
    return { item, lines, width, swatchWidth, labelOffset, hasLineStyle, markerCfg, useStyledSwatch };
  });

  let row: typeof entries = [];
  let rowWidth = 0;
  let y = rowGap;
  function appendRow(): void {
    let x = (chartWidth - rowWidth) / 2;
    let lineCount = 1;
    for (const entry of row) {
      const { item, lines, width, swatchWidth, labelOffset, hasLineStyle, markerCfg, useStyledSwatch } = entry;
      if (useStyledSwatch) {
        if (hasLineStyle) {
          const dash = resolveLineDasharray(item.lineStyle, item.strokeDasharray);
          const lineAttrs: Record<string, string | number> = {
            x1: x,
            x2: x + swatchWidth,
            y1: y + 8,
            y2: y + 8,
            stroke: item.color,
            'stroke-width': 2.25,
            'stroke-linecap': 'round',
            opacity: item.hidden ? 0.4 : 1,
          };
          if (dash) lineAttrs['stroke-dasharray'] = dash;
          element.append(createSvgEl('line', lineAttrs));
        }
        if (markerCfg && markerCfg.visible) {
          element.append(
            createMarkerSvgElement({
              shape: markerCfg.shape,
              cx: x + swatchWidth / 2,
              cy: y + 8,
              size: 3.5,
              color: item.color,
              hollow: markerCfg.hollow,
              seriesKey: item.label,
              opacity: item.hidden ? 0.4 : 1,
              hollowFill: bgColor,
            })
          );
        }
      } else {
        element.append(createSvgEl('rect', {
          x, y: y + 3, width: swatchWidth, height: 10, rx: 2,
          fill: item.color, opacity: item.hidden ? 0.4 : 1,
        }));
      }
      const text = createSvgEl('text', {
        fill: textColor, 'font-size': fontSize, opacity: item.hidden ? 0.5 : 1, 'aria-label': item.label,
      });
      lines.forEach((line, index) => {
        const span = createSvgEl('tspan', { x: x + labelOffset, y: y + 12 + index * lineHeight });
        span.textContent = line;
        text.append(span);
      });
      element.append(text);
      x += width + itemGap;
      lineCount = Math.max(lineCount, lines.length);
    }
    y += lineCount * lineHeight + rowGap;
  }

  for (const entry of entries) {
    if (row.length && rowWidth + itemGap + entry.width > availableWidth) {
      appendRow();
      row = [];
      rowWidth = 0;
    }
    rowWidth += (row.length ? itemGap : 0) + entry.width;
    row.push(entry);
  }
  appendRow();
  return { element, height: y + 2 };
}

/**
 * Produces a self-contained SVG string with resolved CSS custom properties,
 * explicit theme background, font-family, and optional embedded legend.
 */
export function buildSelfContainedSvg(opts: ResolvedSvgExportOptions): string {
  const computed = getComputedStyle(opts.rootEl);
  const themeColors = resolveExportThemeColors(computed, opts.background);
  const bg = themeColors.background;
  const textColor = themeColors.textMuted;
  const fontFamily =
    computed.fontFamily ||
    'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const clone = opts.svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('font-family', fontFamily);

  const origW = Number(clone.getAttribute('width')) || 600;
  const origH = Number(clone.getAttribute('height')) || 360;
  const visibleLegend =
    opts.includeLegend !== false && opts.legendItems && opts.legendItems.length > 0
      ? opts.legendItems
      : [];
  const legend = visibleLegend.length > 0
    ? buildExportLegend(visibleLegend, origW, origH, fontFamily, textColor, bg)
    : null;
  const totalH = origH + (legend?.height ?? 0);

  clone.setAttribute('width', String(origW));
  clone.setAttribute('height', String(totalH));
  clone.setAttribute('viewBox', `0 0 ${origW} ${totalH}`);

  // Insert solid theme background behind chart content (after <title>/<desc> if present)
  const bgRect = createSvgEl('rect', {
    x: 0,
    y: 0,
    width: origW,
    height: totalH,
    fill: bg,
    'data-pc-export-bg': 'true',
  });
  const firstDrawable = Array.from(clone.children).find(
    (c) => c.tagName.toLowerCase() !== 'title' && c.tagName.toLowerCase() !== 'desc'
  );
  if (firstDrawable) {
    clone.insertBefore(bgRect, firstDrawable);
  } else {
    clone.appendChild(bgRect);
  }

  if (opts.rasterLayer) {
    const imgEl = createSvgEl('image', {
      x: opts.rasterLayer.x,
      y: opts.rasterLayer.y,
      width: opts.rasterLayer.width,
      height: opts.rasterLayer.height,
      href: opts.rasterLayer.href,
      preserveAspectRatio: 'none',
      'data-pc-export-canvas': 'true',
    });
    clone.insertBefore(imgEl, bgRect.nextSibling);
  }

  // Embed legend directly in exported SVG so standalone SVG/PNG exports retain legends
  if (legend) clone.appendChild(legend.element);

  // Resolve all CSS variables in attributes and inline styles across the SVG subtree
  const allEls = [clone, ...Array.from(clone.querySelectorAll('*'))];
  for (const el of allEls) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.value.includes('var(')) {
        el.setAttribute(attr.name, resolveCssVarsInString(attr.value, computed, themeColors.overrides));
      }
    }
  }

  return new XMLSerializer().serializeToString(clone);
}
