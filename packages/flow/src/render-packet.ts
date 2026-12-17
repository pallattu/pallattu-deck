import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildPacketSvgMarkup,
  layoutPacketDiagram,
  type PacketDiagramLayout,
} from './packet.js';

/** Renders a protocol packet bit-field layout onto an interactive canvas SVG layer. */
export function renderPacketCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: PacketDiagramLayout
): void {
  if (layout.title && layout.titleY !== undefined) {
    const titleEl = svgEl(doc, 'text', {
      class: 'pf-pkt-title',
      x: layout.gridLeft + layout.gridWidth / 2,
      y: layout.titleY,
      'text-anchor': 'middle',
    });
    titleEl.textContent = layout.title;
    svg.appendChild(titleEl);
  }

  const rulerG = svgEl(doc, 'g', { 'data-pkt-bit-ruler': 'true' });
  for (const tick of layout.rulerTicks) {
    rulerG.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-pkt-tick',
        x1: tick.x,
        y1: layout.gridTop - 6,
        x2: tick.x,
        y2: layout.gridTop - 1,
      })
    );
    if (tick.showLabel) {
      const lbl = svgEl(doc, 'text', {
        class: 'pf-pkt-ruler-text',
        x: tick.x,
        y: layout.gridTop - 10,
        'text-anchor': 'middle',
      });
      lbl.textContent = String(tick.bit);
      rulerG.appendChild(lbl);
    }
  }
  svg.appendChild(rulerG);

  for (const rowOffset of layout.rowOffsets) {
    const rowText = svgEl(doc, 'text', {
      class: 'pf-pkt-ruler-text',
      'data-pkt-row': rowOffset.row,
      x: layout.gridLeft - 10,
      y: rowOffset.y,
      'text-anchor': 'end',
    });
    rowText.textContent = String(rowOffset.bitOffset);
    svg.appendChild(rowText);
  }

  for (const blk of layout.blocks) {
    const fg = svgEl(doc, 'g', {
      'data-pkt-field': blk.fieldId,
      'data-pkt-bits': `${blk.segStartBit}-${blk.segEndBit}`,
    });
    const titleTooltip = svgEl(doc, 'title');
    titleTooltip.textContent = `${blk.label} (bits ${blk.startBit}-${blk.endBit}, ${blk.bitCount}b)`;
    fg.appendChild(titleTooltip);

    fg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-pkt-box',
        x: blk.rect.x,
        y: blk.rect.y,
        width: blk.rect.width,
        height: blk.rect.height,
        rx: 4,
        stroke: blk.color,
      })
    );
    fg.appendChild(
      svgEl(doc, 'rect', {
        x: blk.rect.x,
        y: blk.rect.y,
        width: blk.rect.width,
        height: 4,
        rx: 2,
        fill: blk.color,
      })
    );
    const cx = blk.rect.x + blk.rect.width / 2;
    const displayLabel =
      blk.rect.width < 42 && blk.label.length > 3 ? `${blk.label.slice(0, 3)}.` : blk.label;
    const lblEl = svgEl(doc, 'text', {
      class: 'pf-pkt-label',
      x: cx,
      y: blk.rect.y + 26,
      'text-anchor': 'middle',
      ...(blk.rect.width < 64 ? { 'font-size': 10 } : {}),
    });
    lblEl.textContent = displayLabel;
    fg.appendChild(lblEl);

    const rangeLabel =
      blk.segStartBit === blk.segEndBit ? `${blk.segStartBit}` : `${blk.segStartBit}-${blk.segEndBit}`;
    const rangeEl = svgEl(doc, 'text', {
      class: 'pf-pkt-range',
      x: cx,
      y: blk.rect.y + 42,
      'text-anchor': 'middle',
    });
    rangeEl.textContent = rangeLabel;
    fg.appendChild(rangeEl);
    svg.appendChild(fg);
  }
}

/** Packet diagram renderer entry for @pallattu/flow/core and @pallattu/flow/packet. */
export const packetFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'packet',
  matches: (graph) => Boolean(graph.packet),
  computeBounds: (graph) => layoutPacketDiagram(graph.packet!).bounds,
  renderCanvas: (doc, svg, graph) => {
    renderPacketCanvas(doc, svg, layoutPacketDiagram(graph.packet!));
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const pktLayout = layoutPacketDiagram(graph.packet!);
    for (const blk of pktLayout.blocks) {
      minimapSvg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-minimap-node',
          x: blk.rect.x,
          y: blk.rect.y,
          width: blk.rect.width,
          height: blk.rect.height,
          rx: 2,
          'data-selected': 'false',
        })
      );
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildPacketSvgMarkup(graph.packet!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
    }),
};
