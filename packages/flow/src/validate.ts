import { isValidFlowNodeIcon } from './icons.js';
import {
  VALID_FLOW_EDGE_LINE_STYLES,
  VALID_FLOW_EDGE_MARKERS,
  VALID_FLOW_EDGE_STROKE_WIDTHS,
  VALID_FLOW_NODE_SHAPES,
} from './shapes.js';
import type {
  FlowEdge,
  FlowGraphConfig,
  FlowNode,
  FlowPort,
  FlowPortCompatibilityResult,
  FlowValidationIssue,
  FlowValidationResult,
} from './types.js';

const NODE_SHAPE_SET = new Set<string>(VALID_FLOW_NODE_SHAPES);
const EDGE_LINE_STYLE_SET = new Set<string>(VALID_FLOW_EDGE_LINE_STYLES);
const EDGE_STROKE_WIDTH_SET = new Set<string>(VALID_FLOW_EDGE_STROKE_WIDTHS);
const EDGE_MARKER_SET = new Set<string>(VALID_FLOW_EDGE_MARKERS);
const ENTITY_KEY_SET = new Set<string>(['PK', 'FK', 'UK']);
const CLASS_VIS_SET = new Set<string>(['+', '-', '#', '~']);
const LAYOUT_MODE_SET = new Set<string>(['hierarchical', 'swimlane']);
const SEQ_PARTICIPANT_KIND_SET = new Set<string>(['participant', 'actor', 'database', 'queue', 'service']);
const SEQ_ARROW_STYLE_SET = new Set<string>(['sync', 'async', 'reply', 'replyAsync']);
const SEQ_FRAME_KIND_SET = new Set<string>(['alt', 'opt', 'loop', 'par', 'critical']);
const SEQ_NOTE_PLACEMENT_SET = new Set<string>(['left', 'right', 'over']);
const GIT_COMMIT_TYPE_SET = new Set<string>(['normal', 'reverse', 'highlight']);

