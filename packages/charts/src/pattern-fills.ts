const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, String(val));
  }
  return el;
}

export const PATTERN_COUNT = 6;

const PATTERN_KINDS = [
  'diagonal',
  'reverse-diagonal',
  'dots',
  'horizontal',
  'vertical',
  'crosshatch',
] as const;

export type ChartPatternKind = (typeof PATTERN_KINDS)[number];

let nextPatternPrefixId = 0;

function populatePatternShapes(pattern: SVGPatternElement, color: string, kind: ChartPatternKind): void {
  pattern.appendChild(createSvgEl('rect', { width: 8, height: 8, fill: color }));
  const stroke = 'rgba(255, 255, 255, 0.45)';
  switch (kind) {
    case 'diagonal':
      pattern.appendChild(
        createSvgEl('path', { d: 'M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4', stroke, 'stroke-width': 1.5 })
      );
      break;
    case 'reverse-diagonal':
      pattern.appendChild(
        createSvgEl('path', { d: 'M-2,6 l4,4 M0,0 l8,8 M6,-2 l4,4', stroke, 'stroke-width': 1.5 })
      );
      break;
    case 'dots':
      pattern.appendChild(createSvgEl('circle', { cx: 2, cy: 2, r: 1.1, fill: stroke }));
      pattern.appendChild(createSvgEl('circle', { cx: 6, cy: 6, r: 1.1, fill: stroke }));
      break;
    case 'horizontal':
      pattern.appendChild(createSvgEl('line', { x1: 0, y1: 2, x2: 8, y2: 2, stroke, 'stroke-width': 1.3 }));
      pattern.appendChild(createSvgEl('line', { x1: 0, y1: 6, x2: 8, y2: 6, stroke, 'stroke-width': 1.3 }));
      break;
    case 'vertical':
      pattern.appendChild(createSvgEl('line', { x1: 2, y1: 0, x2: 2, y2: 8, stroke, 'stroke-width': 1.3 }));
      pattern.appendChild(createSvgEl('line', { x1: 6, y1: 0, x2: 6, y2: 8, stroke, 'stroke-width': 1.3 }));
      break;
    case 'crosshatch':
      pattern.appendChild(
        createSvgEl('path', { d: 'M0,0 l8,8 M8,0 l-8,8', stroke, 'stroke-width': 1.1 })
      );
      break;
  }
}

export function getPatternKind(index: number): ChartPatternKind {
  const safe = ((Math.trunc(index) % PATTERN_COUNT) + PATTERN_COUNT) % PATTERN_COUNT;
  return PATTERN_KINDS[safe]!;
}

/**
 * Creates unique `<defs><pattern>` entries for each series inside the given SVG
 * and returns a map of series key -> `url(#patternId)`.
 */
export function ensureSeriesPatternDefs(
  svg: SVGSVGElement,
  seriesKeys: string[],
  colorMap: Map<string, string>
): Map<string, string> {
  const out = new Map<string, string>();
  if (seriesKeys.length === 0) return out;

  const prefix = `pc-pat-${++nextPatternPrefixId}`;
  let defs = svg.querySelector<SVGDefsElement>('defs');
  if (!defs) {
    defs = createSvgEl('defs');
    svg.prepend(defs);
  }

  seriesKeys.forEach((key, idx) => {
    const color = colorMap.get(key) ?? '#1d4ed8';
    const kind = getPatternKind(idx);
    const id = `${prefix}-${idx}`;
    const pattern = createSvgEl('pattern', {
      id,
      width: 8,
      height: 8,
      patternUnits: 'userSpaceOnUse',
      'data-pc-pattern-kind': kind,
    });
    populatePatternShapes(pattern, color, kind);
    defs!.appendChild(pattern);
    out.set(key, `url(#${id})`);
  });

  return out;
}

/** Creates a compact 12x12 SVG swatch displaying the matching series pattern. */
export function createLegendPatternSwatchSvg(color: string, patternIndex: number): SVGSVGElement {
  const kind = getPatternKind(patternIndex);
  const id = `pc-leg-pat-${++nextPatternPrefixId}`;
  const svg = createSvgEl('svg', {
    width: 12,
    height: 12,
    viewBox: '0 0 12 12',
    'aria-hidden': 'true',
    'data-pc-pattern-swatch': kind,
    style: 'flex-shrink:0;display:block;border-radius:2px;',
  });
  const defs = createSvgEl('defs');
  const pattern = createSvgEl('pattern', {
    id,
    width: 8,
    height: 8,
    patternUnits: 'userSpaceOnUse',
  });
  populatePatternShapes(pattern, color, kind);
  defs.appendChild(pattern);
  svg.appendChild(defs);
  svg.appendChild(createSvgEl('rect', { width: 12, height: 12, rx: 2, fill: `url(#${id})` }));
  return svg;
}
