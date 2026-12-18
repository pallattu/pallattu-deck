import {
  DEFAULT_FLOW_NODE_HEIGHT,
  DEFAULT_FLOW_NODE_WIDTH,
  resolveNodeSize,
} from './shapes.js';
import type {
  FlowEdge,
  FlowLayoutDirection,
  FlowNode,
  FlowPoint,
  FlowPortAnchor,
  FlowPortSide,
  FlowRoutedEdge,
} from './types.js';

export interface FlowObstacleRect {
  nodeId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlowRouteEdgeOptions {
  obstacles?: readonly FlowObstacleRect[];
  laneOffset?: number;
  laneSlot?: number;
  laneVector?: FlowPoint;
  clearance?: number;
}

function defaultSidesForDirection(direction: FlowLayoutDirection): {
  outSide: FlowPortSide;
  inSide: FlowPortSide;
} {
  if (direction === 'RL') return { outSide: 'left', inSide: 'right' };
  if (direction === 'TB') return { outSide: 'bottom', inSide: 'top' };
  if (direction === 'BT') return { outSide: 'top', inSide: 'bottom' };
  return { outSide: 'right', inSide: 'left' };
}

function oppositeSide(side: FlowPortSide): FlowPortSide {
  if (side === 'left') return 'right';
  if (side === 'right') return 'left';
  if (side === 'top') return 'bottom';
  return 'top';
}

function resolvePortSide(
  port: NonNullable<FlowNode['ports']>[number],
  fallbackSide: FlowPortSide,
  targetPortDirection: 'in' | 'out',
  direction?: FlowLayoutDirection
): FlowPortSide {
  if (port.side) return port.side;
  if (direction) {
    const sides = defaultSidesForDirection(direction);
    return port.direction === 'out' ? sides.outSide : sides.inSide;
  }
  return port.direction === targetPortDirection ? fallbackSide : oppositeSide(fallbackSide);
}

export function resolvePortAnchor(
  node: FlowNode,
  portId: string | undefined,
  fallbackSide: FlowPortSide,
  defaultWidth = DEFAULT_FLOW_NODE_WIDTH,
  defaultHeight = DEFAULT_FLOW_NODE_HEIGHT,
  direction?: FlowLayoutDirection
): FlowPortAnchor {
  const { width, height } = resolveNodeSize(node, defaultWidth, defaultHeight);
  const ports = node.ports ?? [];
  const targetPort = portId ? ports.find((p) => p.id === portId) : undefined;
  const side: FlowPortSide = targetPort
    ? resolvePortSide(targetPort, fallbackSide, targetPort.direction, direction)
    : fallbackSide;

  let slotIndex = 0;
  let slotCount = 1;
  if (targetPort) {
    const sameSidePorts = ports.filter(
      (p) => resolvePortSide(p, fallbackSide, targetPort.direction, direction) === side
    );
    const idx = sameSidePorts.findIndex((p) => p.id === targetPort.id);
    if (idx >= 0) {
      slotIndex = idx;
      slotCount = Math.max(1, sameSidePorts.length);
    }
  }

  const ratio = (slotIndex + 1) / (slotCount + 1);
  if (side === 'left') {
    return { nodeId: node.id, portId, side, x: node.x, y: node.y + height * ratio };
  }
  if (side === 'right') {
    return { nodeId: node.id, portId, side, x: node.x + width, y: node.y + height * ratio };
  }
  if (side === 'top') {
    return { nodeId: node.id, portId, side, x: node.x + width * ratio, y: node.y };
  }
  return { nodeId: node.id, portId, side, x: node.x + width * ratio, y: node.y + height };
}

function sideUnitVector(side: FlowPortSide): FlowPoint {
  if (side === 'left') return { x: -1, y: 0 };
  if (side === 'right') return { x: 1, y: 0 };
  if (side === 'top') return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}

function cubicPoint(p0: FlowPoint, c1: FlowPoint, c2: FlowPoint, p3: FlowPoint, t: number): FlowPoint {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p3.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p3.y,
  };
}

