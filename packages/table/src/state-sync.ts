import { validateTableState, type TableStateValidationMode, type TableStateValidationResult } from './state-validation.js';
import type { TableState } from './types.js';

export type TableStateSyncScope =
  | 'sorts'
  | 'filters'
  | 'search'
  | 'columns'
  | 'selection'
  | 'grouping'
  | 'pivot'
  | 'calculatedColumns';

export const ALL_TABLE_SYNC_SCOPES: readonly TableStateSyncScope[] = [
  'sorts',
  'filters',
  'search',
  'columns',
  'selection',
  'grouping',
  'pivot',
  'calculatedColumns',
];

export interface TableStateSyncEnvelope {
  kind: 'pallattu-table-state';
  version: 1;
  originId: string;
  seq: number;
  timestamp: number;
  state: Partial<TableState>;
}

export interface TableStateSyncTransport {
  publish: (envelope: TableStateSyncEnvelope) => void;
  subscribe: (listener: (envelope: TableStateSyncEnvelope) => void) => () => void;
  destroy?: () => void;
}

export interface TableStateSyncTarget {
  getState: () => TableState;
  setState: (patch: Partial<TableState>) => void;
  validateState?: (state: unknown, mode?: TableStateValidationMode) => TableStateValidationResult;
  subscribeState?: (listener: (state: TableState) => void) => () => void;
}

export type TableSyncConflictPolicy = 'last-write-wins' | 'ignore-remote-when-dirty';

export interface TableStateSyncOptions {
  transport: TableStateSyncTransport;
  scopes?: TableStateSyncScope[];
  originId?: string;
  debounceMs?: number;
  syncInitial?: boolean;
  conflictPolicy?: TableSyncConflictPolicy;
  onSyncApplied?: (envelope: TableStateSyncEnvelope) => void;
}

export interface TableStateSyncController {
  pushNow: () => void;
  notifyLocalChange: () => void;
  pause: () => void;
  resume: () => void;
  isPaused: () => boolean;
  getOriginId: () => string;
  destroy: () => void;
}

/** Extracts only the requested sync scopes from a full TableState snapshot. */
export function extractScopedTableState(
  state: TableState,
  scopes: readonly TableStateSyncScope[] = ALL_TABLE_SYNC_SCOPES
): Partial<TableState> {
  const scopeSet = new Set(scopes);
  const patch: Partial<TableState> = {};

  if (scopeSet.has('sorts')) {
    patch.sorts = state.sorts.map((s) => ({ ...s }));
  }
  if (scopeSet.has('filters')) {
    patch.columnFilters = structuredClone(state.columnFilters);
    patch.filterExpression = state.filterExpression ? structuredClone(state.filterExpression) : null;
  }
  if (scopeSet.has('search')) {
    patch.searchQuery = state.searchQuery;
  }
  if (scopeSet.has('columns')) {
    patch.columnOrder = [...state.columnOrder];
    patch.columnWidths = { ...state.columnWidths };
    patch.hiddenColumns = [...state.hiddenColumns];
    patch.pinnedColumns = { ...state.pinnedColumns };
  }
  if (scopeSet.has('selection')) {
    patch.selectedRowKeys = [...state.selectedRowKeys];
    patch.selectionMode = state.selectionMode ?? 'explicit';
    patch.excludedRowKeys = state.excludedRowKeys ? [...state.excludedRowKeys] : [];
    patch.focusedRowKey = state.focusedRowKey;
  }
  if (scopeSet.has('grouping')) {
    patch.collapsedGroups = [...state.collapsedGroups];
    patch.expandedGroups = state.expandedGroups ? [...state.expandedGroups] : [];
    patch.groupBy = Array.isArray(state.groupBy) ? [...state.groupBy] : state.groupBy ? state.groupBy : [];
  }
  if (scopeSet.has('pivot')) {
    patch.pivot = state.pivot ? structuredClone(state.pivot) : null;
  }
  if (scopeSet.has('calculatedColumns')) {
    patch.calculatedColumns = state.calculatedColumns ? structuredClone(state.calculatedColumns) : [];
  }

  return patch;
}

