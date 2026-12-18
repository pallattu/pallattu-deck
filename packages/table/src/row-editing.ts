import { isColumnEditable, parseValueForColumn, resolveEditorType } from './edit-engine.js';
import type { ResolvedTableMessages } from './messages.js';
import { getTableCellValue, getTableRowKey } from './row-model.js';
import type {
  TableCellChange,
  TableColumn,
  TableOptions,
  TableRow,
} from './types.js';

export interface RowEditSession {
  rowKey: string;
  originalRow: TableRow;
  rowIndex: number;
  draftValues: Map<string, unknown>;
  errors: Map<string, string>;
  saving: boolean;
}

export function createRowEditSession(
  rowKey: string,
  row: TableRow,
  rowIndex: number,
  columns: TableColumn[],
  options: TableOptions
): RowEditSession {
  const draftValues = new Map<string, unknown>();
  for (const col of columns) {
    if (isColumnEditable(options, col, row)) {
      draftValues.set(col.key, getTableCellValue(row, col));
    }
  }
  return {
    rowKey,
    originalRow: row,
    rowIndex,
    draftValues,
    errors: new Map(),
    saving: false,
  };
}

export function updateRowEditField(
  session: RowEditSession,
  column: TableColumn,
  nextValue: unknown,
  messages: ResolvedTableMessages
): void {
  let finalVal = nextValue;
  if (typeof nextValue === 'string' && typeof column.valueParser === 'function') {
    const parsed = parseValueForColumn(nextValue, column, session.originalRow, session.draftValues.get(column.key), messages);
    if (parsed.ok) finalVal = parsed.value;
  }
  session.draftValues.set(column.key, finalVal);
  const err = column.validate?.(finalVal, {
    value: finalVal,
    row: session.originalRow,
    rowKey: session.rowKey,
    column,
    rowIndex: session.rowIndex,
  });
  if (err) session.errors.set(column.key, err);
  else session.errors.delete(column.key);
}

export function validateRowEditSession(
  session: RowEditSession,
  columns: TableColumn[],
  options: TableOptions
): boolean {
  session.errors.clear();
  for (const col of columns) {
    if (!isColumnEditable(options, col, session.originalRow)) continue;
    const val = session.draftValues.has(col.key)
      ? session.draftValues.get(col.key)
      : getTableCellValue(session.originalRow, col);
    const err = col.validate?.(val, {
      value: val,
      row: session.originalRow,
      rowKey: session.rowKey,
      column: col,
      rowIndex: session.rowIndex,
    });
    if (err) session.errors.set(col.key, err);
  }
  return session.errors.size === 0;
}

export function buildRowEditChanges(
  session: RowEditSession,
  columns: TableColumn[]
): TableCellChange[] {
  const changes: TableCellChange[] = [];
  for (const col of columns) {
    if (!session.draftValues.has(col.key)) continue;
    const prev = getTableCellValue(session.originalRow, col);
    const next = session.draftValues.get(col.key);
    if (prev !== next) {
      changes.push({
        rowKey: session.rowKey,
        columnKey: col.key,
        previousValue: prev,
        nextValue: next,
        row: session.originalRow,
      });
    }
  }
  return changes;
}

let nextRowEditErrorId = 0;

function createRowEditFeedback(columnKey: string): HTMLElement {
  const span = document.createElement('span');
  span.id = `pt-row-edit-err-${++nextRowEditErrorId}`;
  span.dataset.ptRowEditError = columnKey;
  span.setAttribute('role', 'alert');
  span.style.cssText =
    'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  return span;
}

function syncRowEditError(control: HTMLElement, feedback: HTMLElement, err: string | undefined): void {
  if (err) {
    control.title = err;
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', feedback.id);
    if (control.style && (control.tagName !== 'INPUT' || (control instanceof HTMLInputElement && control.type !== 'checkbox'))) {
      control.style.borderColor = '#ef4444';
    }
    feedback.textContent = err;
  } else {
    control.removeAttribute('title');
    control.removeAttribute('aria-invalid');
    control.removeAttribute('aria-describedby');
    if (control.style && (control.tagName !== 'INPUT' || (control instanceof HTMLInputElement && control.type !== 'checkbox'))) {
      control.style.borderColor = 'var(--pd-accent, #2563eb)';
    }
    feedback.textContent = '';
  }
}

