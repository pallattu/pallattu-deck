import { buildFlowSvgDescription } from './accessibility.js';
import {
  detectSpecialDiagramKind,
  formatMissingFlowRendererMessage,
  hasSpecialDiagram,
  resolveFlowSpecialRenderer,
  type FlowSpecialRendererEntry,
} from './flow-registry.js';
import { buildFlowNodeIconSvgMarkup } from './icons.js';
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, computeGraphBounds, computeGroupBounds } from './layout.js';
import { resolveCollapsedRoutingGraph } from './group-ops.js';
import { resolvePortAnchor, routeAllFlowEdges } from './routing.js';
import {
  buildEdgeMarkerSvgDefs,
  buildNodeShapeSvgElements,
  resolveClassNodeLayout,
  resolveInteractionFrameLayout,
  resolveNodeSize,
  resolveObjectNodeLayout,
  sanitizeFlowColor,
  strokeDashArrayForLineStyle,
} from './shapes.js';
import type {
  FlowEdge,
  FlowEdgeMarker,
  FlowGitGraph,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowLayoutMode,
  FlowNode,
  FlowNodeShape,
  FlowPacketDiagram,
  FlowPortSide,
  FlowQuadrantDiagram,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import type { FlowTheme } from './ui-types.js';

export interface BuildFlowSvgOptions {
  direction?: FlowLayoutDirection;
  theme?: FlowTheme;
  padding?: number;
  title?: string;
  idPrefix?: string;
  renderers?: readonly FlowSpecialRendererEntry[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function defaultSide(direction: FlowLayoutDirection, dir: 'in' | 'out'): FlowPortSide {
  if (direction === 'RL') return dir === 'out' ? 'left' : 'right';
  if (direction === 'TB') return dir === 'out' ? 'bottom' : 'top';
  if (direction === 'BT') return dir === 'out' ? 'top' : 'bottom';
  return dir === 'out' ? 'right' : 'left';
}

export function buildFlowSvgMarkup(
  graph: {
    nodes: readonly FlowNode[];
    edges: readonly FlowEdge[];
    groups?: readonly FlowGroup[];
    layoutMode?: FlowLayoutMode;
    sequence?: FlowSequenceDiagram;
    gitGraph?: FlowGitGraph;
    timeline?: FlowTimelineDiagram;
    journey?: FlowJourneyDiagram;
    packet?: FlowPacketDiagram;
    quadrant?: FlowQuadrantDiagram;
    timing?: FlowTimingDiagram;
  },
  options: BuildFlowSvgOptions = {}
): string {
  const theme: FlowTheme = options.theme ?? 'light';
  const direction: FlowLayoutDirection = options.direction ?? 'LR';
  const baseId = options.idPrefix ? `${options.idPrefix}` : 'pf-';
  const svgTitleId = `${baseId}svg-title`;
  const svgDescId = `${baseId}svg-desc`;
  const svgDescription = buildFlowSvgDescription(graph, { direction });
  if (hasSpecialDiagram(graph)) {
    const renderer = resolveFlowSpecialRenderer(graph, options.renderers);
    if (renderer) {
      const markup = renderer.buildSvgMarkup(graph, {
        theme,
        padding: options.padding,
        title: options.title,
        idPrefix: options.idPrefix,
      });
      const kind = detectSpecialDiagramKind(graph) ?? 'diagram';
      const svgTitle = options.title ?? `Flow ${kind} diagram`;
      const descNodes = `<title id="${escapeXml(svgTitleId)}">${escapeXml(svgTitle)}</title><desc id="${escapeXml(svgDescId)}">${escapeXml(svgDescription)}</desc>`;
      return markup.replace(/<svg\b([^>]*)>/, (_full, attrs: string) => {
        const cleaned = attrs
          .replace(/\s*aria-labelledby="[^"]*"/g, '')
          .replace(/\s*aria-describedby="[^"]*"/g, '');
        return `<svg${cleaned} aria-labelledby="${escapeXml(svgTitleId)}" aria-describedby="${escapeXml(svgDescId)}">${descNodes}`;
      });
    }
    const kind = detectSpecialDiagramKind(graph) ?? 'special';
    throw new Error(formatMissingFlowRendererMessage(kind));
  }
  const padding = Math.max(16, options.padding ?? 32);
  const groups = graph.groups ?? [];
  const layoutOpts = { layoutMode: graph.layoutMode, direction, edges: graph.edges };

  const bounds = computeGraphBounds(graph.nodes, groups, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, layoutOpts);
  const minX = bounds.x - padding;
  const minY = bounds.y - padding;
  const width = Math.max(240, bounds.width + padding * 2);
  const height = Math.max(160, bounds.height + padding * 2);

  const colors =
    theme === 'dark'
      ? {
          bg: '#0f172a',
          groupBg: '#1e293b',
          groupBorder: '#64748b',
          nodeBg: '#1e293b',
          nodeHeader: '#0f172a',
          nodeBorder: '#64748b',
          badgeBg: '#334155',
          badgeText: '#f8fafc',
          text: '#f8fafc',
          textMuted: '#cbd5e1',
          edge: '#cbd5e1',
          portBg: '#0f172a',
          portBorder: '#cbd5e1',
        }
      : {
          bg: '#ffffff',
          groupBg: '#f8fafc',
          groupBorder: '#94a3b8',
          nodeBg: '#ffffff',
          nodeHeader: '#f1f5f9',
          nodeBorder: '#94a3b8',
          badgeBg: '#e2e8f0',
          badgeText: '#0f172a',
          text: '#0f172a',
          textMuted: '#475569',
          edge: '#475569',
          portBg: '#ffffff',
          portBorder: '#334155',
        };

  const usedMarkers: Exclude<FlowEdgeMarker, 'none'>[] = ['arrow'];
  for (const edge of graph.edges) {
    if (edge.markerStart && edge.markerStart !== 'none') usedMarkers.push(edge.markerStart);
    if (edge.markerEnd && edge.markerEnd !== 'none') usedMarkers.push(edge.markerEnd);
  }

  const markerPrefix = options.idPrefix ? `${options.idPrefix}marker-` : 'pf-marker-';
  const svgTitle = options.title ?? 'Flow graph';
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(svgTitle)}" aria-labelledby="${escapeXml(svgTitleId)}" aria-describedby="${escapeXml(svgDescId)}">`
  );
  parts.push(
    `<title id="${escapeXml(svgTitleId)}">${escapeXml(svgTitle)}</title><desc id="${escapeXml(svgDescId)}">${escapeXml(svgDescription)}</desc>`
  );
  parts.push(`<defs>${buildEdgeMarkerSvgDefs(markerPrefix, colors.edge, colors.bg, usedMarkers)}</defs>`);
  parts.push(`<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${colors.bg}"/>`);

  const groupBounds = computeGroupBounds(graph.nodes, groups, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, layoutOpts);
  const { visibleNodes, visibleEdges, routingNodes } = resolveCollapsedRoutingGraph(
    graph.nodes,
    graph.edges,
    groups,
    groupBounds
  );
  const isSwimlane = graph.layoutMode === 'swimlane';
  for (const gb of groupBounds) {
    if (gb.variant === 'package') {
      const tabW = Math.min(Math.max(88, gb.label.length * 7.5 + 24), Math.max(72, gb.width - 24));
      const tabH = 22;
      parts.push(
        `<g data-group-id="${escapeXml(gb.groupId)}" data-variant="package"${gb.collapsed ? ' data-collapsed="true"' : ''}>` +
          `<rect x="${gb.x}" y="${gb.y}" width="${tabW}" height="${tabH}" rx="4" fill="${colors.nodeBg}" stroke="${colors.groupBorder}"/>` +
          `<rect x="${gb.x}" y="${gb.y + tabH - 1}" width="${gb.width}" height="${Math.max(24, gb.height - tabH + 1)}" rx="6" fill="${colors.groupBg}" stroke="${colors.groupBorder}"/>` +
          `<text x="${gb.x + 10}" y="${gb.y + 15}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="11" font-weight="600">${escapeXml(gb.label)}</text>` +
          `</g>`
      );
      continue;
    }
    if (gb.variant === 'composite') {
      parts.push(
        `<g data-group-id="${escapeXml(gb.groupId)}" data-variant="composite"${gb.collapsed ? ' data-collapsed="true"' : ''}>` +
          `<rect x="${gb.x}" y="${gb.y}" width="${gb.width}" height="${gb.height}" rx="6" fill="${colors.groupBg}" stroke="${colors.groupBorder}" stroke-width="1.5"/>` +
          `<line x1="${gb.x}" y1="${gb.y + 26}" x2="${gb.x + gb.width}" y2="${gb.y + 26}" stroke="${colors.groupBorder}" stroke-width="1"/>` +
          `<text x="${gb.x + 12}" y="${gb.y + 17}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700">${escapeXml(gb.label)}</text>` +
          `</g>`
      );
      continue;
    }
    const dash = isSwimlane ? '' : ' stroke-dasharray="6 4"';
    parts.push(
      `<g data-group-id="${escapeXml(gb.groupId)}"${isSwimlane ? ' data-lane="true"' : ''}${gb.collapsed ? ' data-collapsed="true"' : ''}>` +
        `<rect x="${gb.x}" y="${gb.y}" width="${gb.width}" height="${gb.height}" rx="10" fill="${colors.groupBg}" stroke="${colors.groupBorder}"${dash}/>` +
        `<text x="${gb.x + 12}" y="${gb.y + 18}" fill="${colors.textMuted}" font-family="system-ui, sans-serif" font-size="11" font-weight="600">${escapeXml(gb.label)}</text>` +
        `</g>`
    );
  }

  const routedEdges = routeAllFlowEdges(routingNodes, visibleEdges, { direction });
  const edgeMap = new Map(visibleEdges.map((e) => [e.id, e]));
  for (const routed of routedEdges) {
    const edge = edgeMap.get(routed.edgeId);
    const dash = strokeDashArrayForLineStyle(edge?.lineStyle);
    const strokeWidth = edge?.strokeWidth === 'thick' ? 3.5 : 2;
    const markerStart = edge?.markerStart && edge.markerStart !== 'none'
      ? ` marker-start="url(#${escapeXml(markerPrefix)}${escapeXml(edge.markerStart)})"`
      : '';
    const markerEndKind = edge?.markerEnd ?? 'arrow';
    const markerEnd = markerEndKind !== 'none'
      ? ` marker-end="url(#${escapeXml(markerPrefix)}${escapeXml(markerEndKind)})"`
      : '';
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';

    parts.push(
      `<g data-edge-id="${escapeXml(routed.edgeId)}">` +
        `<path d="${routed.svgPath}" fill="none" stroke="${colors.edge}" stroke-width="${strokeWidth}"${dashAttr}${markerStart}${markerEnd}/>`
    );
    if (edge?.label) {
      const lines = edge.label.split(/\r?\n/);
      if (lines.length === 1) {
        parts.push(
          `<text x="${routed.labelPosition.x}" y="${routed.labelPosition.y - 6}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11">${escapeXml(edge.label)}</text>`
        );
      } else {
        const startY = routed.labelPosition.y - 6 - (lines.length - 1) * 14;
        const tspans = lines
          .map(
            (line, idx) =>
              `<tspan x="${routed.labelPosition.x}"${idx === 0 ? '' : ' dy="14"'}>${escapeXml(line)}</tspan>`
          )
          .join('');
        parts.push(
          `<text x="${routed.labelPosition.x}" y="${startY}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11">${tspans}</text>`
        );
      }
    }
    if (edge?.sourceLabel && routed.sourceLabelPosition) {
      parts.push(
        `<text x="${routed.sourceLabelPosition.x}" y="${routed.sourceLabelPosition.y}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">${escapeXml(edge.sourceLabel)}</text>`
      );
    }
    if (edge?.targetLabel && routed.targetLabelPosition) {
      parts.push(
        `<text x="${routed.targetLabelPosition.x}" y="${routed.targetLabelPosition.y}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">${escapeXml(edge.targetLabel)}</text>`
      );
    }
    parts.push('</g>');
  }

  for (const node of visibleNodes) {
    const { width: nw, height: nh } = resolveNodeSize(node, DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT);
    const shape: FlowNodeShape = node.shape ?? 'rounded';
    const strokeColor = sanitizeFlowColor(node.color) ?? colors.nodeBorder;
    const dashAttr = node.locked ? '5 3' : undefined;

    let dividerOffsets: number[] | undefined;
    if (shape === 'class') {
      const clsLayout = resolveClassNodeLayout(node);
      dividerOffsets = [clsLayout.headerHeight];
      if (clsLayout.attrHeight > 0 && clsLayout.methodHeight > 0) {
        dividerOffsets.push(clsLayout.headerHeight + clsLayout.attrHeight);
      }
    } else if (shape === 'object') {
      const objLayout = resolveObjectNodeLayout(node);
      dividerOffsets = [objLayout.headerHeight];
    } else if (shape === 'interactionFrame' && (node.interactionLines?.length ?? 0) > 0) {
      const frameLayout = resolveInteractionFrameLayout(node);
      dividerOffsets = [frameLayout.headerHeight];
    }

    const isBpmnNode =
      node.type === 'start_event' ||
      node.type === 'intermediate_event' ||
      node.type === 'timer_event' ||
      node.type === 'message_event' ||
      node.type === 'end_event' ||
      node.type === 'error_end' ||
      node.type === 'xor_gateway' ||
      node.type === 'and_gateway' ||
      node.type === 'or_gateway' ||
      node.type === 'user_task' ||
      node.type === 'service_task' ||
      node.type === 'script_task' ||
      node.type === 'task';
    const isBpmnEnd = node.type === 'end_event' || node.type === 'error_end';
    const isBpmnIntermediate =
      node.type === 'intermediate_event' ||
      node.type === 'timer_event' ||
      node.type === 'message_event';
    const isActivityNode = Boolean(node.type?.startsWith('activity_'));
    const isComponentNode =
      node.type === 'uml_component' ||
      node.type === 'uml_interface' ||
      node.type === 'uml_artifact' ||
      node.type === 'uml_database';
    const isCompositeNode = Boolean(node.type?.startsWith('uml_composite_'));
    const isProfileNode = Boolean(node.type?.startsWith('uml_profile_'));
    const isActivityControlGlyph =
      shape === 'syncBar' ||
      node.type === 'activity_initial' ||
      node.type === 'activity_final' ||
      node.type === 'activity_flow_final';
    const baseStrokeWidth = isBpmnEnd && shape === 'circle' ? 3.5 : 1.5;

    let shapeElements = buildNodeShapeSvgElements(
      shape,
      node.x,
      node.y,
      nw,
      nh,
      shape === 'syncBar' ? colors.text : colors.nodeBg,
      shape === 'syncBar' ? colors.text : strokeColor,
      baseStrokeWidth,
      dashAttr,
      dividerOffsets
    );
    if (isBpmnIntermediate && shape === 'circle') {
      const innerR = Math.max(8, Math.min(nw, nh) / 2 - 5);
      shapeElements += `<circle cx="${node.x + nw / 2}" cy="${node.y + nh / 2}" r="${innerR}" fill="none" stroke="${strokeColor}" stroke-width="1.25"/>`;
    } else if (node.type === 'activity_initial' && shape === 'circle') {
      const innerR = Math.max(6, Math.min(nw, nh) / 2 - 4);
      shapeElements += `<circle cx="${node.x + nw / 2}" cy="${node.y + nh / 2}" r="${innerR}" fill="${colors.text}" stroke="none"/>`;
    } else if (node.type === 'activity_final' && shape === 'circle') {
      const innerR = Math.max(5, Math.min(nw, nh) / 2 - 7);
      shapeElements += `<circle cx="${node.x + nw / 2}" cy="${node.y + nh / 2}" r="${innerR}" fill="${colors.text}" stroke="none"/>`;
    } else if (node.type === 'activity_flow_final' && shape === 'circle') {
      const r = Math.max(6, Math.min(nw, nh) / 2 - 2);
      const d = r * 0.65;
      const cx = node.x + nw / 2;
      const cy = node.y + nh / 2;
      shapeElements +=
        `<line x1="${cx - d}" y1="${cy - d}" x2="${cx + d}" y2="${cy + d}" stroke="${strokeColor}" stroke-width="2"/>` +
        `<line x1="${cx + d}" y1="${cy - d}" x2="${cx - d}" y2="${cy + d}" stroke="${strokeColor}" stroke-width="2"/>`;
    }

    parts.push(
      `<g data-node-id="${escapeXml(node.id)}" data-shape="${escapeXml(shape)}"${node.icon ? ` data-icon="${escapeXml(node.icon)}"` : ''}${isBpmnNode && node.type ? ` data-bpmn="${escapeXml(node.type)}"` : ''}${isActivityNode && node.type ? ` data-uml-activity="${escapeXml(node.type)}"` : ''}${isComponentNode && node.type ? ` data-uml-component="${escapeXml(node.type)}"` : ''}${isCompositeNode && node.type ? ` data-uml-composite="${escapeXml(node.type)}"` : ''}${isProfileNode && node.type ? ` data-uml-profile="${escapeXml(node.type)}"` : ''}${shape === 'object' || node.type === 'uml_object' ? ' data-uml-object="true"' : ''}>` +
        `<title>${escapeXml(node.label)}</title>` +
        shapeElements
    );

    if (isActivityControlGlyph) {
      // Glyph-only control nodes rely on geometric ring/dot/cross/bar + <title> accessibility.
    } else if (shape === 'entity') {
      parts.push(
        `<text x="${node.x + 10}" y="${node.y + 21}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(node.label)}</text>`
      );
      const fields = node.fields ?? [];
      for (let idx = 0; idx < fields.length; idx++) {
        const field = fields[idx]!;
        const fy = node.y + 48 + idx * 22;
        const leftText = field.key ? `${field.key}  ${field.name}` : field.name;
        parts.push(
          `<text x="${node.x + 10}" y="${fy}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="11" font-weight="600">${escapeXml(leftText)}</text>`
        );
        if (field.type) {
          const typeLabel = field.nullable ? `${field.type}?` : field.type;
          parts.push(
            `<text x="${node.x + nw - 10}" y="${fy}" fill="${colors.textMuted}" text-anchor="end" font-family="monospace" font-size="10.5">${escapeXml(typeLabel)}</text>`
          );
        }
      }
    } else if (shape === 'class') {
      const clsLayout = resolveClassNodeLayout(node);
      if (node.stereotype) {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 17}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">&lt;&lt;${escapeXml(node.stereotype)}&gt;&gt;</text>`
        );
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 35}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(node.label)}</text>`
        );
      } else {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 22}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(node.label)}</text>`
        );
      }
      const attrs = node.attributes ?? [];
      for (let i = 0; i < attrs.length; i++) {
        const mem = attrs[i]!;
        const my = node.y + clsLayout.headerHeight + 18 + i * 20;
        const text = `${mem.visibility ?? '+'} ${mem.name}${mem.type ? `: ${mem.type}` : ''}`;
        parts.push(
          `<text x="${node.x + 10}" y="${my}" fill="${colors.text}" font-family="monospace" font-size="10.5"${mem.static ? ' text-decoration="underline"' : ''}>${escapeXml(text)}</text>`
        );
      }
      const methods = node.methods ?? [];
      for (let i = 0; i < methods.length; i++) {
        const mem = methods[i]!;
        const my = node.y + clsLayout.headerHeight + clsLayout.attrHeight + 18 + i * 20;
        const text = `${mem.visibility ?? '+'} ${mem.name}(${mem.params ?? ''})${mem.type ? `: ${mem.type}` : ''}`;
        parts.push(
          `<text x="${node.x + 10}" y="${my}" fill="${colors.text}" font-family="monospace" font-size="10.5"${mem.static ? ' text-decoration="underline"' : ''}>${escapeXml(text)}</text>`
        );
      }
    } else if (shape === 'object') {
      const objLayout = resolveObjectNodeLayout(node);
      if (node.stereotype) {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 17}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">&lt;&lt;${escapeXml(node.stereotype)}&gt;&gt;</text>`
        );
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 35}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700" text-decoration="underline">${escapeXml(node.label)}</text>`
        );
      } else {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${node.y + 22}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700" text-decoration="underline">${escapeXml(node.label)}</text>`
        );
      }
      const slots = node.slots ?? [];
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]!;
        const sy = node.y + objLayout.headerHeight + 18 + i * 20;
        const text = slot.type ? `${slot.name}: ${slot.type} = ${slot.value}` : `${slot.name} = ${slot.value}`;
        parts.push(
          `<text x="${node.x + 10}" y="${sy}" fill="${colors.text}" font-family="monospace" font-size="10.5">${escapeXml(text)}</text>`
        );
      }
    } else if (shape === 'interactionFrame') {
      const frameLayout = resolveInteractionFrameLayout(node);
      const tagText = node.stereotype ?? 'sd';
      parts.push(
        `<text x="${node.x + 10}" y="${node.y + 15}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700">${escapeXml(tagText)}</text>`
      );
      parts.push(
        `<text x="${node.x + 10}" y="${node.y + 39}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(node.label)}</text>`
      );
      const lines = node.interactionLines ?? [];
      for (let i = 0; i < lines.length; i++) {
        const ly = node.y + frameLayout.headerHeight + 17 + i * 20;
        parts.push(
          `<text x="${node.x + 10}" y="${ly}" fill="${colors.text}" font-family="monospace" font-size="10.5">${escapeXml(lines[i]!)}</text>`
        );
      }
    } else if (
      shape === 'diamond' ||
      shape === 'hexagon' ||
      shape === 'circle' ||
      shape === 'stadium' ||
      shape === 'cylinder' ||
      shape === 'sendSignal' ||
      shape === 'acceptEvent'
    ) {
      const hasMeta = Boolean(node.subtitle || node.type);
      const textY = shape === 'cylinder' ? node.y + nh / 2 + 4 : node.y + nh / 2 + (hasMeta ? -2 : 4);
      if (node.icon) {
        parts.push(
          buildFlowNodeIconSvgMarkup(
            node.icon,
            node.x + nw / 2 - 8,
            textY - 26,
            14,
            strokeColor === colors.nodeBg ? colors.edge : strokeColor
          )
        );
      }
      parts.push(
        `<text x="${node.x + nw / 2}" y="${textY}" fill="${colors.text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="600">${escapeXml(node.label)}</text>`
      );
      if (node.subtitle) {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${textY + 15}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5">${escapeXml(node.subtitle)}</text>`
        );
      } else if (node.type) {
        parts.push(
          `<text x="${node.x + nw / 2}" y="${textY + 15}" fill="${colors.textMuted}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5">${escapeXml(node.type)}</text>`
        );
      }
    } else {
      const topOffset = shape === 'package' ? 20 : 0;
      const hasStereo = Boolean(node.stereotype);
      if (hasStereo) {
        parts.push(
          `<text x="${node.x + 12}" y="${node.y + topOffset + 16}" fill="${colors.textMuted}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">&lt;&lt;${escapeXml(node.stereotype!)}&gt;&gt;</text>`
        );
      }
      if (node.icon) {
        parts.push(buildFlowNodeIconSvgMarkup(node.icon, node.x + 12, node.y + topOffset + (hasStereo ? 23 : 11), 16, strokeColor));
      }
      const titleX = node.icon ? node.x + 33 : node.x + 12;
      parts.push(
        `<text x="${titleX}" y="${node.y + topOffset + (hasStereo ? 36 : 24)}" fill="${colors.text}" font-family="system-ui, sans-serif" font-size="13" font-weight="600">${escapeXml(node.label)}</text>`
      );
      if (node.subtitle) {
        parts.push(
          `<text x="${node.x + 12}" y="${node.y + topOffset + (hasStereo ? 54 : 42)}" fill="${colors.textMuted}" font-family="system-ui, sans-serif" font-size="11">${escapeXml(node.subtitle)}</text>`
        );
      } else if (node.type) {
        parts.push(
          `<text x="${node.x + 12}" y="${node.y + topOffset + (hasStereo ? 54 : 44)}" fill="${colors.textMuted}" font-family="system-ui, sans-serif" font-size="11">${escapeXml(node.type)}</text>`
        );
      }
    }

    for (const port of node.ports ?? []) {
      const anchor = resolvePortAnchor(
        node,
        port.id,
        defaultSide(direction, port.direction),
        DEFAULT_NODE_WIDTH,
        DEFAULT_NODE_HEIGHT,
        direction
      );
      if (node.type === 'uml_component' || isCompositeNode) {
        parts.push(
          `<rect x="${anchor.x - 5}" y="${anchor.y - 5}" width="10" height="10" rx="1.5" fill="${colors.portBg}" stroke="${colors.portBorder}" stroke-width="2" data-port-id="${escapeXml(port.id)}"/>`
        );
      } else {
        parts.push(
          `<circle cx="${anchor.x}" cy="${anchor.y}" r="5" fill="${colors.portBg}" stroke="${colors.portBorder}" stroke-width="2" data-port-id="${escapeXml(port.id)}"/>`
        );
      }
    }
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('');
}

export async function exportFlowPngDataUrl(
  svgMarkup: string,
  width = 1200,
  height = 800
): Promise<string> {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof Image === 'undefined') {
    throw new Error('PNG export requires a browser DOM environment.');
  }
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to decode SVG for PNG export.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = safeWidth;
    canvas.height = safeHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for PNG export.');
    }
    ctx.drawImage(img, 0, 0, safeWidth, safeHeight);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
