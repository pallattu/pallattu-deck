import { GridInteractionController, type LayoutItem } from '@pallattu/layout';

let layoutInitialized = false;
export function initStandaloneLayout(): void {
  if (layoutInitialized) return;
  layoutInitialized = true;

  const gridEl = document.getElementById('standalone-layout')!;
  let items: LayoutItem[] = [
    { id: 'panel-a', x: 0, y: 0, w: 6, h: 2 },
    { id: 'panel-b', x: 6, y: 0, w: 6, h: 2 },
    { id: 'panel-c', x: 0, y: 2, w: 4, h: 2 },
    { id: 'panel-d', x: 4, y: 2, w: 8, h: 2 },
  ];

  const cards = new Map<string, HTMLElement>();
  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'demo-layout-card';
    card.dataset.layoutId = item.id;

    const header = document.createElement('div');
    header.className = 'demo-layout-header';
    header.setAttribute('data-pd-drag-handle', '');
    header.innerHTML = `<span>${item.id.toUpperCase()}</span><span class="badge" data-coords></span>`;

    const body = document.createElement('div');
    body.className = 'demo-layout-body';
    body.textContent = 'Drag header or resize bottom-right corner to test collision compaction.';

    const resize = document.createElement('div');
    resize.className = 'demo-layout-resize';
    resize.setAttribute('data-pd-resize-handle', '');

    card.append(header, body, resize);
    gridEl.appendChild(card);
    cards.set(item.id, card);
  }

  const applyPositions = (nextItems: LayoutItem[]) => {
    for (const item of nextItems) {
      const el = cards.get(item.id);
      if (!el) continue;
      el.style.gridColumn = `${item.x + 1} / span ${item.w}`;
      el.style.gridRow = `${item.y + 1} / span ${item.h}`;
      const coords = el.querySelector('[data-coords]');
      if (coords) coords.textContent = `${item.w}×${item.h} @ (${item.x},${item.y})`;
    }
  };
  applyPositions(items);

  new GridInteractionController({
    container: gridEl,
    metrics: { columns: 12, rowHeight: 76, gap: 12 },
    getItems: () => items,
    onPreview: (next) => applyPositions(next),
    onCommit: (next) => {
      items = next;
      applyPositions(next);
    },
  });
}

// Tab switching & sidebar navigation
const tabButtons = document.querySelectorAll<HTMLButtonElement>('[data-tab]');
