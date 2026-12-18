import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildTimelineSvgMarkup,
  layoutTimelineDiagram,
  type TimelineDiagramLayout,
} from './timeline.js';

/** Renders a timeline roadmap layout onto an interactive canvas SVG layer. */
export function renderTimelineCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: TimelineDiagramLayout
): void {
  if (layout.title && layout.titleY !== undefined) {
    const titleEl = svgEl(doc, 'text', {
      class: 'pf-tl-title',
      x: layout.axisX1 + 8,
      y: layout.titleY,
    });
    titleEl.textContent = layout.title;
    svg.appendChild(titleEl);
  }

  svg.appendChild(
    svgEl(doc, 'line', {
      class: 'pf-tl-axis',
      x1: layout.axisX1,
      y1: layout.axisY,
      x2: layout.axisX2,
      y2: layout.axisY,
    })
  );
  svg.appendChild(
    svgEl(doc, 'path', {
      class: 'pf-tl-arrow',
      d: `M ${layout.axisX2 - 8} ${layout.axisY - 4} L ${layout.axisX2 + 2} ${layout.axisY} L ${layout.axisX2 - 8} ${layout.axisY + 4} z`,
    })
  );

  for (const sec of layout.sections) {
    const sg = svgEl(doc, 'g', { 'data-tl-section': sec.id });
    sg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-tl-header',
        x: sec.headerRect.x,
        y: sec.headerRect.y,
        width: sec.headerRect.width,
        height: sec.headerRect.height,
        rx: 6,
        stroke: sec.color,
      })
    );
    const st = svgEl(doc, 'text', {
      class: 'pf-tl-header-text',
      x: sec.headerRect.x + sec.headerRect.width / 2,
      y: sec.headerRect.y + 19.5,
      'text-anchor': 'middle',
    });
    st.textContent = sec.title;
    sg.appendChild(st);

    for (const p of sec.periods) {
      const pg = svgEl(doc, 'g', { 'data-tl-period': p.id });
      pg.appendChild(
        svgEl(doc, 'line', {
          class: 'pf-tl-stem',
          x1: p.centerX,
          y1: p.stemTopY,
          x2: p.centerX,
          y2: p.stemBottomY,
          stroke: p.color,
        })
      );
      pg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-tl-dot',
          cx: p.centerX,
          cy: layout.axisY,
          r: 5.5,
          fill: p.color,
        })
      );
      pg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-tl-badge',
          x: p.badgeRect.x,
          y: p.badgeRect.y,
          width: p.badgeRect.width,
          height: p.badgeRect.height,
          rx: 15,
          stroke: p.color,
        })
      );
      const pt = svgEl(doc, 'text', {
        class: 'pf-tl-period-text',
        x: p.centerX,
        y: p.badgeRect.y + 19,
        'text-anchor': 'middle',
      });
      pt.textContent = p.label;
      pg.appendChild(pt);

      for (const ev of p.events) {
        const eg = svgEl(doc, 'g', { 'data-tl-event': ev.id });
        eg.appendChild(
          svgEl(doc, 'rect', {
            class: 'pf-tl-event-card',
            x: ev.rect.x,
            y: ev.rect.y,
            width: ev.rect.width,
            height: ev.rect.height,
            rx: 8,
          })
        );
        eg.appendChild(
          svgEl(doc, 'rect', {
            x: ev.rect.x,
            y: ev.rect.y,
            width: 4,
            height: ev.rect.height,
            rx: 2,
            fill: ev.color,
          })
        );
        const et = svgEl(doc, 'text', {
          class: 'pf-tl-event-text',
          x: ev.rect.x + 12,
          y: ev.rect.y + 26,
        });
        et.textContent = ev.text;
        eg.appendChild(et);
        pg.appendChild(eg);
      }

      sg.appendChild(pg);
    }

    svg.appendChild(sg);
  }
}

/** Timeline diagram renderer entry for @pallattu/flow/core and @pallattu/flow/timeline. */
export const timelineFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'timeline',
  matches: (graph) => Boolean(graph.timeline),
  computeBounds: (graph) => layoutTimelineDiagram(graph.timeline!).bounds,
  renderCanvas: (doc, svg, graph) => {
    renderTimelineCanvas(doc, svg, layoutTimelineDiagram(graph.timeline!));
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const tlLayout = layoutTimelineDiagram(graph.timeline!);
    for (const sec of tlLayout.sections) {
      for (const p of sec.periods) {
        minimapSvg.appendChild(
          svgEl(doc, 'rect', {
            class: 'pf-minimap-node',
            x: p.badgeRect.x,
            y: p.badgeRect.y,
            width: p.badgeRect.width,
            height: p.badgeRect.height,
            rx: 4,
            'data-selected': 'false',
          })
        );
      }
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildTimelineSvgMarkup(graph.timeline!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
      idPrefix: options.idPrefix,
    }),
};
