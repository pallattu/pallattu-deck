import type {
  DeckMode,
  FilterControlConfig,
  FilterControlKind,
  FilterRule,
  RegisteredDataset,
} from '../core/types.js';

export interface FilterBarCallbacks {
  mode?: DeckMode;
  datasets?: RegisteredDataset[];
  getDistinctValues: (datasetId: string, field: string) => unknown[];
  onFilterChange: (controlId: string, rule: FilterRule | null) => void;
  onRemoveActiveFilter?: (rule: FilterRule) => void;
  onClearAllFilters?: () => void;
  onAddFilterControl?: (control: FilterControlConfig) => void;
  onRemoveFilterControl?: (controlId: string) => void;
}

export interface FilterValueOption {
  key: string;
  value: unknown;
  label: string;
}

let filterBarCounter = 0;

function filterValueTypeTag(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (value instanceof Date) return 'date';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/** Encodes a filter value into a type-preserving option identity key. */
export function encodeFilterOptionKey(value: unknown): string {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'number:NaN';
    if (Object.is(value, -0)) return 'number:-0';
    return `number:${String(value)}`;
  }
  if (typeof value === 'string') return `string:${value}`;
  if (typeof value === 'boolean') return `boolean:${String(value)}`;
  if (value === null) return 'null:';
  if (value === undefined) return 'undefined:';
  if (value instanceof Date) return `date:${value.toISOString()}`;
  return `json:${JSON.stringify(value)}`;
}

/**
 * Builds deduplicated typed filter options and disambiguates duplicate display labels
 * (for example numeric 1 vs string "1").
 */
export function buildFilterValueOptions(values: unknown[]): FilterValueOption[] {
  const seenKeys = new Set<string>();
  const items: Array<{ key: string; value: unknown; text: string }> = [];
  const labelCounts = new Map<string, number>();

  for (const value of values) {
    const key = encodeFilterOptionKey(value);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const text = value instanceof Date ? value.toISOString() : String(value);
    items.push({ key, value, text });
    labelCounts.set(text, (labelCounts.get(text) ?? 0) + 1);
  }

  return items.map((item) => ({
    key: item.key,
    value: item.value,
    label:
      (labelCounts.get(item.text) ?? 0) > 1
        ? `${item.text} (${filterValueTypeTag(item.value)})`
        : item.text,
  }));
}

function findElementByFocusKey(container: HTMLElement, key: string): HTMLElement | null {
  const nodes = container.querySelectorAll<HTMLElement>('[data-pd-filter-focus]');
  for (const node of nodes) {
    if (node.dataset.pdFilterFocus === key) return node;
  }
  return null;
}

