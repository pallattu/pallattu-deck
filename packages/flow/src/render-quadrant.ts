import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildQuadrantSvgMarkup,
  layoutQuadrantDiagram,
  type QuadrantDiagramLayout,
} from './quadrant.js';

/** Renders a 2x2 quadrant priority matrix layout onto an interactive canvas SVG layer. */
export function renderQuadrantCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: QuadrantDiagramLayout
): void {
  if (layout.title && layout.titleY !== undefined) {
    const titleEl = svgEl(doc, 'text', {
      class: 'pf-quad-title',
      x: layout.plotRect.x + layout.plotRect.width / 2,
      y: layout.titleY,
      'text-anchor': 'middle',
    });
    titleEl.textContent = layout.title;
    svg.appendChild(titleEl);
  }

  for (const cell of layout.cells) {
    const cg = svgEl(doc, 'g', { 'data-quad-cell': `q${cell.index}` });
    cg.appendChild(
      svgEl(doc, 'rect', {
        class: `pf-quad-cell pf-quad-q${cell.index}`,
        x: cell.rect.x,
        y: cell.rect.y,
        width: cell.rect.width,
        height: cell.rect.height,
      })
    );
    const lbl = svgEl(doc, 'text', {
      class: 'pf-quad-cell-label',
      x: cell.labelX,
      y: cell.labelY,
      'text-anchor': cell.textAnchor,
    });
    lbl.textContent = cell.label;
    cg.appendChild(lbl);
    svg.appendChild(cg);
  }

  svg.appendChild(
    svgEl(doc, 'rect', {
      class: 'pf-quad-frame',
      x: layout.plotRect.x,
      y: layout.plotRect.y,
      width: layout.plotRect.width,
      height: layout.plotRect.height,
    })
  );
  svg.appendChild(
    svgEl(doc, 'line', {
      class: 'pf-quad-crosshair',
      x1: layout.midX,
      y1: layout.plotRect.y,
      x2: layout.midX,
      y2: layout.plotRect.y + layout.plotRect.height,
    })
  );
  svg.appendChild(
    svgEl(doc, 'line', {
      class: 'pf-quad-crosshair',
      x1: layout.plotRect.x,
      y1: layout.midY,
      x2: layout.plotRect.x + layout.plotRect.width,
      y2: layout.midY,
    })
  );

  const axisSpecs: Array<{ text: string; x: number; y: number; anchor?: string }> = [
    { text: layout.xAxis[0], x: layout.plotRect.x + 6, y: layout.plotRect.y + layout.plotRect.height + 22 },
    { text: layout.xAxis[1], x: layout.plotRect.x + layout.plotRect.width - 6, y: layout.plotRect.y + layout.plotRect.height + 22, anchor: 'end' },
    { text: layout.yAxis[0], x: layout.plotRect.x - 10, y: layout.plotRect.y + layout.plotRect.height - 6, anchor: 'end' },
    { text: layout.yAxis[1], x: layout.plotRect.x - 10, y: layout.plotRect.y + 14, anchor: 'end' },
  ];
  for (const ax of axisSpecs) {
    const t = svgEl(doc, 'text', {
      class: 'pf-quad-axis-label',
      x: ax.x,
      y: ax.y,
      ...(ax.anchor ? { 'text-anchor': ax.anchor } : {}),
    });
    t.textContent = ax.text;
    svg.appendChild(t);
  }

  for (const pt of layout.points) {
    const pg = svgEl(doc, 'g', { 'data-quad-point': pt.id });
    const tip = svgEl(doc, 'title');
    tip.textContent = `${pt.label} (${pt.normX.toFixed(2)}, ${pt.normY.toFixed(2)})`;
    pg.appendChild(tip);
    pg.appendChild(
      svgEl(doc, 'circle', {
        class: 'pf-quad-dot',
        cx: pt.x,
        cy: pt.y,
        r: pt.radius,
        fill: pt.color,
      })
    );
    const ptLbl = svgEl(doc, 'text', {
      class: 'pf-quad-point-label',
      x: pt.x,
      y: pt.labelY,
      'text-anchor': 'middle',
    });
    ptLbl.textContent = pt.label;
    pg.appendChild(ptLbl);
    svg.appendChild(pg);
  }
}

/** Quadrant priority matrix renderer entry for @pallattu/flow/core and @pallattu/flow/quadrant. */
export const quadrantFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'quadrant',
  matches: (graph) => Boolean(graph.quadrant),
  computeBounds: (graph) => layoutQuadrantDiagram(graph.quadrant!).bounds,
  renderCanvas: (doc, svg, graph) => {
    renderQuadrantCanvas(doc, svg, layoutQuadrantDiagram(graph.quadrant!));
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const quadLayout = layoutQuadrantDiagram(graph.quadrant!);
    for (const pt of quadLayout.points) {
      minimapSvg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-minimap-node',
          cx: pt.x,
          cy: pt.y,
          r: Math.max(8, pt.radius + 3),
          'data-selected': 'false',
        })
      );
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildQuadrantSvgMarkup(graph.quadrant!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
    }),
};
