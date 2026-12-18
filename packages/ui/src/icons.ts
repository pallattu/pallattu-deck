import type { UiIconName } from './types.js';

const ICON_PATHS: Record<UiIconName, string> = {
  check: '<path d="M3.5 8.5 6.5 11.5 12.5 5"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.5v4M8 5h.01"/>',
  warning: '<path d="M8 2.2 14.2 13.2H1.8L8 2.2Z"/><path d="M8 6.5v3.2M8 11.5h.01"/>',
  error: '<circle cx="8" cy="8" r="6"/><path d="M5.7 5.7 10.3 10.3M10.3 5.7 5.7 10.3"/>',
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.4l2.2 1.4"/>',
  dot: '<circle cx="8" cy="8" r="3" fill="currentColor" stroke="none"/>',
  inbox: '<path d="M2.5 9.5h3.2l1.1 1.8h2.4l1.1-1.8h3.2"/><rect x="2.5" y="2.5" width="11" height="11" rx="2"/>',
  search: '<circle cx="7" cy="7" r="4.3"/><path d="m10.4 10.4 3.1 3.1"/>',
  folder: '<path d="M2 4.2a1.2 1.2 0 0 1 1.2-1.2h3l1.4 1.5h5.2A1.2 1.2 0 0 1 14 5.7v6.1a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 11.8V4.2Z"/>',
  shield: '<path d="M8 2.1 13 4.1v3.7c0 3.1-2.1 5.3-5 6.2-2.9-.9-5-3.1-5-6.2V4.1L8 2.1Z"/>',
  calendar: '<rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.6"/><path d="M2.2 6.8h11.6M5.2 2v2.4M10.8 2v2.4"/>',
  board: '<rect x="2" y="2.5" width="12" height="11" rx="1.6"/><path d="M6 2.5v11M10 2.5v11"/>',
  trendUp: '<path d="m2.5 11 4-4 2.5 2.5 4.5-4.5"/><path d="M10.5 5h3v3"/>',
  trendDown: '<path d="m2.5 5 4 4 2.5-2.5 4.5 4.5"/><path d="M10.5 11h3V8"/>',
  trendFlat: '<path d="M2.5 8h11"/><path d="m10.5 5.5 3 2.5-3 2.5"/>',
  chevronDown: '<path d="m4 6 4 4 4-4"/>',
  chevronRight: '<path d="m6 4 4 4-4 4"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  moreHorizontal: '<circle cx="3.5" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="12.5" cy="8" r="1.2" fill="currentColor" stroke="none"/>',
  grip: '<circle cx="6" cy="4.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="4.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="6" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="6" cy="11.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="11.5" r="1.1" fill="currentColor" stroke="none"/>',
  arrowLeft: '<path d="M12.5 8H3.5"/><path d="M7.5 4 3.5 8l4 4"/>',
  arrowRight: '<path d="M3.5 8h9"/><path d="m8.5 4 4 4-4 4"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M10.5 5.5V3.7A1.2 1.2 0 0 0 9.3 2.5H3.7A1.2 1.2 0 0 0 2.5 3.7v5.6a1.2 1.2 0 0 0 1.2 1.2h1.8"/>',
  upload: '<path d="M8 10.5V2.8"/><path d="m4.8 5.8 3.2-3.2 3.2 3.2"/><path d="M2.5 11.5v1.3A1.2 1.2 0 0 0 3.7 14h8.6a1.2 1.2 0 0 0 1.2-1.2v-1.3"/>',
  menu: '<path d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11"/>',
  panelLeft: '<rect x="2" y="2.5" width="12" height="11" rx="1.6"/><path d="M6.2 2.5v11"/>',
  help: '<circle cx="8" cy="8" r="6"/><path d="M6.3 6.2a1.8 1.8 0 0 1 3.4.6c0 1.2-1.7 1.5-1.7 2.6"/><path d="M8 11.6h.01"/>',
  file: '<path d="M4 2.2h5.2L12.5 5.5v8.3a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1V3.2a1 1 0 0 1 1-1Z"/><path d="M9 2.2v3.5h3.5"/>',
  chevronLeft: '<path d="m10 4-4 4 4 4"/>',
  moreVertical: '<circle cx="8" cy="3.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="12.5" r="1.2" fill="currentColor" stroke="none"/>',
  star: '<path d="m8 2 1.85 3.75L14 6.35l-3 2.92.71 4.13L8 11.45 4.29 13.4 5 9.27 2 6.35l4.15-.6L8 2Z"/>',
  palette: '<path d="M8 2.2a5.8 5.8 0 1 0 0 11.6c1 0 1.5-.6 1.5-1.3 0-.4-.2-.8-.5-1.1-.3-.3-.2-.9.3-.9h1.3A3.4 3.4 0 0 0 14 7.1 5.6 5.6 0 0 0 8 2.2Z"/><circle cx="5.2" cy="6.5" r=".7" fill="currentColor" stroke="none"/><circle cx="8" cy="4.8" r=".7" fill="currentColor" stroke="none"/><circle cx="10.8" cy="6.5" r=".7" fill="currentColor" stroke="none"/>',
  lock: '<rect x="3.2" y="7.2" width="9.6" height="6.6" rx="1.5"/><path d="M5.2 7.2V5.3a2.8 2.8 0 0 1 5.6 0v1.9"/>',
};

/**
 * Renders a small inline accessible SVG icon.
 */
export function renderUiIconSvg(name: UiIconName, size = 16, className = ''): string {
  const safeSize = Number.isFinite(size) && size > 0 ? Math.round(size) : 16;
  const path = ICON_PATHS[name] ?? ICON_PATHS.info;
  const cls = className ? `pui-icon ${className}` : 'pui-icon';
  return (
    `<svg class="${cls}" width="${safeSize}" height="${safeSize}" viewBox="0 0 16 16" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false">${path}</svg>`
  );
}