function endpointLabelPosition(anchor: FlowPortAnchor, distance = 22): FlowPoint {
  const v = sideUnitVector(anchor.side);
  const perpX = v.y !== 0 ? 12 : 0;
  const perpY = v.x !== 0 ? -12 : 0;
  return {
    x: anchor.x + v.x * distance + perpX,
    y: anchor.y + v.y * distance + perpY,
  };
}

export function computePolylineMidpoint(points: readonly FlowPoint[]): FlowPoint {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return { x: points[0]!.x, y: points[0]!.y };
  let total = 0;
  const lengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(len);
    total += len;
  }
  if (total <= 0.0001) {
    return { x: points[0]!.x, y: points[0]!.y };
  }
  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (acc + len >= half && len > 0) {
      const t = (half - acc) / len;
      const a = points[i]!;
      const b = points[i + 1]!;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      };
    }
    acc += len;
  }
  const last = points[points.length - 1]!;
  return { x: last.x, y: last.y };
}

interface Box2D {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function pointInsideBox(pt: FlowPoint, box: Box2D, eps = 0.25): boolean {
  return (
    pt.x > box.left + eps &&
    pt.x < box.right - eps &&
    pt.y > box.top + eps &&
    pt.y < box.bottom - eps
  );
}

function segmentIntersectsBox(a: FlowPoint, b: FlowPoint, box: Box2D, eps = 0.25): boolean {
  const left = box.left + eps;
  const right = box.right - eps;
  const top = box.top + eps;
  const bottom = box.bottom - eps;
  if (left >= right || top >= bottom) return false;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;

  const checks: Array<[number, number]> = [
    [-dx, a.x - left],
    [dx, right - a.x],
    [-dy, a.y - top],
    [dy, bottom - a.y],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q <= 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function pathHitsBoxes(points: readonly FlowPoint[], boxes: readonly Box2D[], startIdx = 1, endOffset = 1): boolean {
  if (boxes.length === 0 || points.length < 2) return false;
  const lastSegmentStart = points.length - 1 - endOffset;
  for (let i = startIdx; i < lastSegmentStart; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    for (const box of boxes) {
      if (segmentIntersectsBox(a, b, box)) return true;
    }
  }
  return false;
}

function dedupeSortedCoords(values: readonly number[]): number[] {
  const sorted = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    const prev = out[out.length - 1];
    if (prev === undefined || Math.abs(v - prev) > 0.5) {
      out.push(v);
    }
  }
  return out;
}

function findNearestCoordIndex(sorted: readonly number[], value: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const dist = Math.abs(sorted[i]! - value);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function simplifyOrthogonalPoints(points: readonly FlowPoint[]): FlowPoint[] {
  const out: FlowPoint[] = [];
  for (const pt of points) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.x - pt.x) < 0.25 && Math.abs(prev.y - pt.y) < 0.25) {
      continue;
    }
    out.push({ x: pt.x, y: pt.y });
    while (out.length >= 3) {
      const c = out[out.length - 1]!;
      const b = out[out.length - 2]!;
      const a = out[out.length - 3]!;
      const collinearX = Math.abs(a.x - b.x) < 0.25 && Math.abs(b.x - c.x) < 0.25;
      const collinearY = Math.abs(a.y - b.y) < 0.25 && Math.abs(b.y - c.y) < 0.25;
      if (collinearX || collinearY) {
        out.splice(out.length - 2, 1);
      } else {
        break;
      }
    }
  }
  return out;
}

