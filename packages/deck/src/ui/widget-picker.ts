import type { WidgetDefinition } from '../core/types.js';

export interface WidgetPickerOptions {
  label: string;
  definitions: WidgetDefinition[];
  onSelect: (type: string) => void;
}

const BUILTIN_DESCRIPTIONS: Record<string, string> = {
  kpi: 'Single metric headline and delta',
  chart: 'Bar, line, pie, and 30+ SVG charts',
  table: 'Virtualized, filterable data grid',
  text: 'Notes, summaries, and headings',
};

function createWidgetThumbnailSvg(type: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 36 26');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '26');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('pd-widget-picker-icon');

  const addEl = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  };

  if (type === 'kpi') {
    addEl('rect', { x: '2', y: '3', width: '32', height: '20', rx: '3', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.45' });
    addEl('rect', { x: '6', y: '8', width: '16', height: '4', rx: '1.5', fill: 'currentColor' });
    addEl('rect', { x: '6', y: '15', width: '10', height: '2.5', rx: '1', fill: 'currentColor', opacity: '0.55' });
    addEl('path', { d: 'M24 16l3-3 3 2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  } else if (type === 'chart') {
    addEl('line', { x1: '4', y1: '21', x2: '32', y2: '21', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.55' });
    addEl('rect', { x: '6', y: '12', width: '5', height: '9', rx: '1', fill: 'currentColor', opacity: '0.55' });
    addEl('rect', { x: '15', y: '6', width: '5', height: '15', rx: '1', fill: 'currentColor' });
    addEl('rect', { x: '24', y: '9', width: '5', height: '12', rx: '1', fill: 'currentColor', opacity: '0.75' });
  } else if (type === 'table') {
    addEl('rect', { x: '2', y: '3', width: '32', height: '20', rx: '3', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.55' });
    addEl('rect', { x: '2', y: '3', width: '32', height: '5.5', rx: '2', fill: 'currentColor', opacity: '0.25' });
    addEl('line', { x1: '2', y1: '13.5', x2: '34', y2: '13.5', stroke: 'currentColor', 'stroke-width': '1', opacity: '0.45' });
    addEl('line', { x1: '2', y1: '18.5', x2: '34', y2: '18.5', stroke: 'currentColor', 'stroke-width': '1', opacity: '0.45' });
    addEl('line', { x1: '14', y1: '8.5', x2: '14', y2: '23', stroke: 'currentColor', 'stroke-width': '1', opacity: '0.45' });
    addEl('line', { x1: '24', y1: '8.5', x2: '24', y2: '23', stroke: 'currentColor', 'stroke-width': '1', opacity: '0.45' });
  } else if (type === 'text') {
    addEl('rect', { x: '2', y: '3', width: '32', height: '20', rx: '3', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.45' });
    addEl('rect', { x: '6', y: '7.5', width: '14', height: '2.5', rx: '1', fill: 'currentColor' });
    addEl('rect', { x: '6', y: '12.5', width: '24', height: '2', rx: '1', fill: 'currentColor', opacity: '0.55' });
    addEl('rect', { x: '6', y: '16.5', width: '19', height: '2', rx: '1', fill: 'currentColor', opacity: '0.55' });
  } else {
    addEl('rect', { x: '3', y: '4', width: '14', height: '8', rx: '2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5' });
    addEl('rect', { x: '19', y: '4', width: '14', height: '8', rx: '2', fill: 'currentColor', opacity: '0.25', stroke: 'currentColor', 'stroke-width': '1.2' });
    addEl('rect', { x: '3', y: '14', width: '30', height: '8', rx: '2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.55' });
  }

  return svg;
}

/** Creates a keyboard-accessible visual widget picker popover with search and SVG thumbnails. */
export function createWidgetPicker(options: WidgetPickerOptions): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'pd-widget-picker';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'pd-btn pd-widget-picker-trigger';
  trigger.dataset.pdWidgetPickerTrigger = 'true';
  trigger.dataset.pdFocusKey = 'add-widget';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.textContent = options.label;

  const popover = document.createElement('div');
  popover.className = 'pd-widget-picker-popover';
  popover.dataset.pdWidgetPickerPopover = 'true';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Add widget');
  popover.hidden = true;

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'pd-input pd-widget-picker-search';
  searchInput.dataset.pdWidgetPickerSearch = 'true';
  searchInput.setAttribute('aria-label', 'Filter widgets');
  searchInput.placeholder = 'Filter widgets...';

  const grid = document.createElement('div');
  grid.className = 'pd-widget-picker-grid';

  const emptyEl = document.createElement('div');
  emptyEl.className = 'pd-widget-picker-empty';
  emptyEl.textContent = 'No matching widgets.';
  emptyEl.hidden = true;

  const cards: Array<{ btn: HTMLButtonElement; searchText: string }> = [];
  for (const def of options.definitions) {
    const desc = BUILTIN_DESCRIPTIONS[def.type] ?? 'Custom widget';
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'pd-widget-picker-card';
    card.dataset.pdWidgetPickerItem = def.type;

    const textWrap = document.createElement('span');
    textWrap.className = 'pd-widget-picker-text';

    const title = document.createElement('span');
    title.className = 'pd-widget-picker-title';
    title.textContent = def.label;

    const subtitle = document.createElement('span');
    subtitle.className = 'pd-widget-picker-desc';
    subtitle.textContent = desc;

    textWrap.append(title, subtitle);
    card.append(createWidgetThumbnailSvg(def.type), textWrap);
    card.addEventListener('click', () => {
      close(false);
      options.onSelect(def.type);
    });
    grid.appendChild(card);
    cards.push({
      btn: card,
      searchText: `${def.label} ${def.type} ${desc}`.toLowerCase(),
    });
  }

  popover.append(searchInput, grid, emptyEl);
  wrap.append(trigger, popover);

  let isOpen = false;

  const visibleCards = (): HTMLButtonElement[] =>
    cards.filter((c) => !c.btn.hidden).map((c) => c.btn);

  const applyFilter = (): void => {
    const q = searchInput.value.trim().toLowerCase();
    let count = 0;
    for (const item of cards) {
      const match = !q || item.searchText.includes(q);
      item.btn.hidden = !match;
      if (match) count += 1;
    }
    emptyEl.hidden = count > 0;
  };

  const handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!wrap.isConnected) {
      close(false);
      return;
    }
    const target = event.target as Node | null;
    if (target && wrap.contains(target)) return;
    close(false);
  };

  const open = (): void => {
    if (isOpen) return;
    isOpen = true;
    popover.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    searchInput.value = '';
    applyFilter();
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    }
    searchInput.focus();
  };

  const close = (restoreFocus: boolean): void => {
    if (!isOpen) return;
    isOpen = false;
    popover.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    }
    if (restoreFocus && trigger.isConnected) {
      trigger.focus();
    }
  };

  trigger.addEventListener('click', () => {
    if (isOpen) close(true);
    else open();
  });

  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      open();
    }
  });

  searchInput.addEventListener('input', applyFilter);

  popover.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const items = visibleCards();
    if (items.length === 0) return;

    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const idx = items.indexOf(active as HTMLButtonElement);

    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      const nextIdx = active === searchInput ? 0 : (idx + 1) % items.length;
      items[nextIdx]?.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      if (idx <= 0 && active !== searchInput) {
        searchInput.focus();
      } else {
        const prevIdx = idx > 0 ? idx - 1 : items.length - 1;
        items[prevIdx]?.focus();
      }
    }
  });

  return wrap;
}
