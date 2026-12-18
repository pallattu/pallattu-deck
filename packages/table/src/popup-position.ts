export interface ViewportPopupPositionParams {
  anchorRect: { left: number; right: number; top: number; bottom: number };
  preferredWidth: number;
  preferredHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  dir?: 'ltr' | 'rtl';
  coords?: { x: number; y: number };
  margin?: number;
}

export interface ClampedPopupPosition {
  left: number;
  top: number;
  maxWidth: number;
  maxHeight: number;
}

/**
 * Clamps a fixed-position menu or popover inside the active viewport for LTR,
 * RTL, narrow widths (320px/390px), and 200% zoom without horizontal clipping.
 */
export function clampViewportPopupPosition(
  params: ViewportPopupPositionParams
): ClampedPopupPosition {
  const margin = params.margin ?? 8;
  const maxWidth = Math.max(120, params.viewportWidth - margin * 2);
  const maxHeight = Math.max(120, params.viewportHeight - margin * 2);
  const effectiveWidth = Math.min(params.preferredWidth, maxWidth);
  const effectiveHeight = Math.min(params.preferredHeight, maxHeight);

  const rawLeft = params.coords
    ? params.coords.x
    : params.dir === 'rtl'
      ? params.anchorRect.right - effectiveWidth
      : params.anchorRect.left;
  const maxLeft = Math.max(margin, params.viewportWidth - margin - effectiveWidth);
  const left = Math.min(Math.max(margin, rawLeft), maxLeft);

  let rawTop = params.coords ? params.coords.y : params.anchorRect.bottom + 4;
  if (
    !params.coords &&
    rawTop + effectiveHeight > params.viewportHeight - margin &&
    params.anchorRect.top - effectiveHeight - 4 >= margin
  ) {
    rawTop = params.anchorRect.top - effectiveHeight - 4;
  }
  const maxTop = Math.max(margin, params.viewportHeight - margin - effectiveHeight);
  const top = Math.min(Math.max(margin, rawTop), maxTop);

  return { left, top, maxWidth, maxHeight };
}

/**
 * Re-clamps an already-mounted fixed popup using its measured box dimensions so
 * menus remain inside the viewport even when zoom or wrapping alters size.
 */
export function reclampMountedPopupElement(
  popupEl: HTMLElement,
  params: Omit<ViewportPopupPositionParams, 'preferredWidth' | 'preferredHeight' | 'viewportWidth' | 'viewportHeight'>
): void {
  if (typeof window === 'undefined') return;
  const rect = popupEl.getBoundingClientRect();
  const clamped = clampViewportPopupPosition({
    ...params,
    preferredWidth: Math.ceil(rect.width),
    preferredHeight: Math.ceil(rect.height),
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  });
  popupEl.style.left = `${clamped.left}px`;
  popupEl.style.top = `${clamped.top}px`;
  popupEl.style.maxWidth = `${clamped.maxWidth}px`;
  popupEl.style.maxHeight = `${clamped.maxHeight}px`;
}
