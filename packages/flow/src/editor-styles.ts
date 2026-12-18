export const FLOW_EDITOR_STYLE_ID = 'pallattu-flow-editor-styles';

const FLOW_EDITOR_CSS = `
.pfe-root {
  --pfe-bg: var(--pd-surface, #ffffff);
  --pfe-bg-subtle: var(--pd-surface-subtle, #f8fafc);
  --pfe-border: var(--pd-border, #cbd5e1);
  --pfe-text: var(--pd-text, #0f172a);
  --pfe-text-muted: var(--pd-text-muted, #475569);
  --pfe-accent: var(--pd-accent, #1d4ed8);
  --pfe-accent-surface: #eff6ff;
  --pfe-accent-text: #1e40af;
  --pfe-accent-contrast: #ffffff;
  --pfe-danger: #b91c1c;
  --pfe-danger-bg: #fef2f2;
  --pfe-danger-border: #fca5a5;
  --pfe-success: #065f46;
  --pfe-success-bg: #ecfdf5;
  --pfe-radius: var(--pd-radius, 8px);
  box-sizing: border-box;
  font-family: var(--pd-font-family, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
  color: var(--pfe-text);
  background: var(--pfe-bg);
  border: 1px solid var(--pfe-border);
  border-radius: var(--pfe-radius);
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 540px;
  font-size: 13px;
  line-height: 1.4;
  overflow: hidden;
  position: relative;
  container-type: inline-size;
  container-name: pfe-editor;
}
.pfe-root [hidden] {
  display: none !important;
}
.pfe-root *, .pfe-root *::before, .pfe-root *::after {
  box-sizing: border-box;
}
[data-theme="dark"] .pfe-root,
.pfe-root[data-theme="dark"] {
  --pfe-bg: var(--pd-surface, #0f172a);
  --pfe-bg-subtle: var(--pd-surface-subtle, #1e293b);
  --pfe-border: var(--pd-border, #334155);
  --pfe-text: var(--pd-text, #f8fafc);
  --pfe-text-muted: var(--pd-text-muted, #cbd5e1);
  --pfe-accent: var(--pd-accent, #60a5fa);
  --pfe-accent-surface: rgba(59, 130, 246, 0.18);
  --pfe-accent-text: #93c5fd;
  --pfe-accent-contrast: #0f172a;
  --pfe-danger: #fecaca;
  --pfe-danger-bg: rgba(127, 29, 29, 0.35);
  --pfe-danger-border: #ef4444;
  --pfe-success: #a7f3d0;
  --pfe-success-bg: rgba(6, 78, 59, 0.35);
}
.pfe-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--pfe-bg-subtle);
  border-bottom: 1px solid var(--pfe-border);
}
.pfe-toolbar-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.pfe-btn {
  appearance: none;
  border: 1px solid var(--pfe-border);
  background: var(--pfe-bg);
  color: var(--pfe-text);
  border-radius: 6px;
  padding: 5px 10px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  line-height: 1.3;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: center;
}
.pfe-btn:hover:not(:disabled) {
  border-color: var(--pfe-accent);
  background: var(--pfe-accent-surface);
}
.pfe-btn:focus-visible {
  outline: 2px solid var(--pfe-accent);
  outline-offset: 2px;
}
.pfe-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pfe-btn[aria-pressed="true"] {
  border-color: var(--pfe-accent);
  background: var(--pfe-accent-surface);
  color: var(--pfe-accent-text);
}
.pfe-btn-primary {
  background: var(--pfe-accent);
  border-color: var(--pfe-accent);
  color: var(--pfe-accent-contrast);
}
.pfe-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--pfe-accent);
}
.pfe-btn-danger {
  border-color: var(--pfe-danger-border);
  color: var(--pfe-danger);
  background: var(--pfe-danger-bg);
}
.pfe-body {
  display: grid;
  grid-template-columns: 208px minmax(0, 1fr) 264px;
  flex: 1 1 auto;
  min-height: 460px;
}
.pfe-body[data-has-palette="false"][data-has-inspector="true"] {
  grid-template-columns: minmax(0, 1fr) 264px;
}
.pfe-body[data-has-palette="true"][data-has-inspector="false"] {
  grid-template-columns: 208px minmax(0, 1fr);
}
.pfe-body[data-has-palette="false"][data-has-inspector="false"] {
  grid-template-columns: minmax(0, 1fr);
}
.pfe-palette {
  border-inline-end: 1px solid var(--pfe-border);
  background: var(--pfe-bg-subtle);
  padding: 10px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pfe-panel-title {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--pfe-text);
  letter-spacing: 0.01em;
}
.pfe-palette-group-title {
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--pfe-text-muted);
}
.pfe-palette-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.pfe-palette-item {
  appearance: none;
  border: 1px solid var(--pfe-border);
  background: var(--pfe-bg);
  color: var(--pfe-text);
  border-radius: 6px;
  padding: 7px 6px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: grab;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  text-align: center;
  min-height: 54px;
}
.pfe-palette-item:hover {
  border-color: var(--pfe-accent);
  background: var(--pfe-accent-surface);
}
.pfe-palette-item:focus-visible {
  outline: 2px solid var(--pfe-accent);
  outline-offset: 2px;
}
.pfe-palette-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.pfe-palette-item svg {
  flex-shrink: 0;
}
.pfe-palette-item span {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.pfe-center {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--pfe-bg);
}
.pfe-canvas-host {
  flex: 1 1 340px;
  min-height: 320px;
  position: relative;
  display: flex;
  flex-direction: column;
}
.pfe-canvas-host > .pf-root {
  border: none;
  border-radius: 0;
  flex: 1 1 auto;
}
.pfe-canvas-host[data-drop-active="true"]::after {
  content: '';
  position: absolute;
  inset: 4px;
  border: 2px dashed var(--pfe-accent);
  border-radius: 6px;
  pointer-events: none;
  z-index: 5;
}
.pfe-dsl-pane {
  border-top: 1px solid var(--pfe-border);
  background: var(--pfe-bg-subtle);
  padding: 8px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pfe-dsl-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pfe-dsl-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pfe-dsl-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--pfe-text);
}
.pfe-status-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--pfe-success-bg);
  color: var(--pfe-success);
  border: 1px solid transparent;
}
.pfe-status-badge[data-state="error"] {
  background: var(--pfe-danger-bg);
  color: var(--pfe-danger);
  border-color: var(--pfe-danger-border);
}
.pfe-dsl-textarea {
  width: 100%;
  min-height: 108px;
  max-height: 220px;
  resize: vertical;
  padding: 8px 10px;
  border: 1px solid var(--pfe-border);
  border-radius: 6px;
  background: var(--pfe-bg);
  color: var(--pfe-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.45;
}
.pfe-dsl-textarea:focus-visible {
  outline: 2px solid var(--pfe-accent);
  outline-offset: 1px;
}
.pfe-dsl-error {
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid var(--pfe-danger-border);
  background: var(--pfe-danger-bg);
  color: var(--pfe-danger);
  font-size: 12px;
  font-weight: 500;
}
.pfe-inspector {
  border-inline-start: 1px solid var(--pfe-border);
  background: var(--pfe-bg-subtle);
  padding: 10px 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pfe-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pfe-field-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--pfe-text-muted);
  overflow-wrap: anywhere;
}
.pfe-input,
.pfe-select {
  width: 100%;
  padding: 5px 8px;
  border: 1px solid var(--pfe-border);
  border-radius: 6px;
  background: var(--pfe-bg);
  color: var(--pfe-text);
  font: inherit;
  font-size: 12.5px;
}
.pfe-input:focus-visible,
.pfe-select:focus-visible {
  outline: 2px solid var(--pfe-accent);
  outline-offset: 1px;
}
.pfe-checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--pfe-text);
  cursor: pointer;
}
.pfe-swatch-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pfe-swatch {
  appearance: none;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 2px solid var(--pfe-border);
  background: var(--pfe-bg);
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--pfe-text);
}
.pfe-swatch[aria-pressed="true"] {
  border-color: var(--pfe-text);
  box-shadow: 0 0 0 2px var(--pfe-accent);
}
.pfe-swatch:focus-visible {
  outline: 2px solid var(--pfe-accent);
  outline-offset: 2px;
}
.pfe-coord-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.pfe-move-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.pfe-hint {
  margin: 0;
  font-size: 12px;
  color: var(--pfe-text-muted);
  overflow-wrap: anywhere;
}
.pfe-doc-error,
.pfe-reconnect-error {
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid var(--pfe-danger-border);
  background: var(--pfe-danger-bg);
  color: var(--pfe-danger);
  font-size: 12px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.pfe-doc-error {
  margin: 0;
  border-radius: 0;
  border-left: none;
  border-right: none;
  border-top: none;
}
.pfe-dirty-badge[data-dirty="true"] {
  background: #fef3c7;
  color: #92400e;
  border-color: #f59e0b;
}
[data-theme="dark"] .pfe-dirty-badge[data-dirty="true"],
.pfe-root[data-theme="dark"] .pfe-dirty-badge[data-dirty="true"] {
  background: rgba(180, 83, 9, 0.32);
  color: #fde68a;
  border-color: #d97706;
}
.pfe-ports-section,
.pfe-endpoints-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--pfe-border);
}
.pfe-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.pfe-port-card {
  border: 1px solid var(--pfe-border);
  border-radius: 6px;
  background: var(--pfe-bg);
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pfe-port-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--pfe-text-muted);
}
.pfe-port-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.pfe-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pfe-btn-compact {
  padding: 2px 6px;
  min-height: 22px;
  font-size: 11px;
}
.pfe-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@container pfe-editor (max-width: 960px) {
  .pfe-body {
    grid-template-columns: 176px minmax(0, 1fr) 220px;
  }
  .pfe-body[data-has-palette="false"][data-has-inspector="true"] {
    grid-template-columns: minmax(0, 1fr) 220px;
  }
  .pfe-body[data-has-palette="true"][data-has-inspector="false"] {
    grid-template-columns: 176px minmax(0, 1fr);
  }
}
@container pfe-editor (max-width: 760px) {
  .pfe-body,
  .pfe-body[data-has-palette="false"][data-has-inspector="true"],
  .pfe-body[data-has-palette="true"][data-has-inspector="false"],
  .pfe-body[data-has-palette="false"][data-has-inspector="false"] {
    grid-template-columns: minmax(0, 1fr);
  }
  .pfe-palette {
    border-inline-end: none;
    border-bottom: 1px solid var(--pfe-border);
    max-height: 200px;
  }
  .pfe-inspector {
    border-inline-start: none;
    border-top: 1px solid var(--pfe-border);
  }
  .pfe-canvas-host {
    min-height: 280px;
    min-width: 0;
    width: 100%;
  }
}
`;

export function ensureFlowEditorStyles(target?: Document | ShadowRoot): HTMLStyleElement | null {
  if (typeof document === 'undefined') return null;
  const doc = target && 'head' in target ? target : document;
  const container: Document | ShadowRoot = target ?? doc;
  const existing =
    'getElementById' in container
      ? container.getElementById(FLOW_EDITOR_STYLE_ID)
      : (container as ShadowRoot).querySelector(`#${FLOW_EDITOR_STYLE_ID}`);
  if (existing) return existing as HTMLStyleElement;
  const owner = 'createElement' in container ? container : doc;
  const style = owner.createElement('style');
  style.id = FLOW_EDITOR_STYLE_ID;
  style.textContent = FLOW_EDITOR_CSS;
  if ('head' in container && container.head) {
    container.head.appendChild(style);
  } else if ('appendChild' in container) {
    container.appendChild(style);
  } else if (doc.head) {
    doc.head.appendChild(style);
  }
  return style;
}