/** Updates rendered row-edit controls and alert spans in place without destroying active input focus. */
export function syncRowEditDomErrors(containerEl: HTMLElement, session: RowEditSession): void {
  const rowEl = containerEl.querySelector<HTMLElement>(`[data-pt-row-key="${CSS.escape(session.rowKey)}"]`);
  if (!rowEl) return;
  const controls = rowEl.querySelectorAll<HTMLElement>('[data-pt-row-edit-field]');
  for (const ctrl of Array.from(controls)) {
    const colKey = ctrl.dataset.ptRowEditField;
    if (!colKey) continue;
    const feedback = rowEl.querySelector<HTMLElement>(`[data-pt-row-edit-error="${CSS.escape(colKey)}"]`);
    if (feedback) {
      syncRowEditError(ctrl, feedback, session.errors.get(colKey));
    }
  }
}

export function renderRowEditInput(params: {
  column: TableColumn;
  session: RowEditSession;
  messages: ResolvedTableMessages;
  onFieldChange: (columnKey: string, nextValue: unknown) => void;
  onSave: () => void;
  onCancel: () => void;
}): HTMLElement {
  const { column, session, messages } = params;
  const currentVal = session.draftValues.has(column.key)
    ? session.draftValues.get(column.key)
    : getTableCellValue(session.originalRow, column);
  const editorType = resolveEditorType(column, currentVal);
  const err = session.errors.get(column.key);
  const borderColor = err ? '#ef4444' : 'var(--pd-accent, #2563eb)';
  const wrap = document.createElement('span');
  wrap.style.cssText = 'display:block;width:100%';
  const feedback = createRowEditFeedback(column.key);

  if (editorType === 'boolean') {
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(currentVal);
    chk.dataset.ptRowEditField = column.key;
    chk.setAttribute('aria-label', messages.editCell(column.label ?? column.key));
    syncRowEditError(chk, feedback, err);
    chk.addEventListener('change', () => {
      params.onFieldChange(column.key, chk.checked);
      syncRowEditError(chk, feedback, session.errors.get(column.key));
    });
    chk.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        params.onSave();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        params.onCancel();
      }
    });
    wrap.append(chk, feedback);
    return wrap;
  }

  if (editorType === 'select' || editorType === 'autocomplete') {
    const select = document.createElement('select');
    select.dataset.ptRowEditField = column.key;
    select.setAttribute('aria-label', messages.editCell(column.label ?? column.key));
    select.style.cssText = `width:100%;box-sizing:border-box;padding:2px 4px;font-size:12px;border:1px solid ${borderColor};border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)`;
    for (const opt of column.editorOptions ?? []) {
      const val = typeof opt === 'string' ? opt : opt.value;
      const lbl = typeof opt === 'string' ? opt : opt.label;
      const optionEl = document.createElement('option');
      optionEl.value = val;
      optionEl.textContent = lbl;
      if (String(currentVal ?? '') === val) optionEl.selected = true;
      select.appendChild(optionEl);
    }
    syncRowEditError(select, feedback, err);
    select.addEventListener('change', () => {
      params.onFieldChange(column.key, select.value);
      const nextErr = session.errors.get(column.key);
      select.style.borderColor = nextErr ? '#ef4444' : 'var(--pd-accent, #2563eb)';
      syncRowEditError(select, feedback, nextErr);
    });
    select.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        params.onSave();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        params.onCancel();
      }
    });
    wrap.append(select, feedback);
    return wrap;
  }

  const input = document.createElement('input');
  input.type = editorType === 'number' ? 'number' : editorType === 'date' ? 'date' : 'text';
  input.dataset.ptRowEditField = column.key;
  input.setAttribute('aria-label', messages.editCell(column.label ?? column.key));
  input.value = currentVal === null || currentVal === undefined ? '' : String(currentVal);
  syncRowEditError(input, feedback, err);
  input.style.cssText = `width:100%;box-sizing:border-box;padding:2px 6px;font-size:12px;border:1px solid ${borderColor};border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)`;
  input.addEventListener('input', () => {
    const parsed = parseValueForColumn(input.value, column, session.originalRow, currentVal, messages);
    if (parsed.ok) {
      params.onFieldChange(column.key, parsed.value);
      const nextErr = session.errors.get(column.key);
      input.style.borderColor = nextErr ? '#ef4444' : 'var(--pd-accent, #2563eb)';
      syncRowEditError(input, feedback, nextErr);
    } else {
      session.errors.set(column.key, parsed.error);
      input.style.borderColor = '#ef4444';
      syncRowEditError(input, feedback, parsed.error);
    }
  });
  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Enter') {
      ev.preventDefault();
      params.onSave();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      params.onCancel();
    }
  });
  wrap.append(input, feedback);
  return wrap;
}

