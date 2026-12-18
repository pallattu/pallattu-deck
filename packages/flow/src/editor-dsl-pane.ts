import type { FlowDslSyncError, FlowEditorMessages } from './editor-model.js';

export interface FlowEditorDslPaneOptions {
  initialText: string;
  debounceMs: number;
  getEditable: () => boolean;
  getMessages: () => FlowEditorMessages;
  onApplyDsl: (text: string) => void;
  onResetValid: () => void;
}

export interface FlowEditorDslPaneHandle {
  element: HTMLElement;
  setText: (text: string) => void;
  getText: () => string;
  setError: (error: FlowDslSyncError | null) => void;
  hasPendingEdit: () => boolean;
  cancelPending: () => void;
  markSynced: (text?: string) => void;
  refreshLabels: () => void;
  destroy: () => void;
}

let dslPaneUidCounter = 0;

export function createFlowEditorDslPane(
  doc: Document,
  opts: FlowEditorDslPaneOptions
): FlowEditorDslPaneHandle {
  const uid = ++dslPaneUidCounter;
  const textareaId = `pfe-dsl-input-${uid}`;

  const section = doc.createElement('section');
  section.className = 'pfe-dsl-pane';
  section.setAttribute('role', 'region');
  section.setAttribute('data-pfe-dsl-pane', 'true');

  const header = doc.createElement('div');
  header.className = 'pfe-dsl-header';

  const titleWrap = doc.createElement('div');
  titleWrap.className = 'pfe-dsl-title-wrap';

  const label = doc.createElement('label');
  label.className = 'pfe-dsl-label';
  label.setAttribute('for', textareaId);

  const statusBadge = doc.createElement('span');
  statusBadge.className = 'pfe-status-badge';
  statusBadge.setAttribute('data-pfe-dsl-status', 'true');
  statusBadge.setAttribute('data-state', 'synced');

  titleWrap.append(label, statusBadge);

  const actions = doc.createElement('div');
  actions.className = 'pfe-toolbar-group';

  const resetBtn = doc.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'pfe-btn';
  resetBtn.setAttribute('data-pfe-dsl-reset', 'true');
  resetBtn.hidden = true;

  const applyBtn = doc.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'pfe-btn pfe-btn-primary';
  applyBtn.setAttribute('data-pfe-dsl-apply', 'true');

  actions.append(resetBtn, applyBtn);
  header.append(titleWrap, actions);

  const textarea = doc.createElement('textarea');
  textarea.id = textareaId;
  textarea.className = 'pfe-dsl-textarea';
  textarea.spellcheck = false;
  textarea.setAttribute('data-pfe-dsl-input', 'true');
  textarea.value = opts.initialText;

  const errorBanner = doc.createElement('div');
  errorBanner.className = 'pfe-dsl-error';
  errorBanner.setAttribute('role', 'alert');
  errorBanner.setAttribute('data-pfe-dsl-error', 'true');
  errorBanner.hidden = true;

  section.append(header, textarea, errorBanner);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let currentError: FlowDslSyncError | null = null;
  let lastSyncedText = opts.initialText;

  const clearPending = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const applyNow = (): void => {
    clearPending();
    opts.onApplyDsl(textarea.value);
  };

  textarea.addEventListener('input', () => {
    if (!opts.getEditable()) return;
    clearPending();
    const delay = Math.max(0, opts.debounceMs);
    if (delay === 0) {
      opts.onApplyDsl(textarea.value);
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      opts.onApplyDsl(textarea.value);
    }, delay);
  });

  textarea.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      applyNow();
    }
  });

  applyBtn.addEventListener('click', () => applyNow());
  resetBtn.addEventListener('click', () => {
    clearPending();
    opts.onResetValid();
  });

  const setError = (error: FlowDslSyncError | null): void => {
    currentError = error;
    const msgs = opts.getMessages();
    if (error) {
      statusBadge.setAttribute('data-state', 'error');
      statusBadge.textContent = msgs.dslErrorBadge;
      const loc =
        typeof error.line === 'number'
          ? typeof error.column === 'number'
            ? msgs.dslErrorLocationWithColumn
                .replace('{line}', String(error.line))
                .replace('{column}', String(error.column))
            : msgs.dslErrorLocation.replace('{line}', String(error.line))
          : '';
      errorBanner.textContent = `${loc}${error.message}`;
      errorBanner.hidden = false;
      resetBtn.hidden = false;
    } else {
      statusBadge.setAttribute('data-state', 'synced');
      statusBadge.textContent = msgs.dslSynced;
      errorBanner.textContent = '';
      errorBanner.hidden = true;
      resetBtn.hidden = true;
    }
  };

  const refreshLabels = (): void => {
    const msgs = opts.getMessages();
    const editable = opts.getEditable();
    section.setAttribute('aria-label', msgs.dslLabel);
    label.textContent = msgs.dslLabel;
    applyBtn.textContent = msgs.applyDsl;
    resetBtn.textContent = msgs.resetDsl;
    textarea.readOnly = !editable;
    applyBtn.disabled = !editable;
    resetBtn.disabled = !editable;
    statusBadge.textContent = currentError ? msgs.dslErrorBadge : msgs.dslSynced;
    if (currentError) {
      setError(currentError);
    }
  };

  refreshLabels();

  return {
    element: section,
    setText: (text: string) => {
      clearPending();
      lastSyncedText = text;
      if (textarea.value !== text) {
        textarea.value = text;
      }
    },
    getText: () => textarea.value,
    setError,
    hasPendingEdit: () => timer !== null || textarea.value !== lastSyncedText,
    cancelPending: clearPending,
    markSynced: (text?: string) => {
      lastSyncedText = text ?? textarea.value;
    },
    refreshLabels,
    destroy: () => {
      clearPending();
      section.replaceChildren();
    },
  };
}
