import {
  createFlowSvgElement as svgEl,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import {
  buildSequenceSvgMarkup,
  layoutSequenceDiagram,
  type SequenceDiagramLayout,
} from './sequence.js';
import { sanitizeFlowColor } from './shapes.js';
import type { FlowRect } from './types.js';

/** Renders a sequence diagram layout onto an interactive canvas SVG layer. */
export function renderSequenceCanvas(
  doc: Document,
  svg: SVGSVGElement,
  layout: SequenceDiagramLayout,
  svgIdPrefix = ''
): void {
  for (const fr of layout.frames) {
    const tagW = Math.max(46, fr.kind.length * 8 + 16);
    const fg = svgEl(doc, 'g', { 'data-seq-frame': fr.id });
    fg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-seq-frame',
        x: fr.rect.x,
        y: fr.rect.y,
        width: fr.rect.width,
        height: fr.rect.height,
        rx: 6,
      })
    );
    fg.appendChild(
      svgEl(doc, 'polygon', {
        class: 'pf-seq-frame-tag',
        points: `${fr.rect.x},${fr.rect.y} ${fr.rect.x + tagW},${fr.rect.y} ${fr.rect.x + tagW},${fr.rect.y + 15} ${fr.rect.x + tagW - 7},${fr.rect.y + 21} ${fr.rect.x},${fr.rect.y + 21}`,
      })
    );
    const kindEl = svgEl(doc, 'text', {
      class: 'pf-seq-text',
      x: fr.rect.x + 8,
      y: fr.rect.y + 14,
    });
    kindEl.textContent = fr.kind;
    fg.appendChild(kindEl);
    if (fr.label) {
      const lbl = svgEl(doc, 'text', {
        class: 'pf-seq-muted',
        x: fr.rect.x + tagW + 10,
        y: fr.rect.y + 14,
      });
      lbl.textContent = `[${fr.label}]`;
      fg.appendChild(lbl);
    }
    for (const div of fr.dividers) {
      fg.appendChild(
        svgEl(doc, 'line', {
          class: 'pf-seq-frame-divider',
          x1: fr.rect.x,
          y1: div.y,
          x2: fr.rect.x + fr.rect.width,
          y2: div.y,
        })
      );
      if (div.label) {
        const dl = svgEl(doc, 'text', {
          class: 'pf-seq-muted',
          x: fr.rect.x + 12,
          y: div.y + 14,
        });
        dl.textContent = `[${div.label}]`;
        fg.appendChild(dl);
      }
    }
    svg.appendChild(fg);
  }

  for (const pl of layout.participants) {
    svg.appendChild(
      svgEl(doc, 'line', {
        class: 'pf-seq-lifeline',
        x1: pl.lifelineX,
        y1: pl.lifelineTopY,
        x2: pl.lifelineX,
        y2: pl.lifelineBottomY,
      })
    );
  }

  for (const act of layout.activations) {
    svg.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-seq-activation',
        'data-seq-activation': act.participantId,
        x: act.x,
        y: act.y,
        width: act.width,
        height: act.height,
        rx: 2,
      })
    );
  }

  for (const pl of layout.participants) {
    const pg = svgEl(doc, 'g', { 'data-seq-participant': pl.participant.id });
    const customStroke = sanitizeFlowColor(pl.participant.color);
    const badge =
      pl.participant.kind && pl.participant.kind !== 'participant'
        ? `<<${pl.participant.kind}>>`
        : null;
    const drawBox = (box: FlowRect): void => {
      const rectAttrs: Record<string, string | number> = {
        class: 'pf-seq-box',
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        rx: 8,
      };
      if (customStroke) rectAttrs.stroke = customStroke;
      pg.appendChild(svgEl(doc, 'rect', rectAttrs));
      if (badge) {
        const bEl = svgEl(doc, 'text', {
          class: 'pf-seq-muted',
          x: box.x + box.width / 2,
          y: box.y + 16,
          'text-anchor': 'middle',
        });
        bEl.textContent = badge;
        pg.appendChild(bEl);
        const tEl = svgEl(doc, 'text', {
          class: 'pf-seq-text',
          x: box.x + box.width / 2,
          y: box.y + 33,
          'text-anchor': 'middle',
        });
        tEl.textContent = pl.participant.label;
        pg.appendChild(tEl);
      } else {
        const tEl = svgEl(doc, 'text', {
          class: 'pf-seq-text',
          x: box.x + box.width / 2,
          y: box.y + 27,
          'text-anchor': 'middle',
        });
        tEl.textContent = pl.participant.label;
        pg.appendChild(tEl);
      }
    };
    drawBox(pl.topBox);
    drawBox(pl.bottomBox);
    svg.appendChild(pg);
  }

  for (const note of layout.notes) {
    const ng = svgEl(doc, 'g', { 'data-seq-note': note.id });
    ng.appendChild(
      svgEl(doc, 'rect', {
        class: 'pf-seq-note',
        x: note.rect.x,
        y: note.rect.y,
        width: note.rect.width,
        height: note.rect.height,
        rx: 5,
      })
    );
    const nt = svgEl(doc, 'text', {
      class: 'pf-seq-text',
      x: note.rect.x + note.rect.width / 2,
      y: note.rect.y + 23,
      'text-anchor': 'middle',
    });
    nt.textContent = note.text;
    ng.appendChild(nt);
    svg.appendChild(ng);
  }

  for (const msg of layout.messages) {
    const mg = svgEl(doc, 'g', { 'data-seq-message': msg.id });
    const markerKind = msg.style === 'async' || msg.style === 'replyAsync' ? 'openArrow' : 'arrow';
    const pathAttrs: Record<string, string | number> = {
      class: 'pf-seq-msg',
      d: msg.svgPath,
      'marker-end': `url(#${svgIdPrefix}${markerKind})`,
    };
    if (msg.style === 'reply' || msg.style === 'replyAsync') {
      pathAttrs['stroke-dasharray'] = '6 4';
    }
    mg.appendChild(svgEl(doc, 'path', pathAttrs));
    const ml = svgEl(doc, 'text', {
      class: 'pf-seq-text',
      x: msg.labelX,
      y: msg.labelY,
      'text-anchor': msg.isSelf ? 'start' : 'middle',
    });
    ml.textContent = msg.label;
    mg.appendChild(ml);
    svg.appendChild(mg);
  }
}

/** Sequence diagram renderer entry for @pallattu/flow/core and @pallattu/flow/sequence. */
export const sequenceFlowRenderer: FlowSpecialRendererEntry = {
  kind: 'sequence',
  matches: (graph) => Boolean(graph.sequence),
  computeBounds: (graph) => layoutSequenceDiagram(graph.sequence!).bounds,
  renderCanvas: (doc, svg, graph, svgIdPrefix) => {
    renderSequenceCanvas(doc, svg, layoutSequenceDiagram(graph.sequence!), svgIdPrefix);
  },
  renderMinimap: (doc, minimapSvg, graph) => {
    const seqLayout = layoutSequenceDiagram(graph.sequence!);
    for (const pl of seqLayout.participants) {
      minimapSvg.appendChild(
        svgEl(doc, 'rect', {
          class: 'pf-minimap-node',
          x: pl.topBox.x,
          y: pl.topBox.y,
          width: pl.topBox.width,
          height: pl.topBox.height,
          rx: 4,
          'data-selected': 'false',
        })
      );
    }
  },
  buildSvgMarkup: (graph, options) =>
    buildSequenceSvgMarkup(graph.sequence!, {
      theme: options.theme,
      padding: options.padding,
      title: options.title,
      idPrefix: options.idPrefix,
    }),
};