const SCOPE_FIELDS: Record<TableStateSyncScope, ReadonlyArray<keyof TableState>> = {
  sorts: ['sorts'],
  filters: ['columnFilters', 'filterExpression'],
  search: ['searchQuery'],
  columns: ['columnOrder', 'columnWidths', 'hiddenColumns', 'pinnedColumns'],
  selection: ['selectedRowKeys', 'selectionMode', 'excludedRowKeys', 'focusedRowKey'],
  grouping: ['collapsedGroups', 'expandedGroups', 'groupBy'],
  pivot: ['pivot'],
  calculatedColumns: ['calculatedColumns'],
};

function filterPatchByScopes(
  patch: Partial<TableState>,
  scopes: readonly TableStateSyncScope[]
): Partial<TableState> {
  const allowed = new Set<keyof TableState>();
  for (const scope of scopes) {
    for (const field of SCOPE_FIELDS[scope]) allowed.add(field);
  }
  const next: Partial<TableState> = {};
  for (const field of allowed) {
    if (field in patch && patch[field] !== undefined) {
      (next as Record<string, unknown>)[field] = structuredClone(patch[field]);
    }
  }
  return next;
}

const memoryChannelRegistry = new Map<string, Set<(env: TableStateSyncEnvelope) => void>>();

/** Creates an in-memory pub/sub transport hub for syncing multiple tables in the same page or worker. */
export function createMemoryTableSyncHub(): TableStateSyncTransport {
  const listeners = new Set<(envelope: TableStateSyncEnvelope) => void>();
  return {
    publish(envelope) {
      for (const listener of listeners) {
        listener(envelope);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    destroy() {
      listeners.clear();
    },
  };
}

/** Creates a cross-tab BroadcastChannel transport (falling back to in-memory channel per name if unavailable). */
export function createBroadcastChannelTableTransport(channelName: string): TableStateSyncTransport {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(channelName);
    const listeners = new Set<(envelope: TableStateSyncEnvelope) => void>();
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data as Partial<TableStateSyncEnvelope> | null;
      if (!data || data.kind !== 'pallattu-table-state' || data.version !== 1) return;
      for (const listener of listeners) {
        listener(data as TableStateSyncEnvelope);
      }
    };
    channel.addEventListener('message', onMessage);
    return {
      publish(envelope) {
        channel.postMessage(envelope);
      },
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      destroy() {
        channel.removeEventListener('message', onMessage);
        listeners.clear();
        channel.close();
      },
    };
  }

  let channelListeners = memoryChannelRegistry.get(channelName);
  if (!channelListeners) {
    channelListeners = new Set();
    memoryChannelRegistry.set(channelName, channelListeners);
  }
  const localSubs = new Set<(envelope: TableStateSyncEnvelope) => void>();
  return {
    publish(envelope) {
      for (const fn of channelListeners!) {
        fn(envelope);
      }
    },
    subscribe(listener) {
      channelListeners!.add(listener);
      localSubs.add(listener);
      return () => {
        channelListeners!.delete(listener);
        localSubs.delete(listener);
      };
    },
    destroy() {
      for (const fn of localSubs) {
        channelListeners!.delete(fn);
      }
      localSubs.clear();
    },
  };
}

/**
 * Connects a PallattuTable instance to a multi-view/collaborative state sync transport.
 * Enforces receiver scopes, per-origin monotonic sequence numbers (ignoring duplicates and
 * out-of-order stale messages), and cross-origin last-writer ordering by envelope timestamp.
 */
