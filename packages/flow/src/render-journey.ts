import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildJourneySvgMarkup,
  layoutJourneyDiagram,
  type JourneyDiagramLayout,
} from './journey.js';

/** Renders a user journey map layout onto an interactive canvas SVG layer. */
export function renderJourneyCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: JourneyDiagramLayout
): void {
  if (layout.title && layout.titleY !== undefined) {
    const titleEl = svgEl(doc, 'text', {
      class: 'pf-jr-title',
      x: layout.trackRect.x,
      y: layout.titleY,
    });
    titleEl.textContent = layout.title;
    svg.appendChild(titleEl);
  }

  for (const item of layout.actorLegend) {
    const ag = svgEl(doc, 'g', { 'data-jr-actor': item.name });
    ag.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-jr-pill',
        x: item.pillRect.x,
        y: item.pillRect.y,
        width: item.pillRect.width,
        height: item.pillRect.height,
        rx: 12,
        stroke: item.color,
      })
    );
    ag.appendChild(
      svgEl(doc, 'circle', {
        cx: item.pillRect.x + 12,
        cy: item.pillRect.y + 12,
        r: 5,
        fill: item.color,
      })
    );
    const at = svgEl(doc, 'text', {
      class: 'pf-jr-pill-text',
      x: item.pillRect.x + 22,
      y: item.pillRect.y + 16,
    });
    at.textContent = item.name;
    ag.appendChild(at);
    svg.appendChild(ag);
  }

  svg.appendChild(
    svgEl(doc, 'rect', {
      class: 'pf-jr-track',
      x: layout.trackRect.x,
      y: layout.trackRect.y,
      width: layout.trackRect.width,
      height: layout.trackRect.height,
      rx: 8,
    })
  );
  svg.appendChild(
    svgEl(doc, 'line', {
      class: 'pf-jr-midline',
      x1: layout.trackRect.x + 8,
      y1: layout.midlineY,
      x2: layout.trackRect.x + layout.trackRect.width - 8,
      y2: layout.midlineY,
    })
  );
  if (layout.curvePath) {
    svg.appendChild(
      svgEl(doc, 'path', {
        class: 'pf-jr-curve',
        d: layout.curvePath,
      })
    );
  }

  for (const sec of layout.sections) {
    const sg = svgEl(doc, 'g', { 'data-jr-section': sec.id });
    sg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-jr-header',
        x: sec.headerRect.x,
        y: sec.headerRect.y,
        width: sec.headerRect.width,
        height: sec.headerRect.height,
        rx: 6,
        stroke: sec.color,
      })
    );
    const st = svgEl(doc, 'text', {
      class: 'pf-jr-header-text',
      x: sec.headerRect.x + sec.headerRect.width / 2,
      y: sec.headerRect.y + 19.5,
      'text-anchor': 'middle',
    });
    st.textContent = sec.title;
    sg.appendChild(st);

    for (const task of sec.tasks) {
      const tg = svgEl(doc, 'g', {
        'data-jr-task': task.id,
        'data-jr-score': task.score,
      });
      tg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-jr-card',
          x: task.cardRect.x,
          y: task.cardRect.y,
          width: task.cardRect.width,
          height: task.cardRect.height,
          rx: 8,
        })
      );
      tg.appendChild(
        svgEl(doc, 'rect', {
          x: task.cardRect.x,
          y: task.cardRect.y,
          width: task.cardRect.width,
          height: 4,
          rx: 2,
          fill: task.color,
        })
      );
      const tt = svgEl(doc, 'text', {
        class: 'pf-jr-task-text',
        x: task.cardRect.x + 12,
        y: task.cardRect.y + 26,
      });
      tt.textContent = task.label;
      tg.appendChild(tt);

      task.actors.slice(0, 4).forEach((actorName, idx) => {
        const ac = layout.actorColorByName[actorName] ?? '#0284c7';
        tg.appendChild(
          svgEl(doc, 'circle', {
            cx: task.cardRect.x + 14 + idx * 14,
            cy: task.cardRect.y + 56,
            r: 4.5,
            fill: ac,
          })
        );
      });

      const sc = svgEl(doc, 'text', {
        class: 'pf-jr-score-text',
        x: task.cardRect.x + task.cardRect.width - 12,
        y: task.cardRect.y + 60,
        'text-anchor': 'end',
      });
      sc.textContent = `${task.score}/5`;
      tg.appendChild(sc);

      tg.appendChild(
        svgEl(doc, 'line', {
          class: 'pf-jr-stem',
          x1: task.markerX,
          y1: task.cardRect.y + task.cardRect.height,
          x2: task.markerX,
          y2: task.markerY - 12,
        })
      );
      tg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-jr-mood',
          'data-sentiment': task.sentiment,
          cx: task.markerX,
          cy: task.markerY,
          r: 12,
        })
      );
      tg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-jr-face-feature',
          cx: task.markerX - 4,
          cy: task.markerY - 3,
          r: 1.4,
        })
      );
      tg.appendChild(
        svgEl(doc, 'circle', {
          class: 'pf-jr-face-feature',
          cx: task.markerX + 4,
          cy: task.markerY - 3,
          r: 1.4,
        })
      );
      const mouthPath =
        task.sentiment === 'positive'
          ? `M ${task.markerX - 5} ${task.markerY + 2} Q ${task.markerX} ${task.markerY + 7} ${task.markerX + 5} ${task.markerY + 2}`
          : task.sentiment === 'negative'
            ? `M ${task.markerX - 5} ${task.markerY + 6} Q ${task.markerX} ${task.markerY + 1} ${task.markerX + 5} ${task.markerY + 6}`
            : `M ${task.markerX - 5} ${task.markerY + 4} L ${task.markerX + 5} ${task.markerY + 4}`;
      tg.appendChild(
        svgEl(doc, 'path', {
          class: 'pf-jr-mouth',
          d: mouthPath,
        })
      );

      sg.appendChild(tg);
    }

    svg.appendChild(sg);
  }
}

/** User journey diagram renderer entry for @pallattu/flow/core and @pallattu/flow/journey. */
export const journeyFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'journey',
  matches: (graph) => Boolean(graph.journey),
  computeBounds: (graph) => layoutJourneyDiagram(graph.journey!).bounds,
  renderCanvas: (doc, svg, graph) => {
    renderJourneyCanvas(doc, svg, layoutJourneyDiagram(graph.journey!));
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const jrLayout = layoutJourneyDiagram(graph.journey!);
    for (const sec of jrLayout.sections) {
      for (const task of sec.tasks) {
        minimapSvg.appendChild(
          svgEl(doc, 'rect', {
            class: 'pf-minimap-node',
            x: task.cardRect.x,
            y: task.cardRect.y,
            width: task.cardRect.width,
            height: task.cardRect.height,
            rx: 4,
            'data-selected': 'false',
          })
        );
      }
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildJourneySvgMarkup(graph.journey!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
    }),
};
