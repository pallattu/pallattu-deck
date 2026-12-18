import type { ChartHoverEvent, ChartRangeSelection, ChartViewport } from './types.js';

export interface ChartSyncTarget {
  setExternalCrosshair(event: ChartHoverEvent | null): void;
  setExternalRange?(selection: ChartRangeSelection | null): void;
  subscribeHover(listener: (event: ChartHoverEvent | null) => void): () => void;
  setViewport?(viewport: ChartViewport): void;
  subscribeViewport?(listener: (viewport: ChartViewport) => void): () => void;
  subscribeRange?(listener: (selection: ChartRangeSelection | null) => void): () => void;
}

export interface ResolvedRangeBand {
  x: number;
  width: number;
}

/**
 * Resolves the SVG/plot pixel `[x, width]` highlight band for a synchronized range selection
 * against the receiving chart's current plot geometry and data slice.
 */
export function resolveRangeBandBounds(
  selection: ChartRangeSelection | null,
  options: {
    plotW: number;
    datumCount: number;
    fullSliceStartIndex: number;
    findXByValue: (value: unknown) => number | null;
    getXBySliceIndex: (sliceIndex: number) => number | null;
    minBandWidth?: number;
  }
): ResolvedRangeBand | null {
  if (!selection || options.plotW <= 0) return null;
  const resolvePointX = (val: unknown, globalIndex: number): number | null => {
    const byVal = val !== undefined ? options.findXByValue(val) : null;
    if (byVal !== null && Number.isFinite(byVal)) return byVal;
    if (options.datumCount > 0 && Number.isFinite(globalIndex)) {
      const clampedSliceIdx = Math.max(
        0,
        Math.min(options.datumCount - 1, Math.round(globalIndex - options.fullSliceStartIndex))
      );
      const byIdx = options.getXBySliceIndex(clampedSliceIdx);
      if (byIdx !== null && Number.isFinite(byIdx)) return byIdx;
    }
    return null;
  };

  const startX = resolvePointX(selection.start, selection.startIndex);
  const endX = resolvePointX(selection.end, selection.endIndex);
  if (startX === null || endX === null) return null;

  let left = Math.max(0, Math.min(options.plotW, Math.min(startX, endX)));
  let right = Math.max(0, Math.min(options.plotW, Math.max(startX, endX)));
  const minW = Math.min(options.plotW, Math.max(1, options.minBandWidth ?? 6));
  if (right - left < minW) {
    const center = (left + right) / 2;
    left = Math.max(0, Math.min(options.plotW - minW, center - minW / 2));
    right = Math.min(options.plotW, left + minW);
  }
  return { x: left, width: Math.max(0, right - left) };
}

export interface ChartSyncOptions {
  syncHover?: boolean;
  syncViewport?: boolean;
  syncBrush?: boolean;
}

export interface ChartSyncController {
  attach(target: ChartSyncTarget, id?: string): () => void;
  detach(targetOrId: ChartSyncTarget | string): void;
  broadcastHover(sourceId: string | null, event: ChartHoverEvent | null): void;
  broadcastViewport(sourceId: string | null, viewport: ChartViewport): void;
  broadcastBrush(sourceId: string | null, selection: ChartRangeSelection | null): void;
  getMemberIds(): string[];
  clear(): void;
  destroy(): void;
}

interface AttachedMember {
  id: string;
  target: ChartSyncTarget;
  unsubs: Array<() => void>;
}

/**
 * Coordinates synchronized hover crosshairs, zoom/pan viewports, and optional
 * brush selections across sibling `@pallattu/charts` instances (SVG or canvas).
 */
export function createChartSync(options: ChartSyncOptions = {}): ChartSyncController {
  const syncHover = options.syncHover !== false;
  const syncViewport = options.syncViewport !== false;
  const syncBrush = Boolean(options.syncBrush);

  const members = new Map<string, AttachedMember>();
  const targetToId = new WeakMap<ChartSyncTarget, string>();
  let nextAutoId = 1;
  let syncing = false;
  let destroyed = false;

  const detachById = (id: string): void => {
    const existing = members.get(id);
    if (!existing) return;
    members.delete(id);
    targetToId.delete(existing.target);
    for (const unsub of existing.unsubs) {
      unsub();
    }
  };

  const broadcastHover = (sourceId: string | null, event: ChartHoverEvent | null): void => {
    if (destroyed || !syncHover || syncing) return;
    syncing = true;
    try {
      for (const member of members.values()) {
        if (sourceId !== null && member.id === sourceId) continue;
        member.target.setExternalCrosshair(event);
      }
    } finally {
      syncing = false;
    }
  };

  const broadcastViewport = (sourceId: string | null, viewport: ChartViewport): void => {
    if (destroyed || !syncViewport || syncing) return;
    syncing = true;
    try {
      for (const member of members.values()) {
        if (sourceId !== null && member.id === sourceId) continue;
        member.target.setViewport?.(viewport);
      }
    } finally {
      syncing = false;
    }
  };

  const broadcastBrush = (
    sourceId: string | null,
    selection: ChartRangeSelection | null
  ): void => {
    if (destroyed || !syncBrush || syncing) return;
    syncing = true;
    try {
      const fallbackHover: ChartHoverEvent | null = selection
        ? {
            xValue: selection.start,
            index: selection.startIndex,
            fraction: 0.5,
          }
        : null;
      for (const member of members.values()) {
        if (sourceId !== null && member.id === sourceId) continue;
        if (typeof member.target.setExternalRange === 'function') {
          member.target.setExternalRange(selection);
        } else {
          member.target.setExternalCrosshair(fallbackHover);
        }
      }
    } finally {
      syncing = false;
    }
  };

  const attach = (target: ChartSyncTarget, id?: string): (() => void) => {
    if (destroyed) return () => {};
    const prevId = targetToId.get(target);
    if (prevId) detachById(prevId);

    const resolvedId = id && id.trim() !== '' ? id.trim() : `chart-sync-${nextAutoId++}`;
    if (members.has(resolvedId)) {
      detachById(resolvedId);
    }

    const unsubs: Array<() => void> = [];
    if (syncHover) {
      unsubs.push(target.subscribeHover((ev) => broadcastHover(resolvedId, ev)));
    }
    if (syncViewport && target.subscribeViewport) {
      unsubs.push(target.subscribeViewport((vp) => broadcastViewport(resolvedId, vp)));
    }
    if (syncBrush && target.subscribeRange) {
      unsubs.push(target.subscribeRange((sel) => broadcastBrush(resolvedId, sel)));
    }

    members.set(resolvedId, { id: resolvedId, target, unsubs });
    targetToId.set(target, resolvedId);
    return () => detachById(resolvedId);
  };

  const detach = (targetOrId: ChartSyncTarget | string): void => {
    if (typeof targetOrId === 'string') {
      detachById(targetOrId);
      return;
    }
    const id = targetToId.get(targetOrId);
    if (id) detachById(id);
  };

  const clear = (): void => {
    for (const id of [...members.keys()]) {
      detachById(id);
    }
  };

  const destroy = (): void => {
    clear();
    destroyed = true;
  };

  return {
    attach,
    detach,
    broadcastHover,
    broadcastViewport,
    broadcastBrush,
    getMemberIds: () => [...members.keys()],
    clear,
    destroy,
  };
}