export function renderRowEditBar(
  barEl: HTMLElement,
  session: RowEditSession | null,
  messages: ResolvedTableMessages,
  callbacks: { onSave: () => void; onCancel: () => void; onFocusFirstError?: () => void }
): void {
  if (!session) {
    barEl.style.display = 'none';
    barEl.innerHTML = '';
    return;
  }
  barEl.innerHTML = '';
  barEl.style.display = 'flex';
  const errCount = session.errors.size;
  barEl.style.border = errCount > 0 ? '1px solid #ef4444' : '1px solid var(--pd-accent, #2563eb)';
  barEl.style.background =
    errCount > 0 ? 'color-mix(in srgb, #dc2626 10%, var(--pd-surface, #ffffff))' : 'color-mix(in srgb, var(--pd-accent, #2563eb) 8%, var(--pd-surface, #ffffff))';

  const status = document.createElement('span');
  status.textContent =
    errCount > 0
      ? `${messages.editRow}: ${Array.from(session.errors.values())[0]}`
      : `${messages.editRow} (${session.rowKey})`;

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:6px';
  if (errCount > 0 && callbacks.onFocusFirstError) {
    const firstErrBtn = document.createElement('button');
    firstErrBtn.type = 'button';
    firstErrBtn.className = 'pd-btn';
    firstErrBtn.dataset.ptRowEditFirstError = 'true';
    firstErrBtn.textContent = messages.goToFirstError;
    firstErrBtn.addEventListener('click', callbacks.onFocusFirstError);
    actions.append(firstErrBtn);
  }
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'pd-btn';
  saveBtn.dataset.ptRowEditSave = 'true';
  saveBtn.textContent = messages.saveRow;
  saveBtn.disabled = session.saving;
  saveBtn.addEventListener('click', callbacks.onSave);

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'pd-btn';
  cancelBtn.dataset.ptRowEditCancel = 'true';
  cancelBtn.textContent = messages.cancelRowEdit;
  cancelBtn.disabled = session.saving;
  cancelBtn.addEventListener('click', callbacks.onCancel);

  actions.append(saveBtn, cancelBtn);
  barEl.append(status, actions);
}

export function createDefaultNewRow(
  columns: TableColumn[],
  existingRows: TableRow[],
  options: TableOptions
): TableRow {
  if (typeof options.createEmptyRow === 'function') {
    return { ...options.createEmptyRow() };
  }
  const keyField = typeof options.rowKey === 'string' ? options.rowKey : 'id';
  const existingKeys = new Set(
    existingRows.map((r, i) => getTableRowKey(options, r, i))
  );
  let seq = existingRows.length + 1;
  while (existingKeys.has(`NEW-${seq}`)) seq += 1;

  const row: TableRow = { [keyField]: `NEW-${seq}` };
  for (const col of columns) {
    if (col.key === keyField || col.key in row) continue;
    if (col.editor === 'number' || col.filterType === 'number') row[col.key] = 0;
    else if (col.editor === 'boolean') row[col.key] = false;
    else if (col.editor === 'multiselect') row[col.key] = [];
    else row[col.key] = '';
  }
  return row;
}