function findOrthogonalPathAStar(
  pExit: FlowPoint,
  pEntry: FlowPoint,
  boxes: readonly Box2D[],
  clearance: number,
  laneOffset: number
): FlowPoint[] | null {
  const rawXs: number[] = [pExit.x, pEntry.x, (pExit.x + pEntry.x) / 2];
  const rawYs: number[] = [pExit.y, pEntry.y, (pExit.y + pEntry.y) / 2];
  if (laneOffset !== 0) {
    rawXs.push((pExit.x + pEntry.x) / 2 + laneOffset);
    rawYs.push((pExit.y + pEntry.y) / 2 + laneOffset, pExit.y + laneOffset, pEntry.y + laneOffset);
  }

  let minX = Math.min(pExit.x, pEntry.x);
  let maxX = Math.max(pExit.x, pEntry.x);
  let minY = Math.min(pExit.y, pEntry.y);
  let maxY = Math.max(pExit.y, pEntry.y);

  for (const box of boxes) {
    rawXs.push(box.left, box.right);
    rawYs.push(box.top, box.bottom);
    if (laneOffset !== 0) {
      rawXs.push(box.left - Math.abs(laneOffset), box.right + Math.abs(laneOffset));
      rawYs.push(box.top - Math.abs(laneOffset), box.bottom + Math.abs(laneOffset));
    }
    minX = Math.min(minX, box.left);
    maxX = Math.max(maxX, box.right);
    minY = Math.min(minY, box.top);
    maxY = Math.max(maxY, box.bottom);
  }

  const outerPad = Math.max(24, clearance + 16 + Math.abs(laneOffset));
  rawXs.push(minX - outerPad, maxX + outerPad);
  rawYs.push(minY - outerPad, maxY + outerPad);

  const xs = dedupeSortedCoords(rawXs);
  const ys = dedupeSortedCoords(rawYs);
  const nx = xs.length;
  const ny = ys.length;
  if (nx === 0 || ny === 0) return null;

  const startXi = findNearestCoordIndex(xs, pExit.x);
  const startYi = findNearestCoordIndex(ys, pExit.y);
  const goalXi = findNearestCoordIndex(xs, pEntry.x);
  const goalYi = findNearestCoordIndex(ys, pEntry.y);

  // dir: 0 = H, 1 = V, 2 = start
  const totalStates = nx * ny * 3;
  const gScore = new Float64Array(totalStates);
  gScore.fill(Infinity);
  const prevState = new Int32Array(totalStates);
  prevState.fill(-1);
  const closed = new Uint8Array(totalStates);

  const encode = (xi: number, yi: number, dir: number): number => (yi * nx + xi) * 3 + dir;
  const startKey = encode(startXi, startYi, 2);
  gScore[startKey] = 0;

  const open: Array<{ state: number; f: number }> = [
    { state: startKey, f: Math.abs(xs[goalXi]! - xs[startXi]!) + Math.abs(ys[goalYi]! - ys[startYi]!) },
  ];

  const bendPenalty = 24;
  let reachedState = -1;

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = open[0]!.f;
    for (let i = 1; i < open.length; i++) {
      if (open[i]!.f < bestF) {
        bestF = open[i]!.f;
        bestIdx = i;
      }
    }
    const current = open[bestIdx]!;
    open[bestIdx] = open[open.length - 1]!;
    open.pop();

    const state = current.state;
    if (closed[state]) continue;
    closed[state] = 1;

    const dir = state % 3;
    const cell = (state - dir) / 3;
    const xi = cell % nx;
    const yi = (cell - xi) / nx;

    if (xi === goalXi && yi === goalYi) {
      reachedState = state;
      break;
    }

    const cx = xs[xi]!;
    const cy = ys[yi]!;
    const curG = gScore[state]!;

    const neighbors: Array<{ nxi: number; nyi: number; ndir: number; stepLen: number }> = [];
    if (xi > 0) neighbors.push({ nxi: xi - 1, nyi: yi, ndir: 0, stepLen: cx - xs[xi - 1]! });
    if (xi + 1 < nx) neighbors.push({ nxi: xi + 1, nyi: yi, ndir: 0, stepLen: xs[xi + 1]! - cx });
    if (yi > 0) neighbors.push({ nxi: xi, nyi: yi - 1, ndir: 1, stepLen: cy - ys[yi - 1]! });
    if (yi + 1 < ny) neighbors.push({ nxi: xi, nyi: yi + 1, ndir: 1, stepLen: ys[yi + 1]! - cy });

    for (const nb of neighbors) {
      const nState = encode(nb.nxi, nb.nyi, nb.ndir);
      if (closed[nState]) continue;

      const ax = { x: cx, y: cy };
      const bx = { x: xs[nb.nxi]!, y: ys[nb.nyi]! };
      let blocked = false;
      for (const box of boxes) {
        if (segmentIntersectsBox(ax, bx, box)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const turnCost = dir !== 2 && dir !== nb.ndir ? bendPenalty : 0;
      const tentativeG = curG + nb.stepLen + turnCost;
      if (tentativeG < gScore[nState]!) {
        gScore[nState] = tentativeG;
        prevState[nState] = state;
        const h = Math.abs(xs[goalXi]! - bx.x) + Math.abs(ys[goalYi]! - bx.y);
        open.push({ state: nState, f: tentativeG + h });
      }
    }
  }

  if (reachedState < 0) return null;

  const rawPoints: FlowPoint[] = [];
  let trace = reachedState;
  while (trace >= 0) {
    const dir = trace % 3;
    const cell = (trace - dir) / 3;
    const xi = cell % nx;
    const yi = (cell - xi) / nx;
    rawPoints.push({ x: xs[xi]!, y: ys[yi]! });
    trace = prevState[trace]!;
  }
  rawPoints.reverse();
  return rawPoints;
}

function connectOrthogonalPair(
  a: FlowPoint,
  b: FlowPoint,
  boxes: readonly Box2D[],
  preferHorizontal: boolean
): FlowPoint[] {
  if (Math.abs(a.x - b.x) < 0.25 || Math.abs(a.y - b.y) < 0.25) {
    return [{ x: b.x, y: b.y }];
  }
  const elbowH: FlowPoint = { x: b.x, y: a.y };
  const elbowV: FlowPoint = { x: a.x, y: b.y };
  const hitsH = boxes.some(
    (box) => segmentIntersectsBox(a, elbowH, box) || segmentIntersectsBox(elbowH, b, box)
  );
  const hitsV = boxes.some(
    (box) => segmentIntersectsBox(a, elbowV, box) || segmentIntersectsBox(elbowV, b, box)
  );
  if (hitsH && !hitsV) return [elbowV, { x: b.x, y: b.y }];
  if (hitsV && !hitsH) return [elbowH, { x: b.x, y: b.y }];
  return preferHorizontal ? [elbowH, { x: b.x, y: b.y }] : [elbowV, { x: b.x, y: b.y }];
}

function buildSmoothCurveSvg(pts: readonly FlowPoint[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;
  if (pts.length === 2) return `M ${pts[0]!.x} ${pts[0]!.y} L ${pts[1]!.x} ${pts[1]!.y}`;
  const segments: string[] = [`M ${pts[0]!.x} ${pts[0]!.y}`];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    segments.push(`C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`);
  }
  return segments.join(' ');
}

export function routeFlowEdge(
  edge: FlowEdge,
  source: FlowPortAnchor,
  target: FlowPortAnchor,
  stubPx = 28,
  routeOptions: FlowRouteEdgeOptions = {}
): FlowRoutedEdge {
  const routing = edge.routing ?? 'bezier';
  const safeStub = Math.max(12, stubPx);
  const clearance = Math.max(4, routeOptions.clearance ?? 14);
  const laneOffset = routeOptions.laneOffset ?? 0;
  const sourceLabelPosition = edge.sourceLabel ? endpointLabelPosition(source) : undefined;
  const targetLabelPosition = edge.targetLabel ? endpointLabelPosition(target) : undefined;

  const waypoints = (edge.waypoints ?? []).filter(
    (wp) => Number.isFinite(wp.x) && Number.isFinite(wp.y)
  );

  const pStart: FlowPoint = { x: source.x, y: source.y };
  const pEnd: FlowPoint = { x: target.x, y: target.y };

  const dxRaw = pEnd.x - pStart.x;
  const dyRaw = pEnd.y - pStart.y;
  const pairLen = Math.hypot(dxRaw, dyRaw);
  const defaultNormal: FlowPoint =
    pairLen > 0.01 ? { x: -dyRaw / pairLen, y: dxRaw / pairLen } : { x: 0, y: 1 };
  const laneNormal = routeOptions.laneVector ?? defaultNormal;

  if (routing === 'straight') {
    if (waypoints.length > 0) {
      const points = [pStart, ...waypoints.map((w) => ({ x: w.x, y: w.y })), pEnd];
      const svgPath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      return {
        edgeId: edge.id,
        routing,
        source,
        target,
        points,
        svgPath,
        labelPosition: computePolylineMidpoint(points),
        sourceLabelPosition,
        targetLabelPosition,
      };
    }

    if (laneOffset !== 0) {
      const midPt: FlowPoint = {
        x: (pStart.x + pEnd.x) / 2 + laneNormal.x * laneOffset,
        y: (pStart.y + pEnd.y) / 2 + laneNormal.y * laneOffset,
      };
      const points = [pStart, midPt, pEnd];
      return {
        edgeId: edge.id,
        routing,
        source,
        target,
        points,
        svgPath: `M ${pStart.x} ${pStart.y} L ${midPt.x} ${midPt.y} L ${pEnd.x} ${pEnd.y}`,
        labelPosition: { x: midPt.x, y: midPt.y },
        sourceLabelPosition,
        targetLabelPosition,
      };
    }

    const points: FlowPoint[] = [pStart, pEnd];
    return {
      edgeId: edge.id,
      routing,
      source,
      target,
      points,
      svgPath: `M ${source.x} ${source.y} L ${target.x} ${target.y}`,
      labelPosition: { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 },
      sourceLabelPosition,
      targetLabelPosition,
    };
  }

  const sv = sideUnitVector(source.side);
  const tv = sideUnitVector(target.side);

  if (routing === 'bezier') {
    if (waypoints.length > 0) {
      const pts: FlowPoint[] = [pStart, ...waypoints.map((w) => ({ x: w.x, y: w.y })), pEnd];
      return {
        edgeId: edge.id,
        routing,
        source,
        target,
        points: pts,
        svgPath: buildSmoothCurveSvg(pts),
        labelPosition: computePolylineMidpoint(pts),
        sourceLabelPosition,
        targetLabelPosition,
      };
    }

    const dist = Math.hypot(target.x - source.x, target.y - source.y);
    const offset = Math.max(safeStub, Math.min(160, dist * 0.45));
    const laneScale = laneOffset * 1.6;
    const c1: FlowPoint = {
      x: source.x + sv.x * offset + laneNormal.x * laneScale,
      y: source.y + sv.y * offset + laneNormal.y * laneScale,
    };
    const c2: FlowPoint = {
      x: target.x + tv.x * offset + laneNormal.x * laneScale,
      y: target.y + tv.y * offset + laneNormal.y * laneScale,
    };

    return {
      edgeId: edge.id,
      routing,
      source,
      target,
      points: [pStart, c1, c2, pEnd],
      svgPath: `M ${pStart.x} ${pStart.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${pEnd.x} ${pEnd.y}`,
      labelPosition: cubicPoint(pStart, c1, c2, pEnd, 0.5),
      sourceLabelPosition,
      targetLabelPosition,
    };
  }

  // Orthogonal elbow routing (with obstacle avoidance, parallel separation, and manual bends)
  const pExit: FlowPoint = { x: source.x + sv.x * safeStub, y: source.y + sv.y * safeStub };
  const pEntry: FlowPoint = { x: target.x + tv.x * safeStub, y: target.y + tv.y * safeStub };

  const effectiveClearance = clearance + (routeOptions.laneSlot ?? 0) * 18;
  const obstacleBoxes: Box2D[] = [];
  for (const obs of routeOptions.obstacles ?? []) {
    const isEndpoint = obs.nodeId === edge.sourceNodeId || obs.nodeId === edge.targetNodeId;
    const pad = isEndpoint ? Math.min(4, safeStub * 0.25) : effectiveClearance;
    const box: Box2D = {
      left: obs.x - pad,
      top: obs.y - pad,
      right: obs.x + obs.width + pad,
      bottom: obs.y + obs.height + pad,
    };
    if (!pointInsideBox(pExit, box) && !pointInsideBox(pEntry, box)) {
      obstacleBoxes.push(box);
    }
  }

  const horizontalExit = sv.x !== 0;
  const horizontalEntry = tv.x !== 0;

  if (waypoints.length > 0) {
    const pts: FlowPoint[] = [pStart, pExit];
    let cur = pExit;
    let preferH = horizontalExit;
    const sequence = [...waypoints.map((w) => ({ x: w.x, y: w.y })), pEntry];
    for (let i = 0; i < sequence.length; i++) {
      const next = sequence[i]!;
      const segPts = connectOrthogonalPair(cur, next, obstacleBoxes, preferH);
      for (const sp of segPts) {
        pts.push(sp);
      }
      const prevPt = pts.length >= 2 ? pts[pts.length - 2]! : cur;
      const lastPt = pts[pts.length - 1]!;
      const arrivedVert = Math.abs(lastPt.x - prevPt.x) < 0.25 && Math.abs(lastPt.y - prevPt.y) >= 0.25;
      preferH = arrivedVert;
      cur = next;
    }
    pts.push(pEnd);
    const cleaned = simplifyOrthogonalPoints(pts);
    const svgPath = cleaned.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    return {
      edgeId: edge.id,
      routing,
      source,
      target,
      points: cleaned,
      svgPath,
      labelPosition: computePolylineMidpoint(cleaned),
      sourceLabelPosition,
      targetLabelPosition,
    };
  }

  const buildStandardElbow = (offsetPx: number): FlowPoint[] => {
    const pts: FlowPoint[] = [pStart, pExit];
    if (horizontalExit && horizontalEntry) {
      const forward = (sv.x > 0 && pExit.x <= pEntry.x) || (sv.x < 0 && pExit.x >= pEntry.x);
      if (forward) {
        if (offsetPx !== 0 && Math.abs(pExit.y - pEntry.y) < 12) {
          const corridorY = (pExit.y + pEntry.y) / 2 + offsetPx;
          pts.push({ x: pExit.x, y: corridorY }, { x: pEntry.x, y: corridorY });
        } else {
          const midX = (pExit.x + pEntry.x) / 2 + offsetPx;
          pts.push({ x: midX, y: pExit.y }, { x: midX, y: pEntry.y });
        }
      } else {
        const baseY = pExit.y === pEntry.y ? pExit.y - safeStub * 2 : (pExit.y + pEntry.y) / 2;
        const midY = baseY + offsetPx;
        pts.push({ x: pExit.x, y: midY }, { x: pEntry.x, y: midY });
      }
    } else if (!horizontalExit && !horizontalEntry) {
      const forward = (sv.y > 0 && pExit.y <= pEntry.y) || (sv.y < 0 && pExit.y >= pEntry.y);
      if (forward) {
        if (offsetPx !== 0 && Math.abs(pExit.x - pEntry.x) < 12) {
          const corridorX = (pExit.x + pEntry.x) / 2 + offsetPx;
          pts.push({ x: corridorX, y: pExit.y }, { x: corridorX, y: pEntry.y });
        } else {
          const midY = (pExit.y + pEntry.y) / 2 + offsetPx;
          pts.push({ x: pExit.x, y: midY }, { x: pEntry.x, y: midY });
        }
      } else {
        const baseX = pExit.x === pEntry.x ? pExit.x + safeStub * 2 : (pExit.x + pEntry.x) / 2;
        const midX = baseX + offsetPx;
        pts.push({ x: midX, y: pExit.y }, { x: midX, y: pEntry.y });
      }
    } else if (horizontalExit) {
      pts.push({ x: pEntry.x + offsetPx * 0.5, y: pExit.y + offsetPx * 0.5 });
      if (offsetPx !== 0) {
        pts.push({ x: pEntry.x, y: pExit.y + offsetPx * 0.5 });
      }
    } else {
      pts.push({ x: pExit.x + offsetPx * 0.5, y: pEntry.y + offsetPx * 0.5 });
      if (offsetPx !== 0) {
        pts.push({ x: pExit.x + offsetPx * 0.5, y: pEntry.y });
      }
    }
    pts.push(pEntry, pEnd);
    return pts;
  };

  let points = buildStandardElbow(laneOffset);
  if (pathHitsBoxes(points, obstacleBoxes)) {
    const aStar = findOrthogonalPathAStar(pExit, pEntry, obstacleBoxes, effectiveClearance, laneOffset);
    if (aStar && aStar.length >= 2) {
      points = simplifyOrthogonalPoints([pStart, ...aStar, pEnd]);
    }
  }

  const svgPath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  let labelPosition: FlowPoint;
  if (points.length === 6 && obstacleBoxes.length === 0 && laneOffset === 0) {
    const midIdx = Math.floor(points.length / 2);
    const prevPt = points[midIdx - 1] ?? pStart;
    const currPt = points[midIdx] ?? pEnd;
    labelPosition = { x: (prevPt.x + currPt.x) / 2, y: (prevPt.y + currPt.y) / 2 };
  } else {
    labelPosition = computePolylineMidpoint(points);
  }

  return {
    edgeId: edge.id,
    routing,
    source,
    target,
    points,
    svgPath,
    labelPosition,
    sourceLabelPosition,
    targetLabelPosition,
  };
}

export function routeAllFlowEdges(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  options: {
    direction?: FlowLayoutDirection;
    defaultWidth?: number;
    defaultHeight?: number;
    stubPx?: number;
  } = {}
): FlowRoutedEdge[] {
  const direction = options.direction ?? 'LR';
  const defaultWidth = options.defaultWidth ?? DEFAULT_FLOW_NODE_WIDTH;
  const defaultHeight = options.defaultHeight ?? DEFAULT_FLOW_NODE_HEIGHT;
  const { outSide, inSide } = defaultSidesForDirection(direction);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const obstacles: FlowObstacleRect[] = nodes.map((n) => {
    const size = resolveNodeSize(n, defaultWidth, defaultHeight);
    return {
      nodeId: n.id,
      x: n.x,
      y: n.y,
      width: size.width,
      height: size.height,
    };
  });

  const bucketMap = new Map<string, FlowEdge[]>();
  const edgePairKey = (edge: FlowEdge): string => {
    const pair =
      edge.sourceNodeId < edge.targetNodeId
        ? `${edge.sourceNodeId}\0${edge.targetNodeId}`
        : `${edge.targetNodeId}\0${edge.sourceNodeId}`;
    return `${pair}\0${edge.routing ?? 'bezier'}`;
  };
  for (const edge of edges) {
    const key = edgePairKey(edge);
    const list = bucketMap.get(key);
    if (list) list.push(edge);
    else bucketMap.set(key, [edge]);
  }

  const routed: FlowRoutedEdge[] = [];
  for (const edge of edges) {
    const srcNode = nodeMap.get(edge.sourceNodeId);
    const tgtNode = nodeMap.get(edge.targetNodeId);
    if (!srcNode || !tgtNode) continue;

    const bucket = bucketMap.get(edgePairKey(edge)) ?? [edge];
    let laneOffset = 0;
    let laneSlot = 0;
    let laneVector: FlowPoint | undefined;
    if (bucket.length > 1) {
      const idx = bucket.indexOf(edge);
      laneSlot = Math.max(0, idx);
      const slot = idx - (bucket.length - 1) / 2;
      laneOffset = slot * 24;

      const canonFirstId =
        edge.sourceNodeId < edge.targetNodeId ? edge.sourceNodeId : edge.targetNodeId;
      const canonSecondId =
        edge.sourceNodeId < edge.targetNodeId ? edge.targetNodeId : edge.sourceNodeId;
      const nA = nodeMap.get(canonFirstId);
      const nB = nodeMap.get(canonSecondId);
      if (nA && nB) {
        const sA = resolveNodeSize(nA, defaultWidth, defaultHeight);
        const sB = resolveNodeSize(nB, defaultWidth, defaultHeight);
        const dx = nB.x + sB.width / 2 - (nA.x + sA.width / 2);
        const dy = nB.y + sB.height / 2 - (nA.y + sA.height / 2);
        const len = Math.hypot(dx, dy);
        laneVector = len > 0.01 ? { x: -dy / len, y: dx / len } : { x: 0, y: 1 };
      }
    }

    const sourceAnchor = resolvePortAnchor(
      srcNode,
      edge.sourcePortId,
      outSide,
      defaultWidth,
      defaultHeight,
      direction
    );
    const targetAnchor = resolvePortAnchor(
      tgtNode,
      edge.targetPortId,
      inSide,
      defaultWidth,
      defaultHeight,
      direction
    );
    routed.push(
      routeFlowEdge(edge, sourceAnchor, targetAnchor, options.stubPx, {
        obstacles,
        laneOffset,
        laneSlot,
        laneVector,
      })
    );
  }
  return routed;
}