export function renderFilterBar(
  container: HTMLElement,
  controls: FilterControlConfig[],
  activeFilters: FilterRule[],
  callbacks: FilterBarCallbacks
): void {
  if (!container.dataset.pdFilterBarUid) {
    container.dataset.pdFilterBarUid = `pd-fb-${++filterBarCounter}`;
  }
  const barUid = container.dataset.pdFilterBarUid;

  const openIds = new Set<string>();
  container
    .querySelectorAll<HTMLDetailsElement>('details.pd-multiselect[open]')
    .forEach((el) => {
      if (el.dataset.filterControlId) openIds.add(el.dataset.filterControlId);
    });

  const activeEl =
    typeof document !== 'undefined' && container.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
  const activeFocusKey = activeEl?.dataset.pdFilterFocus ?? null;
  let selectionStart: number | null = null;
  let selectionEnd: number | null = null;
  if (activeEl instanceof HTMLInputElement) {
    try {
      selectionStart = activeEl.selectionStart;
      selectionEnd = activeEl.selectionEnd;
    } catch {
      selectionStart = null;
      selectionEnd = null;
    }
  }

  container.innerHTML = '';

  const isEdit = callbacks.mode === 'edit' && (callbacks.datasets?.length ?? 0) > 0;

  if (controls.length === 0 && activeFilters.length === 0 && !isEdit) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';

  controls.forEach((control, controlIdx) => {
    const kind = control.kind ?? 'select';
    const labelText = control.label ?? control.field;
    const controlIdBase = `${barUid}-ctrl-${controlIdx}`;
    const labelId = `${controlIdBase}-label`;

    const group = document.createElement('div');
    group.className = 'pd-filter-control';

    const active = activeFilters.find((f) => f.id === control.id);

    if (kind === 'multiSelect') {
      const labelEl = document.createElement('span');
      labelEl.id = labelId;
      labelEl.className = 'pd-filter-control-label';
      labelEl.textContent = labelText;
      group.appendChild(labelEl);

      const details = document.createElement('details');
      details.className = 'pd-multiselect';
      details.dataset.filterControlId = control.id;
      if (openIds.has(control.id)) {
        details.open = true;
      }

      const selectedList: unknown[] =
        active && active.operator === 'in' && Array.isArray(active.value)
          ? active.value
          : [];
      const selectedKeys = new Set(selectedList.map((v) => encodeFilterOptionKey(v)));
      const options = buildFilterValueOptions(
        callbacks.getDistinctValues(control.datasetId, control.field)
      );
      const optionByKey = new Map(options.map((o) => [o.key, o]));

      const summaryText =
        selectedKeys.size === 0
          ? 'All'
          : selectedKeys.size === 1
            ? (() => {
                const onlyKey = [...selectedKeys][0]!;
                return optionByKey.get(onlyKey)?.label ?? String(selectedList[0]);
              })()
            : `${selectedKeys.size} selected`;

      const summary = document.createElement('summary');
      summary.className = 'pd-select pd-multiselect-trigger';
      summary.dataset.pdFilterFocus = `multiselect-summary:${control.id}`;
      summary.setAttribute('aria-label', `${labelText}: ${summaryText}`);
      summary.textContent = summaryText;

      const menu = document.createElement('div');
      menu.className = 'pd-multiselect-menu';
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', `${labelText} options`);

      for (const item of options) {
        const row = document.createElement('label');
        row.className = 'pd-multiselect-item';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = selectedKeys.has(item.key);
        chk.dataset.filterOptionKey = item.key;
        chk.dataset.pdFilterFocus = `multiselect-opt:${control.id}:${item.key}`;
        chk.addEventListener('change', () => {
          const nextSelectedKeys = new Set(selectedKeys);
          if (chk.checked) nextSelectedKeys.add(item.key);
          else nextSelectedKeys.delete(item.key);

          if (nextSelectedKeys.size === 0) {
            callbacks.onFilterChange(control.id, null);
          } else {
            const matchedValues = options
              .filter((o) => nextSelectedKeys.has(o.key))
              .map((o) => o.value);
            callbacks.onFilterChange(control.id, {
              id: control.id,
              datasetId: control.datasetId,
              field: control.field,
              operator: 'in',
              value: matchedValues,
            });
          }
        });

        const text = document.createElement('span');
        text.textContent = item.label;
        row.append(chk, text);
        menu.appendChild(row);
      }

      details.append(summary, menu);
      group.appendChild(details);
    } else if (kind === 'range') {
      const labelEl = document.createElement('span');
      labelEl.id = labelId;
      labelEl.className = 'pd-filter-control-label';
      labelEl.textContent = labelText;
      group.appendChild(labelEl);

      const wrap = document.createElement('div');
      wrap.className = 'pd-range-group';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-labelledby', labelId);

      let currentMin = '';
      let currentMax = '';
      if (active) {
        if (active.operator === 'between' && Array.isArray(active.value)) {
          currentMin = String(active.value[0] ?? '');
          currentMax = String(active.value[1] ?? '');
        } else if (active.operator === 'gte') {
          currentMin = String(active.value ?? '');
        } else if (active.operator === 'lte') {
          currentMax = String(active.value ?? '');
        }
      }

      const minInput = document.createElement('input');
      minInput.type = 'number';
      minInput.className = 'pd-input pd-range-input';
      minInput.placeholder = 'Min';
      minInput.value = currentMin;
      minInput.dataset.pdFilterFocus = `range-min:${control.id}`;
      minInput.setAttribute('aria-label', `${labelText} min`);

      const sep = document.createElement('span');
      sep.className = 'pd-range-sep';
      sep.textContent = '-';

      const maxInput = document.createElement('input');
      maxInput.type = 'number';
      maxInput.className = 'pd-input pd-range-input';
      maxInput.placeholder = 'Max';
      maxInput.value = currentMax;
      maxInput.dataset.pdFilterFocus = `range-max:${control.id}`;
      maxInput.setAttribute('aria-label', `${labelText} max`);

      const commitRange = () => {
        const minVal = minInput.value.trim() !== '' ? Number(minInput.value) : null;
        const maxVal = maxInput.value.trim() !== '' ? Number(maxInput.value) : null;
        if (minVal !== null && maxVal !== null) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'between',
            value: [minVal, maxVal],
          });
        } else if (minVal !== null) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'gte',
            value: minVal,
          });
        } else if (maxVal !== null) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'lte',
            value: maxVal,
          });
        } else {
          callbacks.onFilterChange(control.id, null);
        }
      };

      const onRangeKeyDown = (ev: KeyboardEvent, input: HTMLInputElement, committed: string) => {
        if ((ev.key === 'Tab' || ev.key === 'Enter') && input.value !== committed) {
          commitRange();
        }
      };

      minInput.addEventListener('keydown', (ev) => onRangeKeyDown(ev, minInput, currentMin));
      maxInput.addEventListener('keydown', (ev) => onRangeKeyDown(ev, maxInput, currentMax));
      minInput.addEventListener('change', commitRange);
      maxInput.addEventListener('change', commitRange);

      wrap.append(minInput, sep, maxInput);
      group.appendChild(wrap);
    } else if (kind === 'dateRange') {
      const labelEl = document.createElement('span');
      labelEl.id = labelId;
      labelEl.className = 'pd-filter-control-label';
      labelEl.textContent = labelText;
      group.appendChild(labelEl);

      const wrap = document.createElement('div');
      wrap.className = 'pd-range-group';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-labelledby', labelId);

      let currentFrom = '';
      let currentTo = '';
      if (active) {
        if (active.operator === 'between' && Array.isArray(active.value)) {
          currentFrom = String(active.value[0] ?? '');
          currentTo = String(active.value[1] ?? '');
        } else if (active.operator === 'gte') {
          currentFrom = String(active.value ?? '');
        } else if (active.operator === 'lte') {
          currentTo = String(active.value ?? '');
        }
      }

      const fromInput = document.createElement('input');
      fromInput.type = 'date';
      fromInput.className = 'pd-input pd-date-input';
      fromInput.value = currentFrom;
      fromInput.dataset.pdFilterFocus = `daterange-from:${control.id}`;
      fromInput.setAttribute('aria-label', `${labelText} from`);

      const sep = document.createElement('span');
      sep.className = 'pd-range-sep';
      sep.textContent = 'to';

      const toInput = document.createElement('input');
      toInput.type = 'date';
      toInput.className = 'pd-input pd-date-input';
      toInput.value = currentTo;
      toInput.dataset.pdFilterFocus = `daterange-to:${control.id}`;
      toInput.setAttribute('aria-label', `${labelText} to`);

      const commitDates = () => {
        const fromVal = fromInput.value.trim();
        const toVal = toInput.value.trim();
        if (fromVal && toVal) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'between',
            value: [fromVal, toVal],
          });
        } else if (fromVal) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'gte',
            value: fromVal,
          });
        } else if (toVal) {
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'lte',
            value: toVal,
          });
        } else {
          callbacks.onFilterChange(control.id, null);
        }
      };

      const onDateKeyDown = (ev: KeyboardEvent, input: HTMLInputElement, committed: string) => {
        if ((ev.key === 'Tab' || ev.key === 'Enter') && input.value !== committed) {
          commitDates();
        }
      };

      fromInput.addEventListener('keydown', (ev) => onDateKeyDown(ev, fromInput, currentFrom));
      toInput.addEventListener('keydown', (ev) => onDateKeyDown(ev, toInput, currentTo));
      fromInput.addEventListener('change', commitDates);
      toInput.addEventListener('change', commitDates);

      wrap.append(fromInput, sep, toInput);
      group.appendChild(wrap);
    } else {
      const selectId = `${controlIdBase}-select`;
      const labelEl = document.createElement('label');
      labelEl.className = 'pd-filter-control-label';
      labelEl.htmlFor = selectId;
      labelEl.textContent = labelText;
      group.appendChild(labelEl);

      const select = document.createElement('select');
      select.id = selectId;
      select.className = 'pd-select';
      select.dataset.filterControlId = control.id;
      select.dataset.pdFilterFocus = `select:${control.id}`;

      const allOption = document.createElement('option');
      allOption.value = '';
      allOption.textContent = 'All';
      select.appendChild(allOption);

      const activeKey =
        active && active.operator === 'eq' ? encodeFilterOptionKey(active.value) : '';
      const options = buildFilterValueOptions(
        callbacks.getDistinctValues(control.datasetId, control.field)
      );
      const optionByKey = new Map(options.map((o) => [o.key, o]));

      for (const item of options) {
        const opt = document.createElement('option');
        opt.value = item.key;
        opt.textContent = item.label;
        if (item.key === activeKey) {
          opt.selected = true;
        }
        select.appendChild(opt);
      }

      select.addEventListener('change', () => {
        if (select.value === '') {
          callbacks.onFilterChange(control.id, null);
        } else {
          const matchedOption = optionByKey.get(select.value);
          const matchedValue = matchedOption ? matchedOption.value : select.value;
          callbacks.onFilterChange(control.id, {
            id: control.id,
            datasetId: control.datasetId,
            field: control.field,
            operator: 'eq',
            value: matchedValue,
          });
        }
      });

      group.appendChild(select);
    }

    if (isEdit && callbacks.onRemoveFilterControl) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'pd-btn-mini';
      rmBtn.dataset.pdFilterFocus = `remove-control:${control.id}`;
      rmBtn.textContent = '×';
      rmBtn.setAttribute('aria-label', `Remove ${labelText} filter`);
      rmBtn.addEventListener('click', () => callbacks.onRemoveFilterControl?.(control.id));
      group.appendChild(rmBtn);
    }

    container.appendChild(group);
  });

  if (isEdit && callbacks.onAddFilterControl && callbacks.datasets && callbacks.datasets.length > 0) {
    const details = document.createElement('details');
    details.className = 'pd-multiselect pd-add-filter-details';

    const summary = document.createElement('summary');
    summary.className = 'pd-btn';
    summary.textContent = '+ Add Filter';
    summary.style.listStyle = 'none';
    summary.style.padding = '4px 10px';
    summary.style.fontSize = '12px';

    const menu = document.createElement('div');
    menu.className = 'pd-multiselect-menu';
    menu.style.minWidth = '210px';
    menu.style.gap = '6px';

    const dsSelect = document.createElement('select');
    dsSelect.className = 'pd-select';
    dsSelect.setAttribute('aria-label', 'Filter dataset');
    for (const ds of callbacks.datasets) {
      const opt = document.createElement('option');
      opt.value = ds.id;
      opt.textContent = ds.name;
      dsSelect.appendChild(opt);
    }

    const fieldSelect = document.createElement('select');
    fieldSelect.className = 'pd-select';
    fieldSelect.setAttribute('aria-label', 'Filter field');
    const populateFields = () => {
      fieldSelect.innerHTML = '';
      const ds = callbacks.datasets?.find((d) => d.id === dsSelect.value);
      for (const f of ds?.schema ?? []) {
        const opt = document.createElement('option');
        opt.value = f.name;
        opt.textContent = f.label ?? f.name;
        fieldSelect.appendChild(opt);
      }
    };
    populateFields();
    dsSelect.addEventListener('change', populateFields);

    const kindSelect = document.createElement('select');
    kindSelect.className = 'pd-select';
    kindSelect.setAttribute('aria-label', 'Filter kind');
    for (const item of [
      { value: 'select', label: 'Dropdown' },
      { value: 'multiSelect', label: 'Multi-select' },
      { value: 'range', label: 'Numeric Range' },
      { value: 'dateRange', label: 'Date Range' },
    ]) {
      const opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      kindSelect.appendChild(opt);
    }

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'pd-btn pd-btn-primary';
    addBtn.textContent = 'Add Filter Control';
    addBtn.addEventListener('click', () => {
      if (!dsSelect.value || !fieldSelect.value) return;
      const ds = callbacks.datasets?.find((d) => d.id === dsSelect.value);
      const fieldMeta = ds?.schema.find((f) => f.name === fieldSelect.value);
      callbacks.onAddFilterControl?.({
        id: `fc-${fieldSelect.value}-${Date.now().toString(36)}`,
        datasetId: dsSelect.value,
        field: fieldSelect.value,
        label: fieldMeta?.label ?? fieldSelect.value,
        kind: kindSelect.value as FilterControlKind,
      });
      details.open = false;
    });

    menu.append(dsSelect, fieldSelect, kindSelect, addBtn);
    details.append(summary, menu);
    container.appendChild(details);
  }

  // Filter provenance pills + Clear all action
  if (activeFilters.length > 0) {
    const provBar = document.createElement('div');
    provBar.setAttribute('data-pd-filter-provenance', 'true');
    provBar.style.display = 'flex';
    provBar.style.flexWrap = 'wrap';
    provBar.style.alignItems = 'center';
    provBar.style.gap = '6px';
    provBar.style.marginLeft = 'auto';

    for (const rule of activeFilters) {
      const chip = document.createElement('span');
      chip.setAttribute('data-pd-filter-chip', rule.id ?? rule.field);
      chip.style.display = 'inline-flex';
      chip.style.alignItems = 'center';
      chip.style.gap = '5px';
      chip.style.padding = '2px 8px';
      chip.style.borderRadius = '999px';
      chip.style.fontSize = '11px';
      chip.style.background = 'color-mix(in srgb, var(--pd-accent, #2563eb) 12%, transparent)';
      chip.style.border = '1px solid color-mix(in srgb, var(--pd-accent, #2563eb) 35%, transparent)';
      chip.style.color = 'var(--pd-text, #0f172a)';

      const sourceLabel =
        rule.provenance?.label ??
        (rule.provenance?.source === 'cross-filter'
          ? 'Cross-filter'
          : rule.provenance?.source === 'drill-down'
            ? 'Drill-down'
            : rule.provenance?.source === 'filter-bar'
              ? 'Filter'
              : 'Active');
      const scopeTag =
        rule.scope === 'widget'
          ? ' [widget]'
          : rule.scope === 'dataset'
            ? ` [${rule.targetDatasetId ?? rule.datasetId ?? 'dataset'}]`
            : '';
      const valText = Array.isArray(rule.value) ? rule.value.join(', ') : String(rule.value);

      const text = document.createElement('span');
      text.textContent = `${sourceLabel}${scopeTag}: ${rule.field} = ${valText}`;

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.dataset.pdFilterFocus = `remove-chip:${rule.id ?? rule.field}`;
      rmBtn.textContent = '×';
      rmBtn.setAttribute('aria-label', `Remove filter on ${rule.field}`);
      rmBtn.style.border = 'none';
      rmBtn.style.background = 'transparent';
      rmBtn.style.cursor = 'pointer';
      rmBtn.style.color = 'inherit';
      rmBtn.style.fontWeight = '700';
      rmBtn.style.padding = '0 2px';
      rmBtn.addEventListener('click', () => {
        if (callbacks.onRemoveActiveFilter) {
          callbacks.onRemoveActiveFilter(rule);
        } else if (rule.id) {
          callbacks.onFilterChange(rule.id, null);
        }
      });

      chip.append(text, rmBtn);
      provBar.appendChild(chip);
    }

    if (callbacks.onClearAllFilters) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'pd-btn';
      clearBtn.dataset.pdFilterFocus = 'clear-all';
      clearBtn.setAttribute('data-pd-clear-filters', 'true');
      clearBtn.textContent = 'Clear all';
      clearBtn.style.fontSize = '11px';
      clearBtn.style.padding = '2px 8px';
      clearBtn.addEventListener('click', () => callbacks.onClearAllFilters?.());
      provBar.appendChild(clearBtn);
    }

    container.appendChild(provBar);
  }

  if (activeFocusKey) {
    const nextFocusEl = findElementByFocusKey(container, activeFocusKey);
    if (nextFocusEl) {
      nextFocusEl.focus({ preventScroll: true });
      if (
        nextFocusEl instanceof HTMLInputElement &&
        selectionStart !== null &&
        selectionEnd !== null
      ) {
        try {
          nextFocusEl.setSelectionRange(selectionStart, selectionEnd);
        } catch {
          // Non-text inputs do not support setSelectionRange.
        }
      }
    }
  }
}
