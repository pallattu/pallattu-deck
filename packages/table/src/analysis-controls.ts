import type { ResolvedTableMessages } from './messages.js';
import {
  createNamedView,
  deleteNamedView,
  duplicateNamedView,
  overwriteNamedView,
  renameNamedView,
  resolveDefaultNamedView,
  sanitizeSavedViewColumns,
  setDefaultNamedView,
  type TableNamedView,
  type TableViewStore,
} from './saved-views.js';
import { normalizeRestoredTableState, validateTableState } from './state-validation.js';
import type { PallattuTable } from './table.js';
import type { TableFilterExpression, TableState } from './types.js';

export type { TableNamedView, TableViewStore };

function button(label: string, action: () => void, testAttr?: string): HTMLButtonElement {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  if (testAttr) control.setAttribute(testAttr, 'true');
  control.addEventListener('click', action);
  return control;
}

function select(label: string, choices: string[]): HTMLSelectElement {
  const control = document.createElement('select');
  control.setAttribute('aria-label', label);
  control.replaceChildren(...choices.map((choice) => new Option(choice, choice)));
  return control;
}

type ReadExpression = () => TableFilterExpression;

function groupEditor(fields: string[], initial: TableFilterExpression, messages: ResolvedTableMessages): {
  element: HTMLFieldSetElement;
  read: ReadExpression;
} {
  const element = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = messages.conditionGroup;
  const join = select(messages.matchConditions, []);
  join.append(new Option(messages.matchAll, 'All'), new Option(messages.matchAny, 'Any'));
  const content = document.createElement('div');
  const readers = new Map<HTMLElement, ReadExpression>();
  function append(node: HTMLElement, read: ReadExpression) {
    const remove = button(messages.removeCondition, () => {
      readers.delete(node);
      node.remove();
      addRule.focus();
    });
    node.append(remove);
    readers.set(node, read);
    content.append(node);
  }
  function add(expression: TableFilterExpression, focus = false) {
    if ('join' in expression) {
      const nested = groupEditor(fields, expression, messages);
      append(nested.element, nested.read);
      if (focus) nested.element.querySelector('select')?.focus();
      return;
    }
    const row = document.createElement('div');
    const field = select(messages.field, fields);
    field.value = expression.field;
    const op = select(messages.comparison, ['contains', 'equals', 'lt', 'gt', 'eq']);
    [messages.comparisonContains, messages.comparisonEquals, messages.comparisonLessThan,
      messages.comparisonGreaterThan, messages.comparisonNumericEquals].forEach((label, i) => {
      op.options[i]!.text = label;
    });
    op.value = expression.operator;
    const value = document.createElement('input');
    value.setAttribute('aria-label', messages.comparisonValue);
    value.value = String(expression.value);
    row.append(field, op, value);
    append(row, () => {
      if (!field.value || !value.value.trim()) throw new Error(messages.missingFilterFieldOrValue);
      if (op.value === 'contains' || op.value === 'equals') {
        return { field: field.value, operator: op.value, value: value.value };
      }
      const number = Number(value.value);
      if (!Number.isFinite(number)) throw new Error(messages.invalidFilterNumber);
      return { field: field.value, operator: op.value as 'lt' | 'gt' | 'eq', value: number };
    });
    if (focus) field.focus();
  }
  const emptyRule = (): TableFilterExpression => ({ field: fields[0] ?? '', operator: 'equals', value: '' });
  const addRule = button(messages.addCondition, () => add(emptyRule(), true));
  element.append(legend, join, content, addRule, button(messages.addGroup, () => add({ join: 'and', conditions: [emptyRule()] }, true)));
  join.value = 'join' in initial && initial.join === 'or' ? 'Any' : 'All';
  for (const entry of 'join' in initial ? initial.conditions : [initial]) add(entry);
  return {
    element,
    read() {
      if (!readers.size) throw new Error(messages.emptyFilter);
      return { join: join.value === 'Any' ? 'or' : 'and', conditions: Array.from(readers.values(), (read) => read()) };
    },
  };
}

