import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildTimingSvgMarkup,
  layoutTimingDiagram,
  type TimingDiagramLayout,
} from './timing.js';

/** Renders a UML timing state-waveform layout onto an interactive canvas SVG layer. */
export function renderTimingCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: TimingDiagramLayout,
  svgIdPrefix = ''
): void {
  if (layout.title && layout.titleY !== undefined) {
    const titleEl = svgEl(doc, 'text', {
      class: 'pf-timing-title',
      x: layout.plotRect.x + layout.plotRect.width / 2 - 40,
      y: layout.titleY,
      'text-anchor': 'middle',
    });
    titleEl.textContent = layout.title;
    svg.appendChild(titleEl);
  }

  for (const lf of layout.lifelines) {
    const lg = svgEl(doc, 'g', { 'data-timing-lifeline': lf.id });
    lg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-timing-band',
        x: lf.bandRect.x,
        y: lf.bandRect.y,
        width: lf.bandRect.width,
        height: lf.bandRect.height,
        rx: 8,
      })
    );
    lg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-timing-header',
        x: lf.bandRect.x,
        y: lf.bandRect.y,
        width: layout.plotRect.x - lf.bandRect.x,
        height: lf.bandRect.height,
        rx: 8,
      })
    );
    const lblEl = svgEl(doc, 'text', {
      class: 'pf-timing-lifeline-label',
      x: lf.labelX,
      y: lf.labelY,
    });
    lblEl.textContent = lf.label;
    lg.appendChild(lblEl);

    for (const row of lf.stateRows) {
      lg.appendChild(
        svgEl(doc, 'line', {
          class: 'pf-timing-grid',
          x1: layout.plotRect.x,
          y1: row.y,
          x2: layout.plotRect.x + layout.plotRect.width,
          y2: row.y,
        })
      );
      const stateEl = svgEl(doc, 'text', {
        class: 'pf-timing-state-label',
        x: layout.plotRect.x - 10,
        y: row.y + 4,
        'text-anchor': 'end',
      });
      stateEl.textContent = row.state;
      lg.appendChild(stateEl);
    }
    svg.appendChild(lg);
  }

  for (const tk of layout.ticks) {
    svg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-timing-tick-line',
        x1: tk.x,
        y1: layout.plotRect.y,
        x2: tk.x,
        y2: layout.axisY,
      })
    );
    const tickEl = svgEl(doc, 'text', {
      class: 'pf-timing-tick-label',
      x: tk.x,
      y: layout.axisY + 18,
      'text-anchor': 'middle',
    });
    tickEl.textContent = tk.label;
    svg.appendChild(tickEl);
  }

  svg.appendChild(
    svgEl(doc, 'line', {
      class: 'pf-timing-axis',
      x1: layout.plotRect.x,
      y1: layout.axisY,
      x2: layout.plotRect.x + layout.plotRect.width,
      y2: layout.axisY,
    })
  );

  for (const lf of layout.lifelines) {
    if (!lf.waveformPath) continue;
    const wg = svgEl(doc, 'g', { 'data-timing-waveform': lf.id });
    wg.appendChild(
      svgEl(doc, 'path', {
        class: 'pf-timing-waveform',
        d: lf.waveformPath,
        stroke: lf.color,
      })
    );
    for (const mk of lf.markers) {
      wg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-timing-marker',
          cx: mk.x,
          cy: mk.y,
          r: 3.5,
          stroke: lf.color,
        })
      );
      if (mk.note) {
        const noteEl = svgEl(doc, 'text', {
          class: 'pf-timing-note',
          x: mk.x + 6,
          y: mk.y - 6,
        });
        noteEl.textContent = mk.note;
        wg.appendChild(noteEl);
      }
    }
    svg.appendChild(wg);
  }

  for (const c of layout.constraints) {
    const cg = svgEl(doc, 'g', { 'data-timing-constraint': c.id });
    cg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-timing-constraint-line',
        x1: c.x1,
        y1: c.y,
        x2: c.x2,
        y2: c.y,
      })
    );
    cg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-timing-constraint-line',
        x1: c.x1,
        y1: c.y - 5,
        x2: c.x1,
        y2: c.y + 5,
      })
    );
    cg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-timing-constraint-line',
        x1: c.x2,
        y1: c.y - 5,
        x2: c.x2,
        y2: c.y + 5,
      })
    );
    const lblEl = svgEl(doc, 'text', {
      class: 'pf-timing-constraint-label',
      x: c.labelX,
      y: c.labelY,
      'text-anchor': 'middle',
    });
    lblEl.textContent = c.label;
    cg.appendChild(lblEl);
    svg.appendChild(cg);
  }

  for (const m of layout.messages) {
    const mg = svgEl(doc, 'g', { 'data-timing-message': m.id });
    mg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-timing-msg-line',
        x1: m.x1,
        y1: m.y1,
        x2: m.x2,
        y2: m.y2,
        'marker-end': `url(#${svgIdPrefix}arrow)`,
      })
    );
    if (m.label) {
      const pillW = Math.max(28, m.label.length * 6.5 + 12);
      mg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-timing-msg-bg',
          x: m.labelX - pillW / 2,
          y: m.labelY - 12,
          width: pillW,
          height: 16,
          rx: 4,
        })
      );
      const lblEl = svgEl(doc, 'text', {
        class: 'pf-timing-msg-label',
        x: m.labelX,
        y: m.labelY,
        'text-anchor': 'middle',
      });
      lblEl.textContent = m.label;
      mg.appendChild(lblEl);
    }
    svg.appendChild(mg);
  }
}

/** UML timing diagram renderer entry for @pallattu/flow/core and @pallattu/flow/timing. */
export const timingFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'timing',
  matches: (graph) => Boolean(graph.timing),
  computeBounds: (graph) => layoutTimingDiagram(graph.timing!).bounds,
  renderCanvas: (doc, svg, graph, svgIdPrefix) => {
    renderTimingCanvas(doc, svg, layoutTimingDiagram(graph.timing!), svgIdPrefix);
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const timingLayout = layoutTimingDiagram(graph.timing!);
    for (const lf of timingLayout.lifelines) {
      minimapSvg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-minimap-node',
          x: lf.bandRect.x,
          y: lf.bandRect.y,
          width: lf.bandRect.width,
          height: lf.bandRect.height,
          rx: 4,
          'data-selected': 'false',
        })
      );
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildTimingSvgMarkup(graph.timing!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
      idPrefix: options.idPrefix,
    }),
};
