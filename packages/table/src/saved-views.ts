import type { ResolvedTableMessages } from './messages.js';
import type { TableState } from './types.js';

export interface TableNamedView {
  name: string;
  state: TableState;
  isDefault?: boolean;
}

export interface TableViewStore {
  load(): TableNamedView[];
  save(views: TableNamedView[]): void | Promise<void>;
}

function cloneViewEntry(entry: TableNamedView): TableNamedView {
  return {
    name: entry.name,
    state: structuredClone(entry.state),
    ...(entry.isDefault ? { isDefault: true } : {}),
  };
}

export function createNamedView(
  entries: readonly TableNamedView[],
  requestedName: string,
  state: TableState,
  messages: Pick<ResolvedTableMessages, 'missingViewName' | 'duplicateViewName'>
): TableNamedView[] {
  const next = requestedName.trim();
  if (!next) throw new Error(messages.missingViewName);
  if (entries.some((entry) => entry.name === next)) {
    throw new Error(messages.duplicateViewName);
  }
  return [...entries.map(cloneViewEntry), { name: next, state: structuredClone(state) }];
}

export function renameNamedView(
  entries: readonly TableNamedView[],
  targetName: string,
  requestedName: string,
  messages: Pick<
    ResolvedTableMessages,
    'missingViewName' | 'duplicateViewName' | 'chooseViewToRename'
  >
): TableNamedView[] {
  const next = requestedName.trim();
  if (!next) throw new Error(messages.missingViewName);
  if (!entries.some((entry) => entry.name === targetName)) {
    throw new Error(messages.chooseViewToRename);
  }
  if (entries.some((entry) => entry.name === next)) {
    throw new Error(messages.duplicateViewName);
  }
  return entries.map((entry) =>
    entry.name === targetName ? { ...cloneViewEntry(entry), name: next } : cloneViewEntry(entry)
  );
}

export function overwriteNamedView(
  entries: readonly TableNamedView[],
  targetName: string,
  nextState: TableState,
  messages: Pick<ResolvedTableMessages, 'chooseViewToOverwrite'>
): TableNamedView[] {
  if (!entries.some((entry) => entry.name === targetName)) {
    throw new Error(messages.chooseViewToOverwrite);
  }
  return entries.map((entry) =>
    entry.name === targetName
      ? {
          name: entry.name,
          state: structuredClone(nextState),
          ...(entry.isDefault ? { isDefault: true } : {}),
        }
      : cloneViewEntry(entry)
  );
}

export function duplicateNamedView(
  entries: readonly TableNamedView[],
  targetName: string,
  requestedName: string,
  messages: Pick<
    ResolvedTableMessages,
    'chooseViewToDuplicate' | 'duplicateViewName'
  >
): { entries: TableNamedView[]; createdName: string } {
  const source = entries.find((entry) => entry.name === targetName);
  if (!source) {
    throw new Error(messages.chooseViewToDuplicate);
  }
  const trimmed = requestedName.trim();
  let candidateName: string;
  if (trimmed.length > 0 && trimmed !== source.name) {
    if (entries.some((entry) => entry.name === trimmed)) {
      throw new Error(messages.duplicateViewName);
    }
    candidateName = trimmed;
  } else {
    let suffix = 1;
    let attempt = `${source.name} (Copy)`;
    while (entries.some((entry) => entry.name === attempt)) {
      suffix += 1;
      attempt = `${source.name} (Copy ${suffix})`;
    }
    candidateName = attempt;
  }

  const copy: TableNamedView = {
    name: candidateName,
    state: structuredClone(source.state),
  };
  return {
    entries: [...entries.map(cloneViewEntry), copy],
    createdName: candidateName,
  };
}

export function deleteNamedView(
  entries: readonly TableNamedView[],
  targetName: string,
  messages: Pick<ResolvedTableMessages, 'chooseViewToDelete'>
): { entries: TableNamedView[]; nextSelectedName: string } {
  const idx = entries.findIndex((entry) => entry.name === targetName);
  if (idx === -1) {
    throw new Error(messages.chooseViewToDelete);
  }
  const remaining = entries.filter((_, i) => i !== idx).map(cloneViewEntry);
  const nextSelected = remaining[idx]?.name ?? remaining[idx - 1]?.name ?? '';
  return {
    entries: remaining,
    nextSelectedName: nextSelected,
  };
}

export function setDefaultNamedView(
  entries: readonly TableNamedView[],
  targetName: string,
  messages: Pick<ResolvedTableMessages, 'chooseViewToSetDefault'>
): TableNamedView[] {
  if (!entries.some((entry) => entry.name === targetName)) {
    throw new Error(messages.chooseViewToSetDefault);
  }
  return entries.map((entry) => {
    const copy = cloneViewEntry(entry);
    if (copy.name === targetName) copy.isDefault = true;
    else delete copy.isDefault;
    return copy;
  });
}

export function resolveDefaultNamedView(entries: readonly TableNamedView[]): TableNamedView | null {
  const found = entries.find((entry) => entry.isDefault === true);
  return found ? cloneViewEntry(found) : null;
}

/**
 * Strips references to removed columns from safe presentation/sort/filter fields
 * so stale views remain usable after schema cleanup while preserving filterExpression validation.
 */
export function sanitizeSavedViewColumns(
  state: TableState,
  availableColumnKeys: ReadonlySet<string>
): { state: TableState; removedFields: string[] } {
  const copy = structuredClone(state);
  const removed = new Set<string>();

  if (Array.isArray(copy.columnOrder)) {
    copy.columnOrder = copy.columnOrder.filter((key) => {
      if (availableColumnKeys.has(key)) return true;
      removed.add(key);
      return false;
    });
  }
  if (Array.isArray(copy.hiddenColumns)) {
    copy.hiddenColumns = copy.hiddenColumns.filter((key) => {
      if (availableColumnKeys.has(key)) return true;
      removed.add(key);
      return false;
    });
  }
  if (copy.columnWidths) {
    const nextWidths: Record<string, number> = {};
    for (const [k, v] of Object.entries(copy.columnWidths)) {
      if (availableColumnKeys.has(k)) nextWidths[k] = v;
      else removed.add(k);
    }
    copy.columnWidths = nextWidths;
  }
  if (copy.pinnedColumns) {
    const nextPins: Record<string, 'left' | 'right'> = {};
    for (const [k, v] of Object.entries(copy.pinnedColumns)) {
      if (availableColumnKeys.has(k)) nextPins[k] = v;
      else removed.add(k);
    }
    copy.pinnedColumns = nextPins;
  }
  if (Array.isArray(copy.sorts)) {
    copy.sorts = copy.sorts.filter((s) => {
      if (availableColumnKeys.has(s.key)) return true;
      removed.add(s.key);
      return false;
    });
  }
  if (copy.columnFilters) {
    const nextFilters: typeof copy.columnFilters = {};
    for (const [k, v] of Object.entries(copy.columnFilters)) {
      if (availableColumnKeys.has(k)) nextFilters[k] = v;
      else removed.add(k);
    }
    copy.columnFilters = nextFilters;
  }
  if (Array.isArray(copy.groupBy)) {
    const filtered = copy.groupBy.filter((k) => {
      if (availableColumnKeys.has(k)) return true;
      removed.add(k);
      return false;
    });
    copy.groupBy = filtered.length > 0 ? filtered : undefined;
  } else if (typeof copy.groupBy === 'string' && !availableColumnKeys.has(copy.groupBy)) {
    removed.add(copy.groupBy);
    copy.groupBy = undefined;
  }

  return {
    state: copy,
    removedFields: Array.from(removed),
  };
}
