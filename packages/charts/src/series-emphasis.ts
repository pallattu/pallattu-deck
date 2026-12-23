export type SeriesEmphasisRole = 'emphasized' | 'dimmed' | 'normal';

/**
 * Pure helper computing emphasis role per series for multi-series hover/focus de-emphasis.
 * Single-series charts and cleared states always return `'normal'`.
 */
export function computeSeriesEmphasisState(
  seriesKeys: string[],
  activeKey: string | null
): Map<string, SeriesEmphasisRole> {
  const out = new Map<string, SeriesEmphasisRole>();
  const shouldDim = activeKey !== null && seriesKeys.length >= 2 && seriesKeys.includes(activeKey);
  for (const key of seriesKeys) {
    if (!shouldDim) out.set(key, 'normal');
    else out.set(key, key === activeKey ? 'emphasized' : 'dimmed');
  }
  return out;
}

function applyEmphasisClasses(
  svg: SVGSVGElement,
  legendEl: HTMLElement,
  seriesKeys: string[],
  activeKey: string | null
): void {
  const states = computeSeriesEmphasisState(seriesKeys, activeKey);
  if (activeKey && seriesKeys.length >= 2 && states.get(activeKey) === 'emphasized') {
    svg.setAttribute('data-pc-active-series', activeKey);
  } else {
    svg.removeAttribute('data-pc-active-series');
  }

  const marks = svg.querySelectorAll<SVGElement>('[data-series-key]');
  for (const mark of marks) {
    const key = mark.getAttribute('data-series-key') ?? '';
    const role = states.get(key) ?? 'normal';
    mark.classList.toggle('pc-series-dimmed', role === 'dimmed');
    mark.classList.toggle('pc-series-emphasized', role === 'emphasized');
  }

  const legendItems = legendEl.querySelectorAll<HTMLElement>('[data-pc-legend-series]');
  for (const item of legendItems) {
    const key = item.getAttribute('data-pc-legend-series') ?? '';
    const role = states.get(key) ?? 'normal';
    item.classList.toggle('pc-series-dimmed', role === 'dimmed');
    item.classList.toggle('pc-series-emphasized', role === 'emphasized');
  }
}

/**
 * Attaches hover and keyboard-focus de-emphasis across SVG series marks and legend items.
 */
export function attachSvgSeriesEmphasis(
  svg: SVGSVGElement,
  legendEl: HTMLElement,
  seriesKeys: string[],
  enabled: boolean
): void {
  if (!enabled || seriesKeys.length < 2) return;

  let activeKey: string | null = null;
  const setActive = (next: string | null): void => {
    if (next === activeKey) return;
    activeKey = next;
    applyEmphasisClasses(svg, legendEl, seriesKeys, activeKey);
  };

  const resolveSvgKey = (target: EventTarget | null): string | null => {
    if (!(target instanceof Element)) return null;
    const match = target.closest('[data-series-key]');
    if (!match || !svg.contains(match)) return null;
    return match.getAttribute('data-series-key');
  };

  const resolveLegendKey = (target: EventTarget | null): string | null => {
    if (!(target instanceof Element)) return null;
    const match = target.closest('[data-pc-legend-series]');
    if (!match || !legendEl.contains(match)) return null;
    return match.getAttribute('data-pc-legend-series');
  };

  svg.addEventListener('pointerover', (ev) => {
    const key = resolveSvgKey(ev.target);
    if (key) setActive(key);
  });
  svg.addEventListener('pointerout', (ev) => {
    const related = resolveSvgKey(ev.relatedTarget);
    if (!related) setActive(null);
  });
  svg.addEventListener('pointerleave', () => setActive(null));
  svg.addEventListener('focusin', (ev) => {
    const key = resolveSvgKey(ev.target);
    if (key) setActive(key);
  });
  svg.addEventListener('focusout', (ev) => {
    const related = resolveSvgKey(ev.relatedTarget);
    if (!related) setActive(null);
  });

  legendEl.addEventListener('pointerover', (ev) => {
    const key = resolveLegendKey(ev.target);
    if (key) setActive(key);
  });
  legendEl.addEventListener('pointerout', (ev) => {
    const related = resolveLegendKey(ev.relatedTarget);
    if (!related) setActive(null);
  });
  legendEl.addEventListener('pointerleave', () => setActive(null));
  legendEl.addEventListener('focusin', (ev) => {
    const key = resolveLegendKey(ev.target);
    if (key) setActive(key);
  });
  legendEl.addEventListener('focusout', (ev) => {
    const related = resolveLegendKey(ev.relatedTarget);
    if (!related) setActive(null);
  });
}