const VALID_PORT_DIRECTION_SET = new Set<string>(['in', 'out']);
const VALID_DIRECTION_SET = new Set<string>(['LR', 'RL', 'TB', 'BT']);
const VALID_EDGE_ROUTING_SET = new Set<string>(['bezier', 'orthogonal', 'straight']);
const VALID_PORT_SIDE_SET = new Set<string>(['left', 'right', 'top', 'bottom']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function detectFlowCycles(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[]
): string[][] {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const outgoing = new Map<string, string[]>();
  for (const id of nodeIds) outgoing.set(id, []);
  for (const edge of edges) {
    if (!nodeIds.has(edge.sourceNodeId) || !nodeIds.has(edge.targetNodeId)) continue;
    outgoing.get(edge.sourceNodeId)?.push(edge.targetNodeId);
  }

  const state = new Map<string, number>();
  const path: string[] = [];
  const pathIndex = new Map<string, number>();
  const cycles: string[][] = [];

  for (const node of nodes) {
    if ((state.get(node.id) ?? 0) !== 0) continue;
    const frames: Array<{ id: string; nextIdx: number }> = [{ id: node.id, nextIdx: 0 }];
    state.set(node.id, 1);
    pathIndex.set(node.id, path.length);
    path.push(node.id);

    while (frames.length > 0) {
      const frame = frames[frames.length - 1]!;
      const neighbors = outgoing.get(frame.id) ?? [];
      if (frame.nextIdx < neighbors.length) {
        const next = neighbors[frame.nextIdx++]!;
        const nextState = state.get(next) ?? 0;
        if (nextState === 1) {
          const idx = pathIndex.get(next);
          if (idx !== undefined) {
            cycles.push([...path.slice(idx), next]);
          }
        } else if (nextState === 0) {
          state.set(next, 1);
          pathIndex.set(next, path.length);
          path.push(next);
          frames.push({ id: next, nextIdx: 0 });
        }
      } else {
        frames.pop();
        path.pop();
        pathIndex.delete(frame.id);
        state.set(frame.id, 2);
      }
    }
  }
  return cycles;
}

function findPort(node: FlowNode, portId: string | undefined): FlowPort | undefined {
  if (!portId) return undefined;
  return node.ports?.find((p) => p.id === portId);
}

export function canConnectPorts(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  sourceNodeId: string,
  sourcePortId: string | undefined,
  targetNodeId: string,
  targetPortId: string | undefined,
  ignoreEdgeId?: string
): FlowPortCompatibilityResult {
  if (sourceNodeId === targetNodeId) {
    return { compatible: false, reason: 'Cannot connect a node to itself.' };
  }

  const sourceNode = nodes.find((n) => n.id === sourceNodeId);
  const targetNode = nodes.find((n) => n.id === targetNodeId);
  if (!sourceNode || !targetNode) {
    return { compatible: false, reason: 'Source or target node does not exist.' };
  }

  const sourcePort = findPort(sourceNode, sourcePortId);
  const targetPort = findPort(targetNode, targetPortId);

  if (sourcePortId && !sourcePort) {
    return { compatible: false, reason: `Unknown source port "${sourcePortId}".` };
  }
  if (targetPortId && !targetPort) {
    return { compatible: false, reason: `Unknown target port "${targetPortId}".` };
  }

  if (sourcePort && sourcePort.direction !== 'out') {
    return { compatible: false, reason: `Source port "${sourcePort.id}" must have direction "out".` };
  }
  if (targetPort && targetPort.direction !== 'in') {
    return { compatible: false, reason: `Target port "${targetPort.id}" must have direction "in".` };
  }

  if (sourcePort?.dataType && targetPort?.dataType && sourcePort.dataType !== targetPort.dataType) {
    return {
      compatible: false,
      reason: `Port dataType mismatch: "${sourcePort.dataType}" cannot connect to "${targetPort.dataType}".`,
    };
  }

  if (sourcePortId !== undefined || targetPortId !== undefined) {
    for (const edge of edges) {
      if (ignoreEdgeId && edge.id === ignoreEdgeId) continue;
      if (
        edge.sourceNodeId === sourceNodeId &&
        edge.targetNodeId === targetNodeId &&
        edge.sourcePortId === sourcePortId &&
        edge.targetPortId === targetPortId
      ) {
        return { compatible: false, reason: 'Duplicate connection between the same ports.' };
      }
    }
  }

  if (sourcePort?.maxConnections !== undefined) {
    const used = edges.filter(
      (e) => e.id !== ignoreEdgeId && e.sourceNodeId === sourceNodeId && e.sourcePortId === sourcePortId
    ).length;
    if (used >= sourcePort.maxConnections) {
      return { compatible: false, reason: `Source port "${sourcePort.id}" reached maxConnections (${sourcePort.maxConnections}).` };
    }
  }

  if (targetPort?.maxConnections !== undefined) {
    const used = edges.filter(
      (e) => e.id !== ignoreEdgeId && e.targetNodeId === targetNodeId && e.targetPortId === targetPortId
    ).length;
    if (used >= targetPort.maxConnections) {
      return { compatible: false, reason: `Target port "${targetPort.id}" reached maxConnections (${targetPort.maxConnections}).` };
    }
  }

  return { compatible: true };
}

export function validateFlowGraph(
  config: Pick<
    FlowGraphConfig,
    | 'id'
    | 'title'
    | 'direction'
    | 'diagramKind'
    | 'metadata'
    | 'viewport'
    | 'nodes'
    | 'edges'
    | 'groups'
    | 'layoutMode'
    | 'sequence'
    | 'gitGraph'
    | 'timeline'
    | 'journey'
    | 'packet'
    | 'quadrant'
    | 'timing'
  >
): FlowValidationResult {
  const issues: FlowValidationIssue[] = [];
  if (config.id !== undefined && typeof config.id !== 'string') {
    issues.push({ path: 'id', code: 'INVALID_FIELD', message: 'Flow id must be a string when provided.' });
  }
  if (config.title !== undefined && typeof config.title !== 'string') {
    issues.push({ path: 'title', code: 'INVALID_FIELD', message: 'Flow title must be a string when provided.' });
  }
  if (config.diagramKind !== undefined && typeof config.diagramKind !== 'string') {
    issues.push({ path: 'diagramKind', code: 'INVALID_FIELD', message: 'Flow diagramKind must be a string when provided.' });
  }
  if (config.metadata !== undefined && !isPlainObject(config.metadata)) {
    issues.push({ path: 'metadata', code: 'INVALID_FIELD', message: 'Flow metadata must be a plain object when provided.' });
  }
  if (config.viewport !== undefined) {
    const vp = config.viewport;
    if (
      !isPlainObject(vp) ||
      typeof vp.x !== 'number' ||
      !Number.isFinite(vp.x) ||
      typeof vp.y !== 'number' ||
      !Number.isFinite(vp.y) ||
      typeof vp.zoom !== 'number' ||
      !Number.isFinite(vp.zoom) ||
      vp.zoom <= 0
    ) {
      issues.push({
        path: 'viewport',
        code: 'INVALID_VIEWPORT',
        message: 'Flow viewport must specify finite x, y, and positive zoom numbers.',
      });
    }
  }
  if (config.direction !== undefined && !VALID_DIRECTION_SET.has(config.direction)) {
    issues.push({
      path: 'direction',
      code: 'INVALID_DIRECTION',
      message: `Unsupported direction "${String(config.direction)}".`,
    });
  }
  if (config.layoutMode !== undefined && !LAYOUT_MODE_SET.has(config.layoutMode)) {
    issues.push({
      path: 'layoutMode',
      code: 'INVALID_LAYOUT_MODE',
      message: `Unsupported layoutMode "${String(config.layoutMode)}".`,
    });
  }

  const specializedKeys = (
    ['sequence', 'gitGraph', 'timeline', 'journey', 'packet', 'quadrant', 'timing'] as const
  ).filter((key) => config[key] !== undefined);
  if (specializedKeys.length > 1) {
    for (let i = 1; i < specializedKeys.length; i++) {
      const extraKey = specializedKeys[i]!;
      issues.push({
        path: extraKey,
        code: 'CONFLICTING_DIAGRAM_PAYLOAD',
        message: `Conflicting diagram payload "${extraKey}": only one specialized diagram payload can be active alongside "${specializedKeys[0]}".`,
      });
    }
  }
  if (
    specializedKeys.length >= 1 &&
    ((Array.isArray(config.nodes) && config.nodes.length > 0) ||
      (Array.isArray(config.edges) && config.edges.length > 0) ||
      (Array.isArray(config.groups) && config.groups.length > 0))
  ) {
    const primaryKey = specializedKeys[0]!;
    issues.push({
      path: primaryKey,
      code: 'CONFLICTING_DIAGRAM_PAYLOAD',
      message: `Conflicting diagram payload "${primaryKey}": specialized diagram cannot be combined with non-empty nodes, edges, or groups.`,
    });
  }
  const groupIds = new Set<string>();

  if (config.groups !== undefined && !Array.isArray(config.groups)) {
    issues.push({
      path: 'groups',
      code: 'INVALID_GROUP',
      message: 'Groups must be an array.',
    });
  } else {
    for (let i = 0; i < (config.groups ?? []).length; i++) {
      const grp = config.groups?.[i];
      if (!isPlainObject(grp)) {
        issues.push({
          path: `groups[${i}]`,
          code: 'INVALID_GROUP',
          message: 'Group entry must be an object.',
        });
        continue;
      }
      if (typeof grp.id !== 'string' || !grp.id.trim()) {
        issues.push({ path: `groups[${i}].id`, code: 'MISSING_ID', message: 'Group id is required.' });
      } else if (groupIds.has(grp.id)) {
        issues.push({ path: `groups[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate group id "${grp.id}".` });
      } else {
        groupIds.add(grp.id);
      }
      if (typeof grp.label !== 'string') {
        issues.push({
          path: `groups[${i}].label`,
          code: 'INVALID_FIELD',
          message: 'Group label must be a string.',
        });
      }
      if (
        grp.variant !== undefined &&
        grp.variant !== 'default' &&
        grp.variant !== 'package' &&
        grp.variant !== 'composite'
      ) {
        issues.push({
          path: `groups[${i}].variant`,
          code: 'INVALID_GROUP',
          message: `Group "${String(grp.id ?? i)}" variant must be "default", "package", or "composite".`,
        });
      }
      if (grp.parentGroupId !== undefined && typeof grp.parentGroupId !== 'string') {
        issues.push({
          path: `groups[${i}].parentGroupId`,
          code: 'INVALID_GROUP',
          message: `Group "${String(grp.id ?? i)}" parentGroupId must be a string.`,
        });
      }
      if (grp.collapsed !== undefined && typeof grp.collapsed !== 'boolean') {
        issues.push({
          path: `groups[${i}].collapsed`,
          code: 'INVALID_GROUP',
          message: `Group "${String(grp.id ?? i)}" collapsed must be a boolean.`,
        });
      }
      if (grp.x !== undefined && (typeof grp.x !== 'number' || !Number.isFinite(grp.x))) {
        issues.push({
          path: `groups[${i}].x`,
          code: 'INVALID_COORDS',
          message: `Group "${String(grp.id ?? i)}" x must be a finite number.`,
        });
      }
      if (grp.y !== undefined && (typeof grp.y !== 'number' || !Number.isFinite(grp.y))) {
        issues.push({
          path: `groups[${i}].y`,
          code: 'INVALID_COORDS',
          message: `Group "${String(grp.id ?? i)}" y must be a finite number.`,
        });
      }
      if (grp.width !== undefined && (typeof grp.width !== 'number' || !Number.isFinite(grp.width) || grp.width <= 0)) {
        issues.push({
          path: `groups[${i}].width`,
          code: 'INVALID_SIZE',
          message: `Group "${String(grp.id ?? i)}" width must be positive.`,
        });
      }
      if (grp.height !== undefined && (typeof grp.height !== 'number' || !Number.isFinite(grp.height) || grp.height <= 0)) {
        issues.push({
          path: `groups[${i}].height`,
          code: 'INVALID_SIZE',
          message: `Group "${String(grp.id ?? i)}" height must be positive.`,
        });
      }
      if (grp.padding !== undefined && (typeof grp.padding !== 'number' || !Number.isFinite(grp.padding) || grp.padding < 0)) {
        issues.push({
          path: `groups[${i}].padding`,
          code: 'INVALID_SIZE',
          message: `Group "${String(grp.id ?? i)}" padding must be non-negative.`,
        });
      }
    }
    const parentByGroupId = new Map<string, string>();
    for (let i = 0; i < (config.groups ?? []).length; i++) {
      const grp = config.groups?.[i];
      if (!isPlainObject(grp) || typeof grp.parentGroupId !== 'string') continue;
      if (grp.parentGroupId === grp.id) {
        issues.push({
          path: `groups[${i}].parentGroupId`,
          code: 'GROUP_CYCLE',
          message: `Group "${String(grp.id)}" cannot reference itself as parentGroupId.`,
        });
      } else if (!groupIds.has(grp.parentGroupId)) {
        issues.push({
          path: `groups[${i}].parentGroupId`,
          code: 'MISSING_GROUP',
          message: `Group "${String(grp.id ?? i)}" references unknown parentGroupId "${grp.parentGroupId}".`,
        });
      } else if (typeof grp.id === 'string') {
        parentByGroupId.set(grp.id, grp.parentGroupId);
      }
    }
    for (let i = 0; i < (config.groups ?? []).length; i++) {
      const grp = config.groups?.[i];
      if (!isPlainObject(grp) || typeof grp.id !== 'string' || !parentByGroupId.has(grp.id)) continue;
      const seen = new Set<string>([grp.id]);
      let cur = parentByGroupId.get(grp.id);
      while (cur) {
        if (seen.has(cur)) {
          issues.push({
            path: `groups[${i}].parentGroupId`,
            code: 'GROUP_CYCLE',
            message: `Circular parentGroupId cycle detected involving group "${grp.id}".`,
          });
          break;
        }
        seen.add(cur);
        cur = parentByGroupId.get(cur);
      }
    }
  }

  const nodeIds = new Set<string>();
  const validNodes: FlowNode[] = [];
  if (!Array.isArray(config.nodes)) {
    issues.push({
      path: 'nodes',
      code: 'INVALID_NODE',
      message: 'Nodes must be an array.',
    });
  } else {
    for (let i = 0; i < config.nodes.length; i++) {
      const node = config.nodes[i];
      if (!isPlainObject(node)) {
        issues.push({
          path: `nodes[${i}]`,
          code: 'INVALID_NODE',
          message: 'Node entry must be an object.',
        });
        continue;
      }
      if (typeof node.id !== 'string' || !node.id.trim()) {
        issues.push({ path: `nodes[${i}].id`, code: 'MISSING_ID', message: 'Node id is required.' });
      } else if (nodeIds.has(node.id)) {
        issues.push({ path: `nodes[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate node id "${node.id}".` });
      } else {
        nodeIds.add(node.id);
      }

      if (typeof node.label !== 'string') {
        issues.push({
          path: `nodes[${i}].label`,
          code: 'INVALID_LABEL',
          message: `Node "${String(node.id ?? i)}" label must be a string.`,
        });
      }
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) {
        issues.push({ path: `nodes[${i}]`, code: 'INVALID_COORDS', message: `Node "${String(node.id ?? i)}" requires finite x and y coordinates.` });
      }
      if (node.width !== undefined && (!Number.isFinite(node.width) || node.width <= 0)) {
        issues.push({ path: `nodes[${i}].width`, code: 'INVALID_SIZE', message: `Node "${String(node.id ?? i)}" width must be positive.` });
      }
      if (node.height !== undefined && (!Number.isFinite(node.height) || node.height <= 0)) {
        issues.push({ path: `nodes[${i}].height`, code: 'INVALID_SIZE', message: `Node "${String(node.id ?? i)}" height must be positive.` });
      }
      if (node.groupId !== undefined && typeof node.groupId !== 'string') {
        issues.push({ path: `nodes[${i}].groupId`, code: 'INVALID_FIELD', message: `Node "${String(node.id ?? i)}" groupId must be a string.` });
      } else if (typeof node.groupId === 'string' && node.groupId && !groupIds.has(node.groupId)) {
        issues.push({ path: `nodes[${i}].groupId`, code: 'UNKNOWN_GROUP', message: `Node "${String(node.id ?? i)}" references unknown group "${node.groupId}".` });
      }
      if (node.shape !== undefined && !NODE_SHAPE_SET.has(node.shape)) {
        issues.push({ path: `nodes[${i}].shape`, code: 'INVALID_SHAPE', message: `Node "${String(node.id ?? i)}" has unsupported shape "${String(node.shape)}".` });
      }
      if (node.icon !== undefined && !isValidFlowNodeIcon(node.icon)) {
        issues.push({ path: `nodes[${i}].icon`, code: 'INVALID_ICON', message: `Node "${String(node.id ?? i)}" has unsupported icon "${String(node.icon)}".` });
      }
      if (node.fields !== undefined) {
        if (!Array.isArray(node.fields)) {
          issues.push({ path: `nodes[${i}].fields`, code: 'INVALID_FIELD', message: `Node "${String(node.id ?? i)}" fields must be an array.` });
        } else {
          for (let f = 0; f < node.fields.length; f++) {
            const field = node.fields[f];
            if (!isPlainObject(field) || typeof field.name !== 'string' || !field.name.trim()) {
              issues.push({ path: `nodes[${i}].fields[${f}].name`, code: 'INVALID_FIELD', message: `Field at index ${f} requires a non-empty name.` });
              continue;
            }
            if (field.type !== undefined && typeof field.type !== 'string') {
              issues.push({ path: `nodes[${i}].fields[${f}].type`, code: 'INVALID_FIELD', message: `Field "${field.name}" type must be a string.` });
            }
            if (field.key !== undefined && !ENTITY_KEY_SET.has(field.key)) {
              issues.push({ path: `nodes[${i}].fields[${f}].key`, code: 'INVALID_FIELD', message: `Field "${field.name}" key must be PK, FK, or UK.` });
            }
            if (field.nullable !== undefined && typeof field.nullable !== 'boolean') {
              issues.push({ path: `nodes[${i}].fields[${f}].nullable`, code: 'INVALID_FIELD', message: `Field "${field.name}" nullable must be a boolean.` });
            }
          }
        }
      }
      if (node.subtitle !== undefined && typeof node.subtitle !== 'string') {
        issues.push({ path: `nodes[${i}].subtitle`, code: 'INVALID_FIELD', message: `Node "${String(node.id ?? i)}" subtitle must be a string.` });
      }
      if (node.stereotype !== undefined && typeof node.stereotype !== 'string') {
        issues.push({ path: `nodes[${i}].stereotype`, code: 'INVALID_FIELD', message: `Node "${String(node.id ?? i)}" stereotype must be a string.` });
      }
      for (const memberKind of ['attributes', 'methods'] as const) {
        const members = node[memberKind];
        if (members === undefined) continue;
        if (!Array.isArray(members)) {
          issues.push({ path: `nodes[${i}].${memberKind}`, code: 'INVALID_MEMBER', message: `Node "${String(node.id ?? i)}" ${memberKind} must be an array.` });
          continue;
        }
        for (let m = 0; m < members.length; m++) {
          const mem = members[m];
          if (!isPlainObject(mem) || typeof mem.name !== 'string' || !mem.name.trim()) {
            issues.push({ path: `nodes[${i}].${memberKind}[${m}].name`, code: 'INVALID_MEMBER', message: `Member at index ${m} requires a non-empty name.` });
            continue;
          }
          if (mem.visibility !== undefined && !CLASS_VIS_SET.has(mem.visibility)) {
            issues.push({ path: `nodes[${i}].${memberKind}[${m}].visibility`, code: 'INVALID_MEMBER', message: `Member "${mem.name}" visibility must be +, -, #, or ~.` });
          }
          if (mem.type !== undefined && typeof mem.type !== 'string') {
            issues.push({ path: `nodes[${i}].${memberKind}[${m}].type`, code: 'INVALID_MEMBER', message: `Member "${mem.name}" type must be a string.` });
          }
          if (mem.params !== undefined && typeof mem.params !== 'string') {
            issues.push({ path: `nodes[${i}].${memberKind}[${m}].params`, code: 'INVALID_MEMBER', message: `Member "${mem.name}" params must be a string.` });
          }
          if (mem.static !== undefined && typeof mem.static !== 'boolean') {
            issues.push({ path: `nodes[${i}].${memberKind}[${m}].static`, code: 'INVALID_MEMBER', message: `Member "${mem.name}" static must be a boolean.` });
          }
        }
      }
      if (node.slots !== undefined) {
        if (!Array.isArray(node.slots)) {
          issues.push({ path: `nodes[${i}].slots`, code: 'INVALID_OBJECT_SLOT', message: `Node "${String(node.id ?? i)}" slots must be an array.` });
        } else {
          for (let s = 0; s < node.slots.length; s++) {
            const slot = node.slots[s];
            if (!isPlainObject(slot) || typeof slot.name !== 'string' || !slot.name.trim()) {
              issues.push({ path: `nodes[${i}].slots[${s}].name`, code: 'INVALID_OBJECT_SLOT', message: `Slot at index ${s} requires a non-empty name.` });
              continue;
            }
            if (typeof slot.value !== 'string') {
              issues.push({ path: `nodes[${i}].slots[${s}].value`, code: 'INVALID_OBJECT_SLOT', message: `Slot "${slot.name}" value must be a string.` });
            }
            if (slot.type !== undefined && typeof slot.type !== 'string') {
              issues.push({ path: `nodes[${i}].slots[${s}].type`, code: 'INVALID_OBJECT_SLOT', message: `Slot "${slot.name}" type must be a string.` });
            }
          }
        }
      }
      if (node.interactionLines !== undefined) {
        if (!Array.isArray(node.interactionLines)) {
          issues.push({ path: `nodes[${i}].interactionLines`, code: 'INVALID_FIELD', message: `Node "${String(node.id ?? i)}" interactionLines must be an array.` });
        } else {
          for (let li = 0; li < node.interactionLines.length; li++) {
            const line = node.interactionLines[li];
            if (typeof line !== 'string' || !line.trim()) {
              issues.push({
                path: `nodes[${i}].interactionLines[${li}]`,
                code: 'INVALID_FIELD',
                message: `Interaction frame line at index ${li} must be a non-empty string.`,
              });
            }
          }
        }
      }

      const portIds = new Set<string>();
      const validPorts: FlowPort[] = [];
      if (node.ports !== undefined && !Array.isArray(node.ports)) {
        issues.push({
          path: `nodes[${i}].ports`,
          code: 'INVALID_PORT',
          message: `Node "${String(node.id ?? i)}" ports must be an array.`,
        });
      } else {
        for (let j = 0; j < (node.ports ?? []).length; j++) {
          const port = node.ports?.[j];
          if (!isPlainObject(port)) {
            issues.push({
              path: `nodes[${i}].ports[${j}]`,
              code: 'INVALID_PORT',
              message: 'Port entry must be an object.',
            });
            continue;
          }
          if (typeof port.id !== 'string' || !port.id.trim()) {
            issues.push({ path: `nodes[${i}].ports[${j}].id`, code: 'MISSING_ID', message: 'Port id is required.' });
          } else if (portIds.has(port.id)) {
            issues.push({ path: `nodes[${i}].ports[${j}].id`, code: 'DUPLICATE_ID', message: `Duplicate port id "${port.id}" on node "${String(node.id ?? i)}".` });
          } else {
            portIds.add(port.id);
          }
          if (!VALID_PORT_DIRECTION_SET.has(port.direction)) {
            issues.push({
              path: `nodes[${i}].ports[${j}].direction`,
              code: 'INVALID_PORT',
              message: 'Port direction must be "in" or "out".',
            });
          }
          if (port.side !== undefined && !VALID_PORT_SIDE_SET.has(port.side)) {
            issues.push({
              path: `nodes[${i}].ports[${j}].side`,
              code: 'INVALID_PORT',
              message: `Port side "${String(port.side)}" must be left, right, top, or bottom.`,
            });
          }
          if (port.label !== undefined && typeof port.label !== 'string') {
            issues.push({
              path: `nodes[${i}].ports[${j}].label`,
              code: 'INVALID_PORT',
              message: 'Port label must be a string.',
            });
          }
          if (port.maxConnections !== undefined && (!Number.isInteger(port.maxConnections) || port.maxConnections < 1)) {
            issues.push({ path: `nodes[${i}].ports[${j}].maxConnections`, code: 'INVALID_CAPACITY', message: 'maxConnections must be an integer >= 1.' });
          }
          validPorts.push(port);
        }
      }
      if (typeof node.id === 'string' && node.id.trim()) {
        validNodes.push({ ...node, ports: node.ports !== undefined ? validPorts : undefined });
      }
    }
  }

  const edgeIds = new Set<string>();
  const validEdges: FlowEdge[] = [];
  const validEdgeEntries: Array<{ edge: FlowEdge; origIndex: number }> = [];
  if (!Array.isArray(config.edges)) {
    issues.push({
      path: 'edges',
      code: 'INVALID_EDGE',
      message: 'Edges must be an array.',
    });
  } else {
    for (let i = 0; i < config.edges.length; i++) {
      const edge = config.edges[i];
      if (!isPlainObject(edge)) {
        issues.push({
          path: `edges[${i}]`,
          code: 'INVALID_EDGE',
          message: 'Edge entry must be an object.',
        });
        continue;
      }
      if (typeof edge.id !== 'string' || !edge.id.trim()) {
        issues.push({ path: `edges[${i}].id`, code: 'MISSING_ID', message: 'Edge id is required.' });
      } else if (edgeIds.has(edge.id)) {
        issues.push({ path: `edges[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate edge id "${edge.id}".` });
      } else {
        edgeIds.add(edge.id);
      }

      if (typeof edge.sourceNodeId !== 'string' || !edge.sourceNodeId.trim()) {
        issues.push({ path: `edges[${i}].sourceNodeId`, code: 'INVALID_EDGE', message: 'Edge sourceNodeId must be a non-empty string.' });
      }
      if (typeof edge.targetNodeId !== 'string' || !edge.targetNodeId.trim()) {
        issues.push({ path: `edges[${i}].targetNodeId`, code: 'INVALID_EDGE', message: 'Edge targetNodeId must be a non-empty string.' });
      }
      if (edge.label !== undefined && typeof edge.label !== 'string') {
        issues.push({ path: `edges[${i}].label`, code: 'INVALID_EDGE', message: 'Edge label must be a string.' });
      }
      if (edge.sourceLabel !== undefined && typeof edge.sourceLabel !== 'string') {
        issues.push({ path: `edges[${i}].sourceLabel`, code: 'INVALID_EDGE', message: 'Edge sourceLabel must be a string.' });
      }
      if (edge.targetLabel !== undefined && typeof edge.targetLabel !== 'string') {
        issues.push({ path: `edges[${i}].targetLabel`, code: 'INVALID_EDGE', message: 'Edge targetLabel must be a string.' });
      }
      if (edge.waypoints !== undefined) {
        if (!Array.isArray(edge.waypoints)) {
          issues.push({ path: `edges[${i}].waypoints`, code: 'INVALID_WAYPOINT', message: `Edge "${String(edge.id ?? i)}" waypoints must be an array.` });
        } else {
          for (let w = 0; w < edge.waypoints.length; w++) {
            const wp = edge.waypoints[w];
            if (!isPlainObject(wp) || !Number.isFinite(wp.x) || !Number.isFinite(wp.y)) {
              issues.push({
                path: `edges[${i}].waypoints[${w}]`,
                code: 'INVALID_WAYPOINT',
                message: `Edge "${String(edge.id ?? i)}" waypoint ${w} requires finite x and y coordinates.`,
              });
            }
          }
        }
      }

      if (edge.routing !== undefined && !VALID_EDGE_ROUTING_SET.has(edge.routing)) {
        issues.push({ path: `edges[${i}].routing`, code: 'INVALID_EDGE_STYLE', message: `Edge "${String(edge.id ?? i)}" has unsupported routing "${String(edge.routing)}".` });
      }
      if (edge.lineStyle !== undefined && !EDGE_LINE_STYLE_SET.has(edge.lineStyle)) {
        issues.push({ path: `edges[${i}].lineStyle`, code: 'INVALID_EDGE_STYLE', message: `Edge "${String(edge.id ?? i)}" has unsupported lineStyle "${String(edge.lineStyle)}".` });
      }
      if (edge.strokeWidth !== undefined && !EDGE_STROKE_WIDTH_SET.has(edge.strokeWidth)) {
        issues.push({ path: `edges[${i}].strokeWidth`, code: 'INVALID_EDGE_STYLE', message: `Edge "${String(edge.id ?? i)}" has unsupported strokeWidth "${String(edge.strokeWidth)}".` });
      }
      if (edge.markerStart !== undefined && !EDGE_MARKER_SET.has(edge.markerStart)) {
        issues.push({ path: `edges[${i}].markerStart`, code: 'INVALID_EDGE_STYLE', message: `Edge "${String(edge.id ?? i)}" has unsupported markerStart "${String(edge.markerStart)}".` });
      }
      if (edge.markerEnd !== undefined && !EDGE_MARKER_SET.has(edge.markerEnd)) {
        issues.push({ path: `edges[${i}].markerEnd`, code: 'INVALID_EDGE_STYLE', message: `Edge "${String(edge.id ?? i)}" has unsupported markerEnd "${String(edge.markerEnd)}".` });
      }

      if (typeof edge.sourceNodeId === 'string' && typeof edge.targetNodeId === 'string') {
        validEdges.push(edge);
        validEdgeEntries.push({ edge, origIndex: i });
      }
    }

    const nodeById = new Map<string, FlowNode>();
    const portsByNodeId = new Map<string, Map<string, FlowPort>>();
    for (const n of validNodes) {
      nodeById.set(n.id, n);
      if (n.ports && n.ports.length > 0) {
        const pMap = new Map<string, FlowPort>();
        for (const p of n.ports) {
          pMap.set(p.id, p);
        }
        portsByNodeId.set(n.id, pMap);
      }
    }

    const portPairBuckets = new Map<string, FlowEdge[]>();
    const outPortBuckets = new Map<string, FlowEdge[]>();
    const inPortBuckets = new Map<string, FlowEdge[]>();
    for (const edge of validEdges) {
      if (edge.sourcePortId !== undefined || edge.targetPortId !== undefined) {
        const pairKey = `${edge.sourceNodeId}\0${edge.sourcePortId ?? ''}\0${edge.targetNodeId}\0${edge.targetPortId ?? ''}`;
        const list = portPairBuckets.get(pairKey);
        if (list) list.push(edge);
        else portPairBuckets.set(pairKey, [edge]);
      }
      if (edge.sourcePortId !== undefined) {
        const outKey = `${edge.sourceNodeId}\0${edge.sourcePortId}`;
        const list = outPortBuckets.get(outKey);
        if (list) list.push(edge);
        else outPortBuckets.set(outKey, [edge]);
      }
      if (edge.targetPortId !== undefined) {
        const inKey = `${edge.targetNodeId}\0${edge.targetPortId}`;
        const list = inPortBuckets.get(inKey);
        if (list) list.push(edge);
        else inPortBuckets.set(inKey, [edge]);
      }
    }

    for (const { edge, origIndex } of validEdgeEntries) {
      let reason: string | undefined;
      if (edge.sourceNodeId === edge.targetNodeId) {
        reason = 'Cannot connect a node to itself.';
      } else {
        const sourceNode = nodeById.get(edge.sourceNodeId);
        const targetNode = nodeById.get(edge.targetNodeId);
        if (!sourceNode || !targetNode) {
          reason = 'Source or target node does not exist.';
        } else {
          const sourcePort = edge.sourcePortId
            ? portsByNodeId.get(edge.sourceNodeId)?.get(edge.sourcePortId)
            : undefined;
          const targetPort = edge.targetPortId
            ? portsByNodeId.get(edge.targetNodeId)?.get(edge.targetPortId)
            : undefined;
          if (edge.sourcePortId && !sourcePort) {
            reason = `Unknown source port "${edge.sourcePortId}".`;
          } else if (edge.targetPortId && !targetPort) {
            reason = `Unknown target port "${edge.targetPortId}".`;
          } else if (sourcePort && sourcePort.direction !== 'out') {
            reason = `Source port "${sourcePort.id}" must have direction "out".`;
          } else if (targetPort && targetPort.direction !== 'in') {
            reason = `Target port "${targetPort.id}" must have direction "in".`;
          } else if (sourcePort?.dataType && targetPort?.dataType && sourcePort.dataType !== targetPort.dataType) {
            reason = `Port dataType mismatch: "${sourcePort.dataType}" cannot connect to "${targetPort.dataType}".`;
          } else {
            if (edge.sourcePortId !== undefined || edge.targetPortId !== undefined) {
              const pairKey = `${edge.sourceNodeId}\0${edge.sourcePortId ?? ''}\0${edge.targetNodeId}\0${edge.targetPortId ?? ''}`;
              const bucket = portPairBuckets.get(pairKey);
              if (bucket && bucket.some((other) => other.id !== edge.id)) {
                reason = 'Duplicate connection between the same ports.';
              }
            }
            if (!reason && sourcePort?.maxConnections !== undefined && edge.sourcePortId !== undefined) {
              const outKey = `${edge.sourceNodeId}\0${edge.sourcePortId}`;
              const bucket = outPortBuckets.get(outKey) ?? [];
              let used = 0;
              for (const other of bucket) {
                if (other.id !== edge.id) used += 1;
              }
              if (used >= sourcePort.maxConnections) {
                reason = `Source port "${sourcePort.id}" reached maxConnections (${sourcePort.maxConnections}).`;
              }
            }
            if (!reason && targetPort?.maxConnections !== undefined && edge.targetPortId !== undefined) {
              const inKey = `${edge.targetNodeId}\0${edge.targetPortId}`;
              const bucket = inPortBuckets.get(inKey) ?? [];
              let used = 0;
              for (const other of bucket) {
                if (other.id !== edge.id) used += 1;
              }
              if (used >= targetPort.maxConnections) {
                reason = `Target port "${targetPort.id}" reached maxConnections (${targetPort.maxConnections}).`;
              }
            }
          }
        }
      }
      if (reason !== undefined) {
        issues.push({
          path: `edges[${origIndex}]`,
          code: 'INCOMPATIBLE_CONNECTION',
          message: reason,
        });
      }
    }
  }

  if (config.sequence !== undefined) {
    const seq = config.sequence;
    if (!isPlainObject(seq) || !Array.isArray(seq.participants) || seq.participants.length === 0) {
      issues.push({
        path: 'sequence.participants',
        code: 'INVALID_SEQUENCE',
        message: 'Sequence diagram requires a non-empty participants array.',
      });
    } else {
      const pIds = new Set<string>();
      for (let i = 0; i < seq.participants.length; i++) {
        const p = seq.participants[i];
        if (!isPlainObject(p)) {
          issues.push({
            path: `sequence.participants[${i}]`,
            code: 'INVALID_SEQUENCE',
            message: 'Participant entry must be an object.',
          });
          continue;
        }
        if (typeof p.id !== 'string' || !p.id.trim()) {
          issues.push({ path: `sequence.participants[${i}].id`, code: 'INVALID_SEQUENCE', message: 'Participant id is required.' });
        } else if (pIds.has(p.id)) {
          issues.push({ path: `sequence.participants[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate participant id "${p.id}".` });
        } else {
          pIds.add(p.id);
        }
        if (typeof p.label !== 'string' || !p.label.trim()) {
          issues.push({ path: `sequence.participants[${i}].label`, code: 'INVALID_SEQUENCE', message: 'Participant label must be a non-empty string.' });
        }
        if (p.kind !== undefined && !SEQ_PARTICIPANT_KIND_SET.has(p.kind)) {
          issues.push({ path: `sequence.participants[${i}].kind`, code: 'INVALID_SEQUENCE', message: `Unsupported participant kind "${String(p.kind)}".` });
        }
      }
      if (!Array.isArray(seq.messages)) {
        issues.push({ path: 'sequence.messages', code: 'INVALID_SEQUENCE', message: 'Sequence diagram messages must be an array.' });
      } else {
        for (let i = 0; i < seq.messages.length; i++) {
          const m = seq.messages[i];
          if (!isPlainObject(m)) {
            issues.push({ path: `sequence.messages[${i}]`, code: 'INVALID_SEQUENCE', message: 'Sequence message must be an object.' });
            continue;
          }
          if (m.id !== undefined && (typeof m.id !== 'string' || !m.id.trim())) {
            issues.push({ path: `sequence.messages[${i}].id`, code: 'INVALID_SEQUENCE', message: 'Sequence message id must be a non-empty string.' });
          }
          if (typeof m.from !== 'string' || !pIds.has(m.from) || typeof m.to !== 'string' || !pIds.has(m.to)) {
            issues.push({ path: `sequence.messages[${i}]`, code: 'INVALID_SEQUENCE', message: 'Sequence message references unknown participant.' });
          }
          if (typeof m.label !== 'string') {
            issues.push({ path: `sequence.messages[${i}].label`, code: 'INVALID_SEQUENCE', message: 'Sequence message label must be a string.' });
          }
          if (m.style !== undefined && !SEQ_ARROW_STYLE_SET.has(m.style)) {
            issues.push({ path: `sequence.messages[${i}].style`, code: 'INVALID_SEQUENCE', message: `Unsupported message style "${String(m.style)}".` });
          }
        }
        if (seq.frames !== undefined && !Array.isArray(seq.frames)) {
          issues.push({ path: 'sequence.frames', code: 'INVALID_SEQUENCE', message: 'Sequence frames must be an array.' });
        } else {
          for (let i = 0; i < (seq.frames ?? []).length; i++) {
            const fr = seq.frames?.[i];
            if (!isPlainObject(fr)) {
              issues.push({ path: `sequence.frames[${i}]`, code: 'INVALID_SEQUENCE', message: 'Sequence frame must be an object.' });
              continue;
            }
            if (!SEQ_FRAME_KIND_SET.has(fr.kind)) {
              issues.push({ path: `sequence.frames[${i}].kind`, code: 'INVALID_SEQUENCE', message: 'Unsupported sequence frame kind.' });
              continue;
            }
            if (fr.label !== undefined && typeof fr.label !== 'string') {
              issues.push({ path: `sequence.frames[${i}].label`, code: 'INVALID_SEQUENCE', message: 'Sequence frame label must be a string.' });
            }
            if (!Number.isInteger(fr.startMessageIndex) || !Number.isInteger(fr.endMessageIndex) || fr.startMessageIndex > fr.endMessageIndex) {
              issues.push({ path: `sequence.frames[${i}]`, code: 'INVALID_SEQUENCE', message: 'Frame message index range is invalid.' });
            }
            if (fr.dividers !== undefined) {
              if (!Array.isArray(fr.dividers)) {
                issues.push({ path: `sequence.frames[${i}].dividers`, code: 'INVALID_SEQUENCE', message: 'Sequence frame dividers must be an array.' });
              } else {
                for (let d = 0; d < fr.dividers.length; d++) {
                  const div = fr.dividers[d];
                  if (!isPlainObject(div)) {
                    issues.push({ path: `sequence.frames[${i}].dividers[${d}]`, code: 'INVALID_SEQUENCE', message: 'Sequence frame divider must be an object.' });
                    continue;
                  }
                  if (!Number.isInteger(div.beforeMessageIndex)) {
                    issues.push({ path: `sequence.frames[${i}].dividers[${d}].beforeMessageIndex`, code: 'INVALID_SEQUENCE', message: 'Divider beforeMessageIndex must be an integer.' });
                  }
                  if (div.label !== undefined && typeof div.label !== 'string') {
                    issues.push({ path: `sequence.frames[${i}].dividers[${d}].label`, code: 'INVALID_SEQUENCE', message: 'Divider label must be a string.' });
                  }
                }
              }
            }
          }
        }
        if (seq.notes !== undefined && !Array.isArray(seq.notes)) {
          issues.push({ path: 'sequence.notes', code: 'INVALID_SEQUENCE', message: 'Sequence notes must be an array.' });
        } else {
          for (let i = 0; i < (seq.notes ?? []).length; i++) {
            const note = seq.notes?.[i];
            if (!isPlainObject(note) || !SEQ_NOTE_PLACEMENT_SET.has(note.placement) || !Array.isArray(note.participants) || note.participants.length === 0) {
              issues.push({ path: `sequence.notes[${i}]`, code: 'INVALID_SEQUENCE', message: 'Sequence note requires valid placement and participant.' });
              continue;
            }
            if (typeof note.text !== 'string') {
              issues.push({ path: `sequence.notes[${i}].text`, code: 'INVALID_SEQUENCE', message: 'Sequence note text must be a string.' });
            }
            if (!Number.isInteger(note.afterMessageIndex)) {
              issues.push({ path: `sequence.notes[${i}].afterMessageIndex`, code: 'INVALID_SEQUENCE', message: 'Sequence note afterMessageIndex must be an integer.' });
            }
            if (note.participants.some((pid) => typeof pid !== 'string' || !pIds.has(pid))) {
              issues.push({ path: `sequence.notes[${i}].participants`, code: 'INVALID_SEQUENCE', message: 'Sequence note references unknown participant.' });
            }
          }
        }
      }
    }
  }

  if (config.gitGraph !== undefined) {
    const gg = config.gitGraph;
    if (!gg || typeof gg !== 'object' || !Array.isArray(gg.branches) || gg.branches.length === 0) {
      issues.push({
        path: 'gitGraph.branches',
        code: 'INVALID_GIT_GRAPH',
        message: 'Git graph requires a non-empty branches array.',
      });
    } else {
      if (gg.orientation !== undefined && gg.orientation !== 'LR' && gg.orientation !== 'TB') {
        issues.push({
          path: 'gitGraph.orientation',
          code: 'INVALID_GIT_GRAPH',
          message: `Unsupported gitGraph orientation "${String(gg.orientation)}".`,
        });
      }
      const bNames = new Set<string>();
      for (let i = 0; i < gg.branches.length; i++) {
        const br = gg.branches[i];
        if (!br || typeof br.name !== 'string' || !br.name) {
          issues.push({ path: `gitGraph.branches[${i}].name`, code: 'INVALID_GIT_GRAPH', message: 'Branch name is required.' });
        } else if (bNames.has(br.name)) {
          issues.push({ path: `gitGraph.branches[${i}].name`, code: 'DUPLICATE_ID', message: `Duplicate branch name "${br.name}".` });
        } else {
          bNames.add(br.name);
        }
      }
      if (!Array.isArray(gg.commits)) {
        issues.push({ path: 'gitGraph.commits', code: 'INVALID_GIT_GRAPH', message: 'Git graph commits must be an array.' });
      } else {
        const cIds = new Set<string>();
        for (let i = 0; i < gg.commits.length; i++) {
          const c = gg.commits[i];
          if (!c || typeof c.id !== 'string' || !c.id) {
            issues.push({ path: `gitGraph.commits[${i}].id`, code: 'INVALID_GIT_GRAPH', message: 'Commit id is required.' });
          } else if (cIds.has(c.id)) {
            issues.push({ path: `gitGraph.commits[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate commit id "${c.id}".` });
          } else {
            cIds.add(c.id);
          }
          if (!c || !bNames.has(c.branch)) {
            issues.push({ path: `gitGraph.commits[${i}].branch`, code: 'INVALID_GIT_GRAPH', message: 'Commit references unknown branch.' });
          }
          if (c?.type !== undefined && !GIT_COMMIT_TYPE_SET.has(c.type)) {
            issues.push({ path: `gitGraph.commits[${i}].type`, code: 'INVALID_GIT_GRAPH', message: `Unsupported commit type "${String(c.type)}".` });
          }
          for (const pid of c?.parents ?? []) {
            if (!cIds.has(pid)) {
              issues.push({ path: `gitGraph.commits[${i}].parents`, code: 'INVALID_GIT_GRAPH', message: `Commit parent "${pid}" must precede commit "${c?.id ?? ''}".` });
            }
          }
          if (c?.cherryPickFrom && !cIds.has(c.cherryPickFrom)) {
            issues.push({ path: `gitGraph.commits[${i}].cherryPickFrom`, code: 'INVALID_GIT_GRAPH', message: `Cherry-pick source "${c.cherryPickFrom}" must precede commit "${c.id}".` });
          }
        }
      }
    }
  }

  if (config.timeline !== undefined) {
    const tl = config.timeline;
    if (!tl || typeof tl !== 'object' || !Array.isArray(tl.sections) || tl.sections.length === 0) {
      issues.push({
        path: 'timeline.sections',
        code: 'INVALID_TIMELINE',
        message: 'Timeline diagram requires a non-empty sections array.',
      });
    } else {
      const secIds = new Set<string>();
      const periodIds = new Set<string>();
      for (let i = 0; i < tl.sections.length; i++) {
        const sec = tl.sections[i];
        if (!sec || typeof sec.id !== 'string' || !sec.id || typeof sec.title !== 'string' || !sec.title) {
          issues.push({
            path: `timeline.sections[${i}]`,
            code: 'INVALID_TIMELINE',
            message: 'Timeline section requires non-empty id and title.',
          });
        } else if (secIds.has(sec.id)) {
          issues.push({ path: `timeline.sections[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate timeline section id "${sec.id}".` });
        } else {
          secIds.add(sec.id);
        }
        if (!sec || !Array.isArray(sec.periods) || sec.periods.length === 0) {
          issues.push({
            path: `timeline.sections[${i}].periods`,
            code: 'INVALID_TIMELINE',
            message: 'Timeline section must include at least one period.',
          });
          continue;
        }
        for (let p = 0; p < sec.periods.length; p++) {
          const period = sec.periods[p];
          if (!period || typeof period.id !== 'string' || !period.id || typeof period.label !== 'string' || !period.label) {
            issues.push({
              path: `timeline.sections[${i}].periods[${p}]`,
              code: 'INVALID_TIMELINE',
              message: 'Timeline period requires non-empty id and label.',
            });
          } else if (periodIds.has(period.id)) {
            issues.push({
              path: `timeline.sections[${i}].periods[${p}].id`,
              code: 'DUPLICATE_ID',
              message: `Duplicate timeline period id "${period.id}".`,
            });
          } else {
            periodIds.add(period.id);
          }
          if (!period || !Array.isArray(period.events)) {
            issues.push({
              path: `timeline.sections[${i}].periods[${p}].events`,
              code: 'INVALID_TIMELINE',
              message: 'Timeline period events must be an array.',
            });
          }
        }
      }
    }
  }

  if (config.journey !== undefined) {
    const jr = config.journey;
    if (!jr || typeof jr !== 'object' || !Array.isArray(jr.sections) || jr.sections.length === 0) {
      issues.push({
        path: 'journey.sections',
        code: 'INVALID_JOURNEY',
        message: 'Journey diagram requires a non-empty sections array.',
      });
    } else {
      const secIds = new Set<string>();
      const taskIds = new Set<string>();
      for (let i = 0; i < jr.sections.length; i++) {
        const sec = jr.sections[i];
        if (!sec || typeof sec.id !== 'string' || !sec.id || typeof sec.title !== 'string' || !sec.title) {
          issues.push({
            path: `journey.sections[${i}]`,
            code: 'INVALID_JOURNEY',
            message: 'Journey section requires non-empty id and title.',
          });
        } else if (secIds.has(sec.id)) {
          issues.push({ path: `journey.sections[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate journey section id "${sec.id}".` });
        } else {
          secIds.add(sec.id);
        }
        if (!sec || !Array.isArray(sec.tasks) || sec.tasks.length === 0) {
          issues.push({
            path: `journey.sections[${i}].tasks`,
            code: 'INVALID_JOURNEY',
            message: 'Journey section must include at least one task.',
          });
          continue;
        }
        for (let t = 0; t < sec.tasks.length; t++) {
          const task = sec.tasks[t];
          if (!task || typeof task.id !== 'string' || !task.id || typeof task.label !== 'string' || !task.label) {
            issues.push({
              path: `journey.sections[${i}].tasks[${t}]`,
              code: 'INVALID_JOURNEY',
              message: 'Journey task requires non-empty id and label.',
            });
          } else if (taskIds.has(task.id)) {
            issues.push({ path: `journey.sections[${i}].tasks[${t}].id`, code: 'DUPLICATE_ID', message: `Duplicate journey task id "${task.id}".` });
          } else {
            taskIds.add(task.id);
          }
          if (!task || !Number.isInteger(task.score) || task.score < 1 || task.score > 5) {
            issues.push({
              path: `journey.sections[${i}].tasks[${t}].score`,
              code: 'INVALID_JOURNEY',
              message: 'Journey task score must be an integer between 1 and 5.',
            });
          }
          if (!task || !Array.isArray(task.actors)) {
            issues.push({
              path: `journey.sections[${i}].tasks[${t}].actors`,
              code: 'INVALID_JOURNEY',
              message: 'Journey task actors must be an array.',
            });
          }
        }
      }
    }
  }

  if (config.packet !== undefined) {
    const pkt = config.packet;
    if (!pkt || typeof pkt !== 'object' || !Array.isArray(pkt.fields) || pkt.fields.length === 0) {
      issues.push({
        path: 'packet.fields',
        code: 'INVALID_PACKET',
        message: 'Packet diagram requires a non-empty fields array.',
      });
    } else {
      if (
        pkt.bitsPerRow !== undefined &&
        (!Number.isInteger(pkt.bitsPerRow) || pkt.bitsPerRow < 8 || pkt.bitsPerRow > 64)
      ) {
        issues.push({
          path: 'packet.bitsPerRow',
          code: 'INVALID_PACKET',
          message: 'Packet bitsPerRow must be an integer between 8 and 64.',
        });
      }
      const seenFieldIds = new Set<string>();
      const occupied: Array<{ id: string; startBit: number; endBit: number }> = [];
      for (let i = 0; i < pkt.fields.length; i++) {
        const field = pkt.fields[i];
        if (!field || typeof field.id !== 'string' || !field.id || typeof field.label !== 'string' || !field.label.trim()) {
          issues.push({
            path: `packet.fields[${i}]`,
            code: 'INVALID_PACKET',
            message: 'Packet field requires non-empty id and label.',
          });
          continue;
        }
        if (seenFieldIds.has(field.id)) {
          issues.push({
            path: `packet.fields[${i}].id`,
            code: 'DUPLICATE_ID',
            message: `Duplicate packet field id "${field.id}".`,
          });
        } else {
          seenFieldIds.add(field.id);
        }
        if (!Number.isInteger(field.startBit) || field.startBit < 0 || !Number.isInteger(field.endBit) || field.endBit < field.startBit) {
          issues.push({
            path: `packet.fields[${i}]`,
            code: 'INVALID_PACKET',
            message: `Packet field "${field.id}" requires integer bit bounds with 0 <= startBit <= endBit.`,
          });
          continue;
        }
        for (const prev of occupied) {
          if (field.startBit <= prev.endBit && field.endBit >= prev.startBit) {
            issues.push({
              path: `packet.fields[${i}]`,
              code: 'INVALID_PACKET',
              message: `Packet field "${field.id}" bits ${field.startBit}-${field.endBit} overlap "${prev.id}".`,
            });
            break;
          }
        }
        occupied.push({ id: field.id, startBit: field.startBit, endBit: field.endBit });
      }
    }
  }

  if (config.quadrant !== undefined) {
    const qd = config.quadrant;
    if (!qd || typeof qd !== 'object' || !Array.isArray(qd.quadrants) || qd.quadrants.length !== 4) {
      issues.push({
        path: 'quadrant.quadrants',
        code: 'INVALID_QUADRANT',
        message: 'Quadrant diagram requires exactly 4 quadrant labels.',
      });
    }
    if (!qd || !Array.isArray(qd.points)) {
      issues.push({
        path: 'quadrant.points',
        code: 'INVALID_QUADRANT',
        message: 'Quadrant diagram requires a points array.',
      });
    } else {
      const ptIds = new Set<string>();
      for (let i = 0; i < qd.points.length; i++) {
        const pt = qd.points[i];
        if (!pt || typeof pt.id !== 'string' || !pt.id || typeof pt.label !== 'string' || !pt.label.trim()) {
          issues.push({
            path: `quadrant.points[${i}]`,
            code: 'INVALID_QUADRANT',
            message: 'Quadrant point requires non-empty id and label.',
          });
          continue;
        }
        if (ptIds.has(pt.id)) {
          issues.push({
            path: `quadrant.points[${i}].id`,
            code: 'DUPLICATE_ID',
            message: `Duplicate quadrant point id "${pt.id}".`,
          });
        } else {
          ptIds.add(pt.id);
        }
        if (typeof pt.x !== 'number' || Number.isNaN(pt.x) || pt.x < 0 || pt.x > 1 || typeof pt.y !== 'number' || Number.isNaN(pt.y) || pt.y < 0 || pt.y > 1) {
          issues.push({
            path: `quadrant.points[${i}]`,
            code: 'INVALID_QUADRANT',
            message: `Quadrant point "${pt.id}" coordinates (x, y) must be between 0 and 1.`,
          });
        }
      }
    }
  }

  if (config.timing !== undefined) {
    const tm = config.timing;
    if (!tm || typeof tm !== 'object' || !Array.isArray(tm.lifelines) || tm.lifelines.length === 0) {
      issues.push({
        path: 'timing.lifelines',
        code: 'INVALID_TIMING',
        message: 'Timing diagram requires a non-empty lifelines array.',
      });
    } else {
      const lfIds = new Set<string>();
      const statesByLifeline = new Map<string, Set<string>>();
      for (let i = 0; i < tm.lifelines.length; i++) {
        const lf = tm.lifelines[i];
        if (!lf || typeof lf.id !== 'string' || !lf.id.trim() || typeof lf.label !== 'string' || !lf.label.trim()) {
          issues.push({ path: `timing.lifelines[${i}]`, code: 'INVALID_TIMING', message: 'Timing lifeline requires non-empty id and label.' });
          continue;
        }
        if (lfIds.has(lf.id)) {
          issues.push({ path: `timing.lifelines[${i}].id`, code: 'DUPLICATE_ID', message: `Duplicate timing lifeline id "${lf.id}".` });
        } else {
          lfIds.add(lf.id);
        }
        if (!Array.isArray(lf.states) || lf.states.length === 0) {
          issues.push({ path: `timing.lifelines[${i}].states`, code: 'INVALID_TIMING', message: `Timing lifeline "${lf.id}" requires at least one declared state.` });
          continue;
        }
        const stSet = new Set<string>(lf.states.filter((s): s is string => typeof s === 'string'));
        statesByLifeline.set(lf.id, stSet);
        if (!Array.isArray(lf.changes)) {
          issues.push({ path: `timing.lifelines[${i}].changes`, code: 'INVALID_TIMING', message: `Timing lifeline "${lf.id}" changes must be an array.` });
        } else {
          for (let c = 0; c < lf.changes.length; c++) {
            const ch = lf.changes[c];
            if (!ch || typeof ch.time !== 'number' || !Number.isFinite(ch.time) || typeof ch.state !== 'string' || !stSet.has(ch.state)) {
              issues.push({
                path: `timing.lifelines[${i}].changes[${c}]`,
                code: 'INVALID_TIMING',
                message: `Timing change on "${lf.id}" requires a finite time and declared state.`,
              });
            }
          }
        }
      }
      for (let i = 0; i < (tm.constraints ?? []).length; i++) {
        const c = tm.constraints?.[i];
        if (!c || typeof c.lifelineId !== 'string' || !lfIds.has(c.lifelineId)) {
          issues.push({ path: `timing.constraints[${i}]`, code: 'INVALID_TIMING', message: 'Timing constraint references unknown lifeline.' });
          continue;
        }
        if (typeof c.startTime !== 'number' || !Number.isFinite(c.startTime) || typeof c.endTime !== 'number' || !Number.isFinite(c.endTime) || c.endTime < c.startTime) {
          issues.push({ path: `timing.constraints[${i}]`, code: 'INVALID_TIMING', message: `Timing constraint "${c.id}" requires finite startTime <= endTime.` });
        }
      }
      for (let i = 0; i < (tm.messages ?? []).length; i++) {
        const m = tm.messages?.[i];
        if (!m || !lfIds.has(m.from) || !lfIds.has(m.to)) {
          issues.push({ path: `timing.messages[${i}]`, code: 'INVALID_TIMING', message: 'Timing message references unknown lifeline.' });
          continue;
        }
        if (typeof m.fromTime !== 'number' || !Number.isFinite(m.fromTime) || typeof m.toTime !== 'number' || !Number.isFinite(m.toTime)) {
          issues.push({ path: `timing.messages[${i}]`, code: 'INVALID_TIMING', message: 'Timing message requires finite timestamps.' });
        }
      }
    }
  }

  return { valid: issues.length === 0, issues };
}
