export interface TableScrollShadowState {
  top: boolean;
  inlineStart: boolean;
  inlineEnd: boolean;
}

/**
 * Computes scroll-activated edge shadow flags using a 1px tolerance for subpixel rounding.
 */
export function computeTableScrollShadowState(params: {
  scrollLeft: number;
  scrollTop: number;
  scrollWidth: number;
  clientWidth: number;
}): TableScrollShadowState {
  const { scrollLeft, scrollTop, scrollWidth, clientWidth } = params;
  const top = scrollTop > 1;
  const maxHorizontal = Math.max(0, scrollWidth - clientWidth);
  if (maxHorizontal <= 1) {
    return { top, inlineStart: false, inlineEnd: false };
  }
  const absScroll = Math.abs(scrollLeft);
  return {
    top,
    inlineStart: absScroll > 1,
    inlineEnd: absScroll < maxHorizontal - 1,
  };
}

/**
 * Stamps `data-pt-scroll-top`, `data-pt-scroll-start`, and `data-pt-scroll-end`
 * on the table scroller element based on current scroll overflow and offsets.
 */
export function syncTableScrollShadows(scrollerEl: HTMLElement): void {
  const state = computeTableScrollShadowState({
    scrollLeft: scrollerEl.scrollLeft,
    scrollTop: scrollerEl.scrollTop,
    scrollWidth: scrollerEl.scrollWidth,
    clientWidth: scrollerEl.clientWidth,
  });
  if (state.top) scrollerEl.setAttribute('data-pt-scroll-top', 'true');
  else scrollerEl.removeAttribute('data-pt-scroll-top');
  if (state.inlineStart) scrollerEl.setAttribute('data-pt-scroll-start', 'true');
  else scrollerEl.removeAttribute('data-pt-scroll-start');
  if (state.inlineEnd) scrollerEl.setAttribute('data-pt-scroll-end', 'true');
  else scrollerEl.removeAttribute('data-pt-scroll-end');
}

/**
 * Resolves the innermost pinned edge (`'start'` for the last left-pinned column,
 * `'end'` for the first right-pinned column) so only the boundary edge shows an elevation shadow.
 */
export function resolvePinEdge(
  colKey: string,
  leftOffsets: Map<string, number>,
  rightOffsets: Map<string, number>
): 'start' | 'end' | null {
  if (leftOffsets.has(colKey)) {
    let maxKey = '';
    let maxVal = -Infinity;
    for (const [k, v] of leftOffsets.entries()) {
      if (v >= maxVal) {
        maxVal = v;
        maxKey = k;
      }
    }
    return colKey === maxKey ? 'start' : null;
  }
  if (rightOffsets.has(colKey)) {
    let maxKey = '';
    let maxVal = -Infinity;
    for (const [k, v] of rightOffsets.entries()) {
      if (v >= maxVal) {
        maxVal = v;
        maxKey = k;
      }
    }
    return colKey === maxKey ? 'end' : null;
  }
  return null;
}
