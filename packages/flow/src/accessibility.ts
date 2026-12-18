import { detectSpecialDiagramKind } from './flow-registry.js';
import type {
  FlowClassMember,
  FlowEdge,
  FlowEdgeMarker,
  FlowEntityField,
  FlowGitGraph,
  FlowGroup,
  FlowJourneyDiagram,
  FlowLayoutDirection,
  FlowNode,
  FlowObjectSlot,
  FlowPacketDiagram,
  FlowPort,
  FlowQuadrantDiagram,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import type { FlowMessages } from './ui-types.js';

export interface FlowAccessibleNodeItem {
  id: string;
  label: string;
  accessibleLabel: string;
  details: string[];
  ports: string[];
  locked: boolean;
}

export interface FlowAccessibleEdgeItem {
  id: string;
  label: string;
  sourceNodeId: string;
  targetNodeId: string;
}

export interface FlowAccessibleGroupItem {
  id: string;
  label: string;
  nodeIds: string[];
}

export interface FlowAccessibleOutlineSection {
  title: string;
  ordered: boolean;
  items: string[];
}

export interface FlowAccessibleOutline {
  kind: string;
  summary: string;
  nodes: FlowAccessibleNodeItem[];
  edges: FlowAccessibleEdgeItem[];
  groups: FlowAccessibleGroupItem[];
  sections: FlowAccessibleOutlineSection[];
}

export interface FlowAccessibleGraphInput {
  nodes: readonly FlowNode[];
  edges: readonly FlowEdge[];
  groups?: readonly FlowGroup[];
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
}

const DIRECTION_LABELS: Record<FlowLayoutDirection, string> = {
  LR: 'left to right',
  RL: 'right to left',
  TB: 'top to bottom',
  BT: 'bottom to top',
};

const VISIBILITY_LABELS: Record<string, string> = {
  '+': 'public',
  '-': 'private',
  '#': 'protected',
  '~': 'package',
};

export function describeFlowMarker(marker?: FlowEdgeMarker): string {
  switch (marker) {
    case 'none':
      return 'no marker';
    case 'arrow':
      return 'arrow';
    case 'openArrow':
      return 'open arrow';
    case 'openTriangle':
      return 'inheritance';
    case 'filledTriangle':
      return 'filled triangle';
    case 'diamond':
      return 'composition';
    case 'openDiamond':
      return 'aggregation';
    case 'circle':
      return 'circle';
    case 'lollipop':
      return 'provides interface';
    case 'socket':
      return 'requires interface';
    case 'one':
      return 'one (1)';
    case 'zeroOrOne':
      return 'zero or one (0..1)';
    case 'many':
      return 'many (1..*)';
    case 'zeroOrMany':
      return 'zero or many (0..*)';
    default:
      return '';
  }
}

export function formatFlowEntityFieldText(field: FlowEntityField): string {
  const parts: string[] = [];
  if (field.key) parts.push(field.key);
  parts.push(field.name);
  if (field.type) {
    parts.push(field.nullable ? `${field.type} nullable` : field.type);
  } else if (field.nullable) {
    parts.push('nullable');
  }
  return parts.join(' ');
}

export function formatFlowClassMemberText(member: FlowClassMember, isMethod: boolean): string {
  const vis = member.visibility ? `${VISIBILITY_LABELS[member.visibility] ?? member.visibility} ` : '';
  const staticPrefix = member.static ? 'static ' : '';
  const sig = isMethod ? `${member.name}(${member.params ?? ''})` : member.name;
  return member.type ? `${vis}${staticPrefix}${sig}: ${member.type}` : `${vis}${staticPrefix}${sig}`;
}

export function formatFlowObjectSlotText(slot: FlowObjectSlot): string {
  return slot.type ? `${slot.name}: ${slot.type} = ${slot.value}` : `${slot.name} = ${slot.value}`;
}

export function buildFlowPortAccessibleLabel(
  node: FlowNode,
  port: FlowPort,
  messages?: Partial<Pick<FlowMessages, 'portLabel'>>
): string {
  const template = messages?.portLabel ?? '{direction} port {label}';
  const base = template
    .replace('{direction}', port.direction)
    .replace('{label}', port.label ?? port.id);
  const parts = [base];
  const nodeName = node.label || node.id;
  if (nodeName) {
    parts.push(`on ${nodeName}`);
  }
  if (port.side) {
    parts.push(`${port.side} side`);
  }
  if (port.dataType) {
    parts.push(`type ${port.dataType}`);
  }
  if (typeof port.maxConnections === 'number' && Number.isFinite(port.maxConnections)) {
    const cap = Math.max(0, Math.round(port.maxConnections));
    parts.push(cap === 1 ? 'max 1 connection' : `max ${cap} connections`);
  }
  return parts.join(', ');
}

export function collectFlowNodeDetails(node: FlowNode): string[] {
  const details: string[] = [];
  if (node.stereotype) {
    details.push(`stereotype ${node.stereotype}`);
  }
  if (node.subtitle) {
    details.push(node.subtitle);
  }
  if (node.type) {
    details.push(`type ${node.type}`);
  }
  if (node.locked) {
    details.push('Locked');
  }
  if (node.fields && node.fields.length > 0) {
    const text = node.fields.map(formatFlowEntityFieldText).join(', ');
    details.push(`Fields: ${text}`);
  }
  if (node.attributes && node.attributes.length > 0) {
    const text = node.attributes.map((a) => formatFlowClassMemberText(a, false)).join(', ');
    details.push(`Attributes: ${text}`);
  }
  if (node.methods && node.methods.length > 0) {
    const text = node.methods.map((m) => formatFlowClassMemberText(m, true)).join(', ');
    details.push(`Methods: ${text}`);
  }
  if (node.slots && node.slots.length > 0) {
    const text = node.slots.map(formatFlowObjectSlotText).join(', ');
    details.push(`Slots: ${text}`);
  }
  if (node.interactionLines && node.interactionLines.length > 0) {
    details.push(`Interactions: ${node.interactionLines.join('; ')}`);
  }
  return details;
}

export function buildFlowNodeAccessibleLabel(
  node: FlowNode,
  _messages?: Partial<FlowMessages>
): string {
  const base = node.label || node.id;
  const details = collectFlowNodeDetails(node);
  if (details.length === 0) return base;
  return `${base}, ${details.join('; ')}`;
}

function formatEdgeEndpoint(
  node: FlowNode | undefined,
  fallbackNodeId: string,
  portId: string | undefined,
  multLabel: string | undefined,
  marker: FlowEdgeMarker | undefined,
  includeMarker: boolean
): string {
  const nodeName = node ? (node.label || node.id) : fallbackNodeId;
  const port = portId ? node?.ports?.find((p) => p.id === portId) : undefined;
  const portName = port ? `${port.direction} port ${port.label ?? port.id}` : portId ? `port ${portId}` : '';

  const quals: string[] = [];
  if (portName) quals.push(portName);
  if (port?.dataType) quals.push(`type ${port.dataType}`);
  if (includeMarker && marker && marker !== 'none') {
    const desc = describeFlowMarker(marker);
    if (multLabel && (!desc || !desc.includes(multLabel))) {
      quals.push(multLabel);
    }
    if (desc) {
      quals.push(desc);
    }
  } else if (multLabel) {
    quals.push(multLabel);
  }
  return quals.length > 0 ? `${nodeName} (${quals.join(', ')})` : nodeName;
}

export function buildFlowEdgeAccessibleLabel(
  edge: FlowEdge,
  nodesById: ReadonlyMap<string, FlowNode>
): string {
  const srcNode = nodesById.get(edge.sourceNodeId);
  const tgtNode = nodesById.get(edge.targetNodeId);

  const hasPorts = Boolean(edge.sourcePortId || edge.targetPortId);
  const hasMult = Boolean(edge.sourceLabel || edge.targetLabel);
  const hasCustomMarkers =
    (edge.markerStart !== undefined && edge.markerStart !== 'none') ||
    (edge.markerEnd !== undefined && edge.markerEnd !== 'arrow');

  if (!hasPorts && !hasMult && !hasCustomMarkers) {
    const srcName = srcNode ? (srcNode.label || srcNode.id) : edge.sourceNodeId;
    const tgtName = tgtNode ? (tgtNode.label || tgtNode.id) : edge.targetNodeId;
    return edge.label
      ? `${edge.label}: Connection from ${srcName} to ${tgtName}`
      : `Connection from ${srcName} to ${tgtName}`;
  }

  const srcText = formatEdgeEndpoint(
    srcNode,
    edge.sourceNodeId,
    edge.sourcePortId,
    edge.sourceLabel,
    edge.markerStart,
    Boolean(edge.markerStart && edge.markerStart !== 'none')
  );
  const tgtText = formatEdgeEndpoint(
    tgtNode,
    edge.targetNodeId,
    edge.targetPortId,
    edge.targetLabel,
    edge.markerEnd,
    Boolean(edge.markerEnd && edge.markerEnd !== 'none')
  );
  return edge.label
    ? `${edge.label}: Connection from ${srcText} to ${tgtText}`
    : `Connection from ${srcText} to ${tgtText}`;
}

function buildSpecialOutline(kind: string, graph: FlowAccessibleGraphInput): FlowAccessibleOutline {
  const sections: FlowAccessibleOutlineSection[] = [];
  let summary = `${kind} diagram`;

  if (kind === 'sequence' && graph.sequence) {
    const pMap = new Map(graph.sequence.participants.map((p) => [p.id, p]));
    const pItems = graph.sequence.participants.map((p) =>
      p.kind && p.kind !== 'participant' ? `${p.label} (${p.kind})` : p.label
    );
    const mItems = graph.sequence.messages.map((m, idx) => {
      const fromName = pMap.get(m.from)?.label ?? m.from;
      const toName = pMap.get(m.to)?.label ?? m.to;
      const styleWord =
        m.style === 'async'
          ? 'async message'
          : m.style === 'reply'
            ? 'reply'
            : m.style === 'replyAsync'
              ? 'async reply'
              : 'synchronous call';
      return `${idx + 1}. ${fromName} to ${toName} (${styleWord}): ${m.label}`;
    });
    if (pItems.length > 0) {
      sections.push({ title: 'Participants', ordered: true, items: pItems });
    }
    if (mItems.length > 0) {
      sections.push({ title: 'Messages', ordered: true, items: mItems });
    }
    if (graph.sequence.frames && graph.sequence.frames.length > 0) {
      sections.push({
        title: 'Control frames',
        ordered: false,
        items: graph.sequence.frames.map((f) => {
          const range = `messages ${f.startMessageIndex + 1} to ${f.endMessageIndex + 1}`;
          return f.label ? `${f.kind} ${f.label} (${range})` : `${f.kind} (${range})`;
        }),
      });
    }
    if (graph.sequence.notes && graph.sequence.notes.length > 0) {
      sections.push({
        title: 'Notes',
        ordered: false,
        items: graph.sequence.notes.map((n) => {
          const who = n.participants.map((id) => pMap.get(id)?.label ?? id).join(', ');
          return `${n.placement} ${who}: ${n.text}`;
        }),
      });
    }
    summary = `Sequence diagram with ${graph.sequence.participants.length} participants and ${graph.sequence.messages.length} messages`;
  } else if (kind === 'gitgraph' && graph.gitGraph) {
    const orientation = DIRECTION_LABELS[graph.gitGraph.orientation ?? 'LR'] ?? 'left to right';
    sections.push({
      title: 'Branches',
      ordered: false,
      items: graph.gitGraph.branches.map((b) => b.name),
    });
    sections.push({
      title: 'Commits',
      ordered: true,
      items: graph.gitGraph.commits.map((c, idx) => {
        const tagText = c.tag ? `, tag ${c.tag}` : '';
        const text = c.label ?? c.id;
        return `${idx + 1}. ${c.branch}: ${text}${tagText}`;
      }),
    });
    summary = `Git graph (${orientation}) with ${graph.gitGraph.branches.length} branches and ${graph.gitGraph.commits.length} commits`;
  } else if (kind === 'timeline' && graph.timeline) {
    const periodItems: string[] = [];
    for (const sec of graph.timeline.sections) {
      for (const p of sec.periods) {
        const evText = p.events.length > 0 ? `: ${p.events.join(', ')}` : '';
        periodItems.push(`${sec.title} - ${p.label}${evText}`);
      }
    }
    sections.push({ title: 'Timeline periods', ordered: true, items: periodItems });
    const titlePrefix = graph.timeline.title ? `${graph.timeline.title}: ` : '';
    summary = `${titlePrefix}Timeline with ${graph.timeline.sections.length} sections and ${periodItems.length} periods`;
  } else if (kind === 'journey' && graph.journey) {
    const taskItems: string[] = [];
    for (const sec of graph.journey.sections) {
      for (const t of sec.tasks) {
        const actors = t.actors.length > 0 ? ` (${t.actors.join(', ')})` : '';
        taskItems.push(`${sec.title}: ${t.label}, score ${t.score}/5${actors}`);
      }
    }
    sections.push({ title: 'Journey steps', ordered: true, items: taskItems });
    const titlePrefix = graph.journey.title ? `${graph.journey.title}: ` : '';
    summary = `${titlePrefix}User journey with ${graph.journey.sections.length} sections and ${taskItems.length} tasks`;
  } else if (kind === 'packet' && graph.packet) {
    sections.push({
      title: 'Packet fields',
      ordered: true,
      items: graph.packet.fields.map((f) => `Bits ${f.startBit}..${f.endBit}: ${f.label}`),
    });
    const titlePrefix = graph.packet.title ? `${graph.packet.title}: ` : '';
    summary = `${titlePrefix}Packet structure with ${graph.packet.fields.length} bit fields`;
  } else if (kind === 'quadrant' && graph.quadrant) {
    sections.push({
      title: 'Quadrants',
      ordered: false,
      items: graph.quadrant.quadrants.map((q, i) => `Quadrant ${i + 1}: ${q}`),
    });
    sections.push({
      title: 'Points',
      ordered: false,
      items: graph.quadrant.points.map((pt) => `${pt.label} (x=${pt.x}, y=${pt.y})`),
    });
    const titlePrefix = graph.quadrant.title ? `${graph.quadrant.title}: ` : '';
    summary = `${titlePrefix}Quadrant chart with ${graph.quadrant.points.length} plotted points`;
  } else if (kind === 'timing' && graph.timing) {
    const items = graph.timing.lifelines.map((lf) => {
      const transitions = lf.changes.map((c) => `${c.time}: ${c.state}`).join(', ');
      return `${lf.label}: ${transitions}`;
    });
    sections.push({ title: 'Signals', ordered: false, items });
    if (graph.timing.messages && graph.timing.messages.length > 0) {
      sections.push({
        title: 'Signal transitions',
        ordered: true,
        items: graph.timing.messages.map((m) =>
          `${m.from} at ${m.fromTime} to ${m.to} at ${m.toTime}${m.label ? `: ${m.label}` : ''}`
        ),
      });
    }
    const titlePrefix = graph.timing.title ? `${graph.timing.title}: ` : '';
    summary = `${titlePrefix}Timing diagram with ${graph.timing.lifelines.length} signals`;
  }

  return {
    kind,
    summary,
    nodes: [],
    edges: [],
    groups: [],
    sections,
  };
}

export function buildFlowAccessibleOutline(
  graph: FlowAccessibleGraphInput,
  options: { direction?: FlowLayoutDirection; messages?: Partial<FlowMessages> } = {}
): FlowAccessibleOutline {
  const specialKind = detectSpecialDiagramKind(graph);
  if (specialKind) {
    return buildSpecialOutline(specialKind, graph);
  }

  const directionText = DIRECTION_LABELS[options.direction ?? 'LR'] ?? 'left to right';
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const groups = graph.groups ?? [];

  const nodes: FlowAccessibleNodeItem[] = graph.nodes.map((node) => {
    const ports = (node.ports ?? []).map((port) =>
      buildFlowPortAccessibleLabel(node, port, options.messages)
    );
    return {
      id: node.id,
      label: node.label || node.id,
      accessibleLabel: buildFlowNodeAccessibleLabel(node, options.messages),
      details: collectFlowNodeDetails(node),
      ports,
      locked: Boolean(node.locked),
    };
  });

  const edges: FlowAccessibleEdgeItem[] = graph.edges.map((edge) => ({
    id: edge.id,
    label: buildFlowEdgeAccessibleLabel(edge, nodeById),
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
  }));

  const groupItems: FlowAccessibleGroupItem[] = groups.map((g) => ({
    id: g.id,
    label: g.label,
    nodeIds: graph.nodes.filter((n) => n.groupId === g.id).map((n) => n.id),
  }));

  const sections: FlowAccessibleOutlineSection[] = [];
  if (nodes.length > 0) {
    sections.push({
      title: 'Nodes',
      ordered: false,
      items: nodes.map((n) => n.accessibleLabel),
    });
  }
  if (edges.length > 0) {
    sections.push({
      title: 'Connections',
      ordered: true,
      items: edges.map((e) => e.label),
    });
  }
  if (groupItems.length > 0) {
    sections.push({
      title: 'Groups',
      ordered: false,
      items: groupItems.map((g) => `${g.label} (${g.nodeIds.length} nodes)`),
    });
  }

  const nodeWord = nodes.length === 1 ? '1 node' : `${nodes.length} nodes`;
  const edgeWord = edges.length === 1 ? '1 connection' : `${edges.length} connections`;
  const groupPart = groupItems.length > 0 ? `, ${groupItems.length} groups` : '';
  const summary = `Flow diagram (${directionText}) with ${nodeWord}, ${edgeWord}${groupPart}`;

  return {
    kind: 'flow',
    summary,
    nodes,
    edges,
    groups: groupItems,
    sections,
  };
}

export function buildFlowSvgDescription(
  graph: FlowAccessibleGraphInput,
  options: { direction?: FlowLayoutDirection; messages?: Partial<FlowMessages> } = {}
): string {
  const outline = buildFlowAccessibleOutline(graph, options);
  const previewParts: string[] = [outline.summary];
  if (outline.kind === 'flow') {
    const firstNodes = outline.nodes.slice(0, 6).map((n) => n.accessibleLabel);
    if (firstNodes.length > 0) {
      previewParts.push(`Nodes: ${firstNodes.join(' | ')}`);
    }
    const firstEdges = outline.edges.slice(0, 6).map((e) => e.label);
    if (firstEdges.length > 0) {
      previewParts.push(`Connections: ${firstEdges.join(' | ')}`);
    }
  } else {
    for (const sec of outline.sections.slice(0, 2)) {
      const sample = sec.items.slice(0, 6).join(' | ');
      if (sample) {
        previewParts.push(`${sec.title}: ${sample}`);
      }
    }
  }
  return previewParts.join('. ');
}
