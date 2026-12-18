import { parseValueForColumn, resolveEditorType } from './edit-engine.js';
import type { ResolvedTableMessages } from './messages.js';
import type { TableCellEditorContext, TableCellEditorInstance } from './types.js';

let nextEditorId = 0;

function createErrorBadge(id: string, visible: boolean): HTMLElement {
  const el = document.createElement(visible ? 'div' : 'span');
  el.id = id;
  el.setAttribute('role', 'alert');
  el.dataset.ptEditorError = 'true';
  if (visible) {
    el.style.cssText =
      'display:none;margin-top:2px;padding:3px 6px;border-radius:4px;font-size:11px;line-height:1.35;border:1px solid #ef4444;background:color-mix(in srgb, #dc2626 14%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)';
  } else {
    el.style.cssText =
      'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  }
  return el;
}

function setControlError(control: HTMLElement, errorEl: HTMLElement, message: string, visible = false): void {
  control.style.borderColor = '#ef4444';
  control.title = message;
  control.setAttribute('aria-invalid', 'true');
  control.setAttribute('aria-describedby', errorEl.id);
  errorEl.textContent = message;
  if (visible) errorEl.style.display = 'block';
}

function clearControlError(
  control: HTMLElement,
  errorEl: HTMLElement,
  defaultBorder = 'var(--pd-accent, #2563eb)',
  visible = false
): void {
  control.style.borderColor = defaultBorder;
  control.removeAttribute('title');
  control.removeAttribute('aria-invalid');
  control.removeAttribute('aria-describedby');
  errorEl.textContent = '';
  if (visible) errorEl.style.display = 'none';
}

export interface BuiltinCellEditorInstance extends TableCellEditorInstance {
  reposition?: () => void;
  setPopupVisible?: (visible: boolean) => void;
}

export function createBuiltinCellEditor(
  ctx: TableCellEditorContext,
  messages: ResolvedTableMessages,
  extra?: { enterNavigatesVertically?: boolean; isRerendering?: () => boolean }
): BuiltinCellEditorInstance {
  if (typeof ctx.column.editor === 'function') {
    return ctx.column.editor(ctx);
  }

  const editorType = resolveEditorType(ctx.column, ctx.value);
  const editorLabel = messages.editCell(ctx.column.label ?? ctx.column.key);
  let settled = false;

  const safeCommit = (value: unknown, move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
    if (settled) return;
    settled = true;
    if (move && ctx.commitAndMove) {
      ctx.commitAndMove(value, move);
    } else {
      ctx.commit(value);
    }
  };

  const safeCancel = () => {
    if (settled) return;
    settled = true;
    ctx.cancel();
  };

  const parseRaw = (raw: string) =>
    parseValueForColumn(raw, ctx.column, ctx.row, ctx.value, messages);

  const normalizeOptions = () =>
    (ctx.column.editorOptions ?? []).map((opt) =>
      typeof opt === 'string' ? { value: opt, label: opt } : opt
    );

  if (editorType === 'boolean') {
    const errId = `pt-editor-err-${++nextEditorId}`;
    const feedback = createErrorBadge(errId, false);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(ctx.value);
    input.setAttribute('aria-label', editorLabel);
    const field = document.createElement('span');
    field.style.cssText = 'display:inline-flex;align-items:center';
    field.append(input, feedback);

    const tryCommit = (move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
      if (settled) return;
      const validationErr = ctx.column.validate?.(input.checked, ctx);
      if (validationErr && !ctx.allowInvalidCommit) {
        setControlError(input, feedback, validationErr, false);
        return;
      }
      safeCommit(input.checked, move);
    };

    if (ctx.validationError) setControlError(input, feedback, ctx.validationError, false);
    input.addEventListener('change', () => {
      clearControlError(input, feedback);
      tryCommit();
    });
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        safeCancel();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        tryCommit(extra?.enterNavigatesVertically ? 'nextRow' : undefined);
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        tryCommit(ev.shiftKey ? 'prevCol' : 'nextCol');
      }
    });
    return {
      element: field,
      focus: () => input.focus(),
      getValue: () => input.checked,
      destroy: () => {
        settled = true;
      },
    };
  }

  if (editorType === 'select') {
    const errId = `pt-editor-err-${++nextEditorId}`;
    const feedback = createErrorBadge(errId, false);
    const select = document.createElement('select');
    select.setAttribute('aria-label', editorLabel);
    select.style.cssText =
      'width:100%;box-sizing:border-box;padding:2px 4px;font-size:12px;border:1px solid var(--pd-accent, #2563eb);border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)';
    const field = document.createElement('span');
    field.style.width = '100%';
    field.append(select, feedback);

    for (const opt of normalizeOptions()) {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (String(ctx.value ?? '') === opt.value) el.selected = true;
      select.appendChild(el);
    }

    const tryCommit = (move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
      if (settled) return;
      const validationErr = ctx.column.validate?.(select.value, ctx);
      if (validationErr && !ctx.allowInvalidCommit) {
        setControlError(select, feedback, validationErr, false);
        return;
      }
      safeCommit(select.value, move);
    };

    if (ctx.validationError) setControlError(select, feedback, ctx.validationError, false);
    select.addEventListener('change', () => {
      clearControlError(select, feedback);
      tryCommit();
    });
    select.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        safeCancel();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        tryCommit(extra?.enterNavigatesVertically ? 'nextRow' : undefined);
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        tryCommit(ev.shiftKey ? 'prevCol' : 'nextCol');
      }
    });

    return {
      element: field,
      focus: () => select.focus(),
      getValue: () => select.value,
      destroy: () => {
        settled = true;
      },
    };
  }

  if (editorType === 'textarea') {
    const errId = `pt-editor-err-${++nextEditorId}`;
    const anchor = document.createElement('span');
    anchor.style.cssText = 'display:block;width:100%;height:100%';
    anchor.textContent = ctx.value === null || ctx.value === undefined ? '' : String(ctx.value);

    const popup = document.createElement('div');
    popup.dataset.ptEditorPopup = 'textarea';
    popup.style.cssText =
      'position:fixed;z-index:85;padding:6px;border-radius:6px;border:1px solid var(--pd-accent, #2563eb);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);box-shadow:0 8px 24px rgba(15,23,42,0.18);display:flex;flex-direction:column;gap:4px';

    const textarea = document.createElement('textarea');
    textarea.setAttribute('aria-label', editorLabel);
    textarea.rows = 3;
    textarea.value =
      ctx.initialChar !== undefined
        ? ctx.initialChar
        : ctx.value === null || ctx.value === undefined
          ? ''
          : String(ctx.value);
    textarea.style.cssText =
      'width:240px;min-height:68px;box-sizing:border-box;padding:4px 6px;font-size:12px;font-family:inherit;border:1px solid var(--pd-border, #cbd5e1);border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)';
    const feedback = createErrorBadge(errId, true);
    popup.append(textarea, feedback);

    const tryCommit = (move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
      if (settled) return;
      const parsed = parseRaw(textarea.value);
      if (!parsed.ok) {
        setControlError(textarea, feedback, parsed.error, true);
        return;
      }
      const err = ctx.column.validate?.(parsed.value, ctx);
      if (err && !ctx.allowInvalidCommit) {
        setControlError(textarea, feedback, err, true);
        return;
      }
      safeCommit(parsed.value, move);
    };

    if (ctx.validationError) {
      setControlError(textarea, feedback, ctx.validationError, true);
    }

    textarea.addEventListener('input', () => {
      clearControlError(textarea, feedback, 'var(--pd-border, #cbd5e1)', true);
    });
    textarea.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        safeCancel();
      } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        tryCommit(extra?.enterNavigatesVertically ? 'nextRow' : undefined);
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        tryCommit(ev.shiftKey ? 'prevCol' : 'nextCol');
      }
    });
    textarea.addEventListener('blur', () => {
      if (extra?.isRerendering?.()) return;
      tryCommit();
    });

    const reposition = () => {
      const rect = anchor.getBoundingClientRect();
      popup.style.left = `${Math.max(8, rect.left)}px`;
      popup.style.top = `${Math.max(8, rect.top)}px`;
    };

    return {
      element: anchor,
      focus: () => {
        reposition();
        document.body.appendChild(popup);
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      },
      reposition,
      setPopupVisible: (visible: boolean) => {
        popup.style.display = visible ? 'flex' : 'none';
      },
      getValue: () => {
        const parsed = parseRaw(textarea.value);
        return parsed.ok ? parsed.value : textarea.value;
      },
      destroy: () => {
        settled = true;
        popup.remove();
      },
    };
  }

  if (editorType === 'autocomplete') {
    const baseId = ++nextEditorId;
    const errId = `pt-editor-err-${baseId}`;
    const listboxId = `pt-editor-listbox-${baseId}`;

    const input = document.createElement('input');
    input.type = 'text';
    input.setAttribute('aria-label', editorLabel);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', listboxId);
    input.setAttribute('aria-expanded', 'true');
    input.value =
      ctx.initialChar !== undefined
        ? ctx.initialChar
        : ctx.value === null || ctx.value === undefined
          ? ''
          : String(ctx.value);
    input.style.cssText =
      'width:100%;box-sizing:border-box;padding:2px 6px;font-size:12px;border:1px solid var(--pd-accent, #2563eb);border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)';

    const popup = document.createElement('div');
    popup.dataset.ptEditorPopup = 'autocomplete';
    popup.style.cssText =
      'position:fixed;z-index:85;max-height:200px;overflow:auto;min-width:160px;padding:4px;border-radius:6px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);box-shadow:0 8px 20px rgba(15,23,42,0.16);display:flex;flex-direction:column;gap:4px';

    const listbox = document.createElement('div');
    listbox.id = listboxId;
    listbox.setAttribute('role', 'listbox');
    listbox.style.cssText = 'display:flex;flex-direction:column;gap:2px';

    const feedback = createErrorBadge(errId, true);
    popup.append(listbox, feedback);

    const opts = normalizeOptions();
    let activeIdx = 0;
    let filtered = opts;
    let hasTyped = ctx.initialChar !== undefined;

    const renderList = () => {
      const q = hasTyped ? input.value.trim().toLowerCase() : '';
      filtered = q
        ? opts.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
        : opts;
      if (activeIdx >= filtered.length) activeIdx = Math.max(0, filtered.length - 1);
      listbox.innerHTML = '';
      if (filtered.length === 0) {
        input.removeAttribute('aria-activedescendant');
      }
      filtered.forEach((opt, idx) => {
        const item = document.createElement('div');
        const optId = `${listboxId}-opt-${idx}`;
        item.id = optId;
        item.setAttribute('role', 'option');
        const isActive = idx === activeIdx;
        item.setAttribute('aria-selected', String(isActive));
        if (isActive) input.setAttribute('aria-activedescendant', optId);
        item.textContent = opt.label;
        item.style.cssText = `padding:4px 8px;border-radius:4px;font-size:12px;cursor:pointer;background:${isActive ? 'color-mix(in srgb, var(--pd-accent, #2563eb) 14%, transparent)' : 'transparent'}`;
        item.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          input.value = opt.value;
          tryCommit();
        });
        listbox.appendChild(item);
      });
    };

    const tryCommit = (move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
      if (settled) return;
      const parsed = parseRaw(input.value);
      if (!parsed.ok) {
        setControlError(input, feedback, parsed.error, true);
        return;
      }
      const err = ctx.column.validate?.(parsed.value, ctx);
      if (err && !ctx.allowInvalidCommit) {
        setControlError(input, feedback, err, true);
        return;
      }
      safeCommit(parsed.value, move);
    };

    if (ctx.validationError) {
      setControlError(input, feedback, ctx.validationError, true);
    }

    input.addEventListener('input', () => {
      clearControlError(input, feedback, 'var(--pd-accent, #2563eb)', true);
      hasTyped = true;
      activeIdx = 0;
      renderList();
    });
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'ArrowDown' && filtered.length > 0) {
        ev.preventDefault();
        activeIdx = (activeIdx + 1) % filtered.length;
        renderList();
      } else if (ev.key === 'ArrowUp' && filtered.length > 0) {
        ev.preventDefault();
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderList();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        if (filtered[activeIdx]) {
          input.value = filtered[activeIdx]!.value;
        }
        tryCommit(extra?.enterNavigatesVertically ? 'nextRow' : undefined);
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        if (filtered[activeIdx] && !opts.some((o) => o.value === input.value)) {
          input.value = filtered[activeIdx]!.value;
        }
        tryCommit(ev.shiftKey ? 'prevCol' : 'nextCol');
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        safeCancel();
      }
    });
    input.addEventListener('blur', () => {
      if (extra?.isRerendering?.()) return;
      tryCommit();
    });

    const reposition = () => {
      const rect = input.getBoundingClientRect();
      popup.style.left = `${Math.max(8, rect.left)}px`;
      popup.style.top = `${rect.bottom + 2}px`;
      popup.style.width = `${Math.max(160, rect.width)}px`;
    };

    return {
      element: input,
      focus: () => {
        reposition();
        renderList();
        document.body.appendChild(popup);
        input.focus();
        if (ctx.initialChar !== undefined) {
          input.setSelectionRange(input.value.length, input.value.length);
        } else {
          input.select();
        }
      },
      reposition,
      setPopupVisible: (visible: boolean) => {
        popup.style.display = visible ? 'flex' : 'none';
      },
      getValue: () => {
        const parsed = parseRaw(input.value);
        return parsed.ok ? parsed.value : input.value;
      },
      destroy: () => {
        settled = true;
        popup.remove();
      },
    };
  }

  if (editorType === 'multiselect') {
    const errId = `pt-editor-err-${++nextEditorId}`;
    const currentSet = new Set(
      Array.isArray(ctx.value)
        ? ctx.value.map((v) => String(v))
        : typeof ctx.value === 'string' && ctx.value.trim() !== ''
          ? ctx.value.split(',').map((s) => s.trim()).filter(Boolean)
          : []
    );
    const anchor = document.createElement('span');
    anchor.style.cssText = 'display:block;width:100%;font-size:12px;overflow:hidden;text-overflow:ellipsis';
    anchor.textContent = Array.from(currentSet).join(', ');

    const popup = document.createElement('div');
    popup.dataset.ptEditorPopup = 'multiselect';
    popup.style.cssText =
      'position:fixed;z-index:85;min-width:190px;max-height:240px;overflow:auto;padding:8px;border-radius:6px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);box-shadow:0 8px 24px rgba(15,23,42,0.18);display:flex;flex-direction:column;gap:6px;font-size:12px';

    const checkboxes: HTMLInputElement[] = [];
    const feedback = createErrorBadge(errId, true);

    for (const opt of normalizeOptions()) {
      const lbl = document.createElement('label');
      lbl.style.cssText = 'display:flex;align-items:center;gap:6px;cursor:pointer';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = currentSet.has(opt.value);
      chk.addEventListener('change', () => {
        if (chk.checked) currentSet.add(opt.value);
        else currentSet.delete(opt.value);
        feedback.textContent = '';
        feedback.style.display = 'none';
        for (const box of checkboxes) {
          box.removeAttribute('aria-invalid');
          box.removeAttribute('aria-describedby');
        }
        applyBtn.removeAttribute('aria-invalid');
        applyBtn.removeAttribute('aria-describedby');
      });
      checkboxes.push(chk);
      const txt = document.createElement('span');
      txt.textContent = opt.label;
      lbl.append(chk, txt);
      popup.appendChild(lbl);
    }

    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;justify-content:flex-end;gap:6px;padding-top:4px';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'pd-btn';
    cancelBtn.textContent = messages.cancel;
    cancelBtn.addEventListener('click', safeCancel);
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'pd-btn';
    applyBtn.textContent = messages.applyFilter;
    applyBtn.dataset.ptMultiselectApply = 'true';
    applyBtn.addEventListener('click', () => {
      const selectedValues = Array.from(currentSet);
      const err = ctx.column.validate?.(selectedValues, ctx);
      if (err && !ctx.allowInvalidCommit) {
        feedback.textContent = err;
        feedback.style.display = 'block';
        applyBtn.setAttribute('aria-invalid', 'true');
        applyBtn.setAttribute('aria-describedby', errId);
        for (const box of checkboxes) {
          box.setAttribute('aria-invalid', 'true');
          box.setAttribute('aria-describedby', errId);
        }
        return;
      }
      safeCommit(selectedValues);
    });
    footer.append(cancelBtn, applyBtn);
    popup.append(feedback, footer);

    if (ctx.validationError) {
      feedback.textContent = ctx.validationError;
      feedback.style.display = 'block';
      applyBtn.setAttribute('aria-invalid', 'true');
      applyBtn.setAttribute('aria-describedby', errId);
      for (const box of checkboxes) {
        box.setAttribute('aria-invalid', 'true');
        box.setAttribute('aria-describedby', errId);
      }
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        safeCancel();
      }
    };
    popup.addEventListener('keydown', onKeyDown);

    const reposition = () => {
      const rect = anchor.getBoundingClientRect();
      popup.style.left = `${Math.max(8, rect.left)}px`;
      popup.style.top = `${rect.bottom + 2}px`;
    };

    return {
      element: anchor,
      focus: () => {
        reposition();
        document.body.appendChild(popup);
        (checkboxes[0] as HTMLElement | undefined)?.focus();
      },
      reposition,
      setPopupVisible: (visible: boolean) => {
        popup.style.display = visible ? 'flex' : 'none';
      },
      getValue: () => Array.from(currentSet),
      destroy: () => {
        settled = true;
        popup.remove();
      },
    };
  }

  const errId = `pt-editor-err-${++nextEditorId}`;
  const input = document.createElement('input');
  input.type = editorType === 'number' ? 'number' : editorType === 'date' ? 'date' : 'text';
  if (ctx.initialChar !== undefined && (input.type === 'text' || input.type === 'number')) {
    input.value = ctx.initialChar;
  } else {
    input.value = ctx.value === null || ctx.value === undefined ? '' : String(ctx.value);
  }
  input.setAttribute('aria-label', editorLabel);
  input.style.cssText =
    'width:100%;box-sizing:border-box;padding:2px 6px;font-size:12px;border:1px solid var(--pd-accent, #2563eb);border-radius:4px;background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)';

  const feedback = createErrorBadge(errId, false);
  const field = document.createElement('span');
  field.style.width = '100%';
  field.append(input, feedback);

  const showError = (message: string) => {
    setControlError(input, feedback, message, false);
  };
  if (ctx.validationError) {
    showError(ctx.validationError);
  }
  input.addEventListener('input', () => {
    clearControlError(input, feedback);
  });

  const tryCommit = (move?: 'nextCol' | 'prevCol' | 'nextRow' | 'prevRow') => {
    if (settled) return;
    const parsed = parseRaw(input.value);
    if (!parsed.ok) {
      showError(parsed.error);
      return;
    }
    const validationErr = ctx.column.validate?.(parsed.value, ctx);
    if (validationErr && !ctx.allowInvalidCommit) {
      showError(validationErr);
      return;
    }
    safeCommit(parsed.value, move);
  };

  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Enter') {
      ev.preventDefault();
      tryCommit(extra?.enterNavigatesVertically ? 'nextRow' : undefined);
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      tryCommit(ev.shiftKey ? 'prevCol' : 'nextCol');
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      safeCancel();
    }
  });
  input.addEventListener('blur', () => {
    if (extra?.isRerendering?.()) return;
    tryCommit();
  });

  return {
    element: field,
    focus: () => {
      input.focus();
      if (ctx.initialChar !== undefined) {
        if (input.type === 'text') {
          input.setSelectionRange(input.value.length, input.value.length);
        }
      } else if (input.type === 'text') {
        input.select();
      }
    },
    getValue: () => {
      const parsed = parseRaw(input.value);
      return parsed.ok ? parsed.value : input.value;
    },
    destroy: () => {
      settled = true;
    },
  };
}
