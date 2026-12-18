import type { FlowEditorMessages, FlowPaletteCategory, FlowPaletteItem } from './editor-model.js';
import { getFlowNodeIconPaths } from './icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function resolveCategoryTitle(category: FlowPaletteCategory, msgs: FlowEditorMessages): string {
  if (category === 'modeling') return msgs.paletteCategoryModeling;
  if (category === 'icons') return msgs.paletteCategoryIcons;
  return msgs.paletteCategoryShapes;
}

const CATEGORY_ORDER: readonly FlowPaletteCategory[] = ['shapes', 'modeling', 'icons'];

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string>
): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

function buildPalettePreviewSvg(doc: Document, item: FlowPaletteItem): SVGSVGElement {
  const svg = createSvgElement(doc, 'svg', {
    width: '20',
    height: '20',
    viewBox: '0 0 16 16',
    'aria-hidden': 'true',
  });

  if (item.icon) {
    for (const d of getFlowNodeIconPaths(item.icon)) {
      svg.appendChild(
        createSvgElement(doc, 'path', {
          d,
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        })
      );
    }
    return svg;
  }

  switch (item.shape) {
    case 'diamond':
      svg.appendChild(
        createSvgElement(doc, 'polygon', {
          points: '8,2 14,8 8,14 2,8',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'cylinder':
      svg.appendChild(
        createSvgElement(doc, 'ellipse', {
          cx: '8',
          cy: '4',
          rx: '5',
          ry: '2',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      svg.appendChild(
        createSvgElement(doc, 'path', {
          d: 'M 3 4 v 8 c 0 1.1 2.2 2 5 2 s 5 -0.9 5 -2 V 4',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'hexagon':
      svg.appendChild(
        createSvgElement(doc, 'polygon', {
          points: '4.5,2.5 11.5,2.5 14.5,8 11.5,13.5 4.5,13.5 1.5,8',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'circle':
      svg.appendChild(
        createSvgElement(doc, 'circle', {
          cx: '8',
          cy: '8',
          r: '5.2',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'stadium':
      svg.appendChild(
        createSvgElement(doc, 'rect', {
          x: '2',
          y: '4',
          width: '12',
          height: '8',
          rx: '4',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'entity':
    case 'class':
    case 'object':
      svg.appendChild(
        createSvgElement(doc, 'rect', {
          x: '2.5',
          y: '2.5',
          width: '11',
          height: '11',
          rx: '1.5',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      svg.appendChild(
        createSvgElement(doc, 'line', {
          x1: '2.5',
          y1: '6',
          x2: '13.5',
          y2: '6',
          stroke: 'currentColor',
          'stroke-width': '1.2',
        })
      );
      break;
    case 'package':
      svg.appendChild(
        createSvgElement(doc, 'path', {
          d: 'M 2.5 3.5 h 4.5 l 1 1.5 h 5.5 v 7.5 h -11 Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'rounded':
      svg.appendChild(
        createSvgElement(doc, 'rect', {
          x: '2',
          y: '3.5',
          width: '12',
          height: '9',
          rx: '2.5',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
    case 'rect':
    default:
      svg.appendChild(
        createSvgElement(doc, 'rect', {
          x: '2',
          y: '3.5',
          width: '12',
          height: '9',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.4',
        })
      );
      break;
  }
  return svg;
}

export interface FlowEditorPaletteOptions {
  getItems: () => readonly FlowPaletteItem[];
  getMessages: () => FlowEditorMessages;
  getDisabled?: () => boolean;
  getDisabledReason?: () => string | null;
  onInsertItem: (item: FlowPaletteItem) => void;
}

export interface FlowEditorPaletteHandle {
  element: HTMLElement;
  refresh: () => void;
  destroy: () => void;
}

export function createFlowEditorPalette(
  doc: Document,
  opts: FlowEditorPaletteOptions
): FlowEditorPaletteHandle {
  const aside = doc.createElement('aside');
  aside.className = 'pfe-palette';
  aside.setAttribute('role', 'region');
  aside.setAttribute('data-pfe-palette', 'true');

  const itemButtons: HTMLButtonElement[] = [];

  const getActiveElement = (): Element | null => {
    const rootNode = aside.getRootNode();
    if (rootNode && 'activeElement' in rootNode) {
      return (rootNode as Document | ShadowRoot).activeElement;
    }
    return doc.activeElement;
  };

  const render = (): void => {
    const active = getActiveElement();
    const focusedBtn = active && aside.contains(active) ? active.closest<HTMLElement>('[data-pfe-palette-id]') : null;
    const focusedPaletteId = focusedBtn?.getAttribute('data-pfe-palette-id') ?? null;

    const msgs = opts.getMessages();
    aside.setAttribute('aria-label', msgs.paletteLabel);
    aside.replaceChildren();
    itemButtons.length = 0;

    const heading = doc.createElement('h2');
    heading.className = 'pfe-panel-title';
    heading.textContent = msgs.paletteLabel;
    aside.appendChild(heading);

    const disabled = Boolean(opts.getDisabled?.());
    const disabledReason = disabled ? opts.getDisabledReason?.() : null;
    if (disabled && disabledReason) {
      const note = doc.createElement('p');
      note.className = 'pfe-hint';
      note.setAttribute('data-pfe-palette-disabled-reason', 'true');
      note.textContent = disabledReason;
      aside.appendChild(note);
    }

    const items = opts.getItems();
    for (const category of CATEGORY_ORDER) {
      const catItems = items.filter((it) => it.category === category);
      if (catItems.length === 0) continue;

      const section = doc.createElement('div');
      const catHeading = doc.createElement('h3');
      catHeading.className = 'pfe-palette-group-title';
      catHeading.textContent = resolveCategoryTitle(category, msgs);
      section.appendChild(catHeading);

      const grid = doc.createElement('div');
      grid.className = 'pfe-palette-grid';

      for (const item of catItems) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'pfe-palette-item';
        btn.draggable = !disabled;
        btn.disabled = disabled;
        if (disabled) {
          btn.setAttribute('aria-disabled', 'true');
        }
        btn.setAttribute('data-pfe-palette-id', item.id);
        btn.setAttribute('aria-label', msgs.paletteInsertItem.replace('{label}', item.label));
        btn.appendChild(buildPalettePreviewSvg(doc, item));

        const labelSpan = doc.createElement('span');
        labelSpan.textContent = item.label;
        btn.appendChild(labelSpan);

        btn.addEventListener('click', () => {
          if (opts.getDisabled?.()) return;
          opts.onInsertItem(item);
        });
        btn.addEventListener('dragstart', (e) => {
          if (opts.getDisabled?.()) {
            e.preventDefault();
            return;
          }
          if (e.dataTransfer) {
            e.dataTransfer.setData('application/x-pallattu-flow-palette', item.id);
            e.dataTransfer.setData('text/plain', item.id);
            e.dataTransfer.effectAllowed = 'copy';
          }
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
            e.preventDefault();
            const idx = itemButtons.indexOf(btn);
            const next = itemButtons[(idx + 1) % itemButtons.length];
            next?.focus();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const idx = itemButtons.indexOf(btn);
            const prev = itemButtons[(idx - 1 + itemButtons.length) % itemButtons.length];
            prev?.focus();
          }
        });

        itemButtons.push(btn);
        grid.appendChild(btn);
      }

      section.appendChild(grid);
      aside.appendChild(section);
    }

    if (focusedPaletteId) {
      const nextFocus = itemButtons.find(
        (btn) => btn.getAttribute('data-pfe-palette-id') === focusedPaletteId
      );
      nextFocus?.focus({ preventScroll: true });
    }
  };

  render();

  return {
    element: aside,
    refresh: render,
    destroy: () => {
      aside.replaceChildren();
    },
  };
}