/** Mount optional standalone controls. The host owns persistence and calls the returned cleanup on teardown. */
export function mountTableAnalysisControls(host: HTMLElement, table: PallattuTable, store: TableViewStore): () => void {
  const baseline = structuredClone(table.getState());
  const messages = table.getMessages();
  const panel = document.createElement('div');
  panel.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:.4rem';
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', messages.crossColumnFilter);
  dialog.style.cssText = 'max-height:80vh;max-width:90vw;color:var(--pd-text,CanvasText);background:var(--pd-surface,Canvas)';
  dialog.style.overflow = 'auto';
  const notice = document.createElement('span');
  notice.setAttribute('role', 'status');
  const edit = button(messages.editCrossColumnFilter, () => {
    const state = table.getState();
    const group = groupEditor(state.columnOrder, state.filterExpression ?? { join: 'and', conditions: [] }, messages);
    const error = document.createElement('div');
    error.setAttribute('role', 'alert');
    dialog.replaceChildren(group.element, error, button(messages.applyFilter, () => {
      try {
        table.setFilterExpression(group.read());
        dialog.close();
        notice.textContent = messages.filterApplied;
      } catch (err) {
        error.textContent = err instanceof Error ? err.message : String(err);
      }
    }), button(messages.clearFilter, () => {
      table.setFilterExpression(null);
      dialog.close();
      notice.textContent = messages.filterCleared;
    }), button(messages.cancel, () => dialog.close()));
    dialog.showModal();
  });

  const views = select(messages.savedViews, []);
  const name = document.createElement('input');
  name.placeholder = messages.viewName;
  name.setAttribute('aria-label', messages.viewName);

  let cachedEntries: TableNamedView[] = [];
  const cloneList = (entries: readonly TableNamedView[]): TableNamedView[] =>
    entries.map((entry) => ({
      name: entry.name,
      state: structuredClone(entry.state),
      ...(entry.isDefault ? { isDefault: true } : {}),
    }));

  const refresh = (entries: readonly TableNamedView[], selected: string) => {
    cachedEntries = cloneList(entries);
    views.replaceChildren(
      new Option(messages.chooseView, ''),
      ...cachedEntries.map((entry) => {
        const optionLabel = entry.isDefault
          ? `${entry.name} (${messages.defaultViewSuffix})`
          : entry.name;
        return new Option(optionLabel, entry.name);
      })
    );
    views.value = selected;
  };

  function restore(state: TableState) {
    const current = table.getState();
    const availableKeys = new Set<string>(current.columnOrder);
    const sanitized =
      state && typeof state === 'object' && !Array.isArray(state)
        ? sanitizeSavedViewColumns(state, availableKeys).state
        : state;
    const candidate =
      sanitized &&
      typeof sanitized === 'object' &&
      !Array.isArray(sanitized) &&
      sanitized.calculatedColumns === undefined &&
      baseline.calculatedColumns?.length
        ? { ...sanitized, calculatedColumns: baseline.calculatedColumns }
        : sanitized;
    if (typeof (table as Partial<PallattuTable>).restoreState === 'function') {
      const check = table.restoreState(candidate);
      if (!check.valid) {
        throw new Error(check.firstError ?? messages.unsupportedViewVersion);
      }
      return;
    }
    const currentCalculatedKeys = new Set(current.calculatedColumns?.map((column) => column.key));
    const check = validateTableState(candidate, {
      mode: 'restore',
      baseColumnKeys: current.columnOrder.filter((key) => !currentCalculatedKeys.has(key)),
      messages,
    });
    if (!check.valid) {
      throw new Error(check.firstError ?? messages.unsupportedViewVersion);
    }
    table.setState(normalizeRestoredTableState(candidate));
  }

  function run(action: () => void) {
    try {
      action();
    } catch (err) {
      notice.textContent = err instanceof Error ? err.message : String(err);
    }
  }

  function persistViews(
    updated: TableNamedView[],
    nextSelected: string,
    successNotice: string,
    onCommitted?: () => void
  ) {
    const previousEntries = cloneList(cachedEntries);
    const previousSelected = views.value;
    const previousName = name.value;
    try {
      const saveResult = store.save(cloneList(updated));
      if (saveResult && typeof (saveResult as Promise<void>).then === 'function') {
        void (saveResult as Promise<void>).then(
          () => {
            refresh(updated, nextSelected);
            notice.textContent = successNotice;
            onCommitted?.();
          },
          (err) => {
            refresh(previousEntries, previousSelected);
            name.value = previousName;
            notice.textContent = messages.viewSaveFailed(
              err instanceof Error ? err.message : String(err)
            );
          }
        );
        return;
      }
      refresh(updated, nextSelected);
      notice.textContent = successNotice;
      onCommitted?.();
    } catch (err) {
      refresh(previousEntries, previousSelected);
      name.value = previousName;
      notice.textContent = messages.viewSaveFailed(err instanceof Error ? err.message : String(err));
    }
  }

  const openBtn = button(messages.openView, () =>
    run(() => {
      const loaded = store.load();
      refresh(loaded, views.value);
      const selected = loaded.find((entry) => entry.name === views.value);
      if (!selected) throw new Error(messages.chooseViewToOpen);
      restore(selected.state);
      name.value = selected.name;
      notice.textContent = messages.viewOpened(selected.name);
    })
  );

  const saveBtn = button(messages.saveView, () =>
    run(() => {
      const entries = store.load();
      refresh(entries, views.value);
      const next = name.value.trim();
      const updated = createNamedView(entries, next, table.getState(), messages);
      persistViews(updated, next, messages.viewSaved(next));
    })
  );

  const overwriteBtn = button(
    messages.overwriteView,
    () =>
      run(() => {
        const entries = store.load();
        refresh(entries, views.value);
        const target = views.value;
        const updated = overwriteNamedView(entries, target, table.getState(), messages);
        persistViews(updated, target, messages.viewOverwritten(target));
      }),
    'data-pt-view-overwrite'
  );

  const renameBtn = button(messages.renameView, () =>
    run(() => {
      const entries = store.load();
      refresh(entries, views.value);
      const next = name.value.trim();
      const updated = renameNamedView(entries, views.value, next, messages);
      persistViews(updated, next, messages.viewRenamed(next));
    })
  );

  const duplicateBtn = button(
    messages.duplicateView,
    () =>
      run(() => {
        const entries = store.load();
        refresh(entries, views.value);
        const result = duplicateNamedView(entries, views.value, name.value, messages);
        persistViews(result.entries, result.createdName, messages.viewDuplicated(result.createdName), () => {
          name.value = result.createdName;
        });
      }),
    'data-pt-view-duplicate'
  );

  const deleteBtn = button(
    messages.deleteView,
    () =>
      run(() => {
        const entries = store.load();
        refresh(entries, views.value);
        const removedName = views.value;
        const result = deleteNamedView(entries, removedName, messages);
        persistViews(result.entries, result.nextSelectedName, messages.viewDeleted(removedName), () => {
          name.value = result.nextSelectedName;
          views.focus();
        });
      }),
    'data-pt-view-delete'
  );

  const setDefaultBtn = button(
    messages.setDefaultView,
    () =>
      run(() => {
        const entries = store.load();
        refresh(entries, views.value);
        const target = views.value;
        const updated = setDefaultNamedView(entries, target, messages);
        persistViews(updated, target, messages.viewSetDefault(target));
      }),
    'data-pt-view-set-default'
  );

  const resetBtn = button(messages.resetView, () =>
    run(() => {
      restore(baseline);
      views.value = '';
      name.value = '';
      notice.textContent = messages.viewReset;
    })
  );

  panel.append(
    edit,
    views,
    openBtn,
    name,
    saveBtn,
    overwriteBtn,
    renameBtn,
    duplicateBtn,
    deleteBtn,
    setDefaultBtn,
    resetBtn,
    notice,
    dialog
  );
  host.append(panel);

  run(() => {
    const initial = store.load();
    const defaultView = resolveDefaultNamedView(initial);
    refresh(initial, defaultView?.name ?? '');
    if (defaultView) {
      try {
        restore(defaultView.state);
        name.value = defaultView.name;
      } catch (err) {
        notice.textContent = err instanceof Error ? err.message : String(err);
      }
    }
  });

  return () => {
    if (dialog.open) dialog.close();
    panel.remove();
  };
}