export function createTableStateSync(
  table: TableStateSyncTarget,
  options: TableStateSyncOptions
): TableStateSyncController {
  const originId =
    options.originId ?? `tbl-${Math.random().toString(36).slice(2, 10)}`;
  const scopes = options.scopes ?? ALL_TABLE_SYNC_SCOPES;
  const debounceMs = Math.max(0, options.debounceMs ?? 0);
  const conflictPolicy = options.conflictPolicy ?? 'last-write-wins';

  let paused = false;
  let applyingRemote = false;
  let seq = 0;
  let lastPublishedSig = '';
  let localDirty = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const lastAcceptedSeqByOrigin = new Map<string, number>();
  let lastAcceptedTimestamp = 0;

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const publishCurrent = () => {
    clearTimer();
    if (paused || applyingRemote) return;
    const scoped = extractScopedTableState(table.getState(), scopes);
    const sig = JSON.stringify(scoped);
    if (sig === lastPublishedSig) {
      localDirty = false;
      return;
    }
    lastPublishedSig = sig;
    localDirty = false;
    seq += 1;
    const timestamp = Date.now();
    if (timestamp > lastAcceptedTimestamp) lastAcceptedTimestamp = timestamp;
    options.transport.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId,
      seq,
      timestamp,
      state: scoped,
    });
  };

  const schedulePublish = () => {
    if (paused || applyingRemote) return;
    const sig = JSON.stringify(extractScopedTableState(table.getState(), scopes));
    if (sig === lastPublishedSig) {
      localDirty = false;
      clearTimer();
      return;
    }
    localDirty = true;
    if (debounceMs <= 0) {
      publishCurrent();
      return;
    }
    clearTimer();
    timer = setTimeout(publishCurrent, debounceMs);
  };

  const unsubTable = table.subscribeState?.(() => {
    schedulePublish();
  });

  const unsubTransport = options.transport.subscribe((envelope) => {
    if (paused || envelope.originId === originId) return;
    if (envelope.kind !== 'pallattu-table-state' || envelope.version !== 1) return;
    if (conflictPolicy === 'ignore-remote-when-dirty' && localDirty) return;
    const filteredState = filterPatchByScopes(envelope.state, scopes);
    if (Object.keys(filteredState).length === 0) return;
    const schemaCheck = validateTableState(filteredState, { mode: 'patch' });
    if (!schemaCheck.valid) return;
    if (table.validateState && !table.validateState(filteredState, 'patch').valid) return;
    const prevOriginSeq = lastAcceptedSeqByOrigin.get(envelope.originId) ?? 0;
    if (envelope.seq <= prevOriginSeq) return;
    if (envelope.timestamp < lastAcceptedTimestamp) return;
    lastAcceptedSeqByOrigin.set(envelope.originId, envelope.seq);
    if (envelope.timestamp > lastAcceptedTimestamp) lastAcceptedTimestamp = envelope.timestamp;

    const mergedScoped = {
      ...extractScopedTableState(table.getState(), scopes),
      ...filteredState,
    };
    const nextSig = JSON.stringify(mergedScoped);
    if (nextSig === lastPublishedSig) return;

    applyingRemote = true;
    try {
      lastPublishedSig = nextSig;
      localDirty = false;
      table.setState(filteredState);
      lastPublishedSig = JSON.stringify(extractScopedTableState(table.getState(), scopes));
      options.onSyncApplied?.({ ...envelope, state: filteredState });
    } finally {
      applyingRemote = false;
    }
  });

  if (options.syncInitial) {
    publishCurrent();
  } else {
    lastPublishedSig = JSON.stringify(extractScopedTableState(table.getState(), scopes));
  }

  return {
    pushNow: publishCurrent,
    notifyLocalChange: schedulePublish,
    pause: () => {
      paused = true;
      clearTimer();
    },
    resume: () => {
      paused = false;
    },
    isPaused: () => paused,
    getOriginId: () => originId,
    destroy: () => {
      clearTimer();
      unsubTable?.();
      unsubTransport();
    },
  };
}
