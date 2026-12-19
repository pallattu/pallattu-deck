import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { renderProgressHtml } from './primitives.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiFileUploadItemSpec,
  UiFileUploadSpec,
  UiFileUploadStatus,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiFileUploadItemSpec,
  UiFileUploadSpec,
  UiFileUploadStatus,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiFileCandidate {
  name: string;
  size: number;
  type?: string;
}

export interface UiFileUploadContext {
  signal: AbortSignal;
  onProgress: (percent: number) => void;
}

export interface FileUploadOptions extends UiFileUploadSpec {
  onFilesChange?: (files: UiFileUploadItemSpec[]) => void;
  onUpload?: (fileItem: UiFileUploadItemSpec, rawFile: File | null, ctx: UiFileUploadContext) => Promise<void>;
}

export interface FileUploadElementAttributes {
  label?: string;
  accept?: string;
  multiple?: boolean | string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let uploadCounter = 0;

const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);
const STATUSES = new Set<UiFileUploadStatus>(['queued', 'uploading', 'done', 'error']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateFileUploadSpec(spec: UiFileUploadSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'fileUpload', code: 'INVALID_OBJECT', message: 'FileUpload spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'fileUpload.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'fileUpload.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (spec.maxFileSize !== undefined && (typeof spec.maxFileSize !== 'number' || !Number.isFinite(spec.maxFileSize) || spec.maxFileSize <= 0)) {
    issues.push({ path: 'fileUpload.maxFileSize', code: 'INVALID_NUMBER', message: 'maxFileSize must be positive.' });
  }
  if (spec.maxFiles !== undefined && (typeof spec.maxFiles !== 'number' || !Number.isInteger(spec.maxFiles) || spec.maxFiles < 1)) {
    issues.push({ path: 'fileUpload.maxFiles', code: 'INVALID_NUMBER', message: 'maxFiles must be a positive integer.' });
  }
  if (spec.files !== undefined) {
    if (!Array.isArray(spec.files)) {
      issues.push({ path: 'fileUpload.files', code: 'INVALID_ARRAY', message: 'files must be an array.' });
    } else {
      spec.files.forEach((f, idx) => {
        if (!isRecord(f)) {
          issues.push({ path: `fileUpload.files[${idx}]`, code: 'INVALID_OBJECT', message: 'File item must be an object.' });
          return;
        }
        if (typeof f.id !== 'string' || !f.id.trim()) {
          issues.push({ path: `fileUpload.files[${idx}].id`, code: 'REQUIRED_STRING', message: 'File id is required.' });
        }
        if (typeof f.name !== 'string' || !f.name.trim()) {
          issues.push({ path: `fileUpload.files[${idx}].name`, code: 'REQUIRED_STRING', message: 'File name is required.' });
        }
        if (!STATUSES.has(f.status as UiFileUploadStatus)) {
          issues.push({ path: `fileUpload.files[${idx}].status`, code: 'INVALID_ENUM', message: 'Invalid upload status.' });
        }
      });
    }
  }
  return { valid: issues.length === 0, issues };
}

export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function matchesAcceptPattern(candidate: UiFileCandidate, accept?: string[]): boolean {
  if (!accept || accept.length === 0) return true;
  const nameLower = candidate.name.toLowerCase();
  const mimeLower = (candidate.type ?? '').toLowerCase();
  for (const rawRule of accept) {
    const rule = rawRule.trim().toLowerCase();
    if (!rule) continue;
    if (rule.startsWith('.')) {
      if (nameLower.endsWith(rule)) return true;
    } else if (rule.endsWith('/*')) {
      const prefix = rule.slice(0, -1);
      if (mimeLower.startsWith(prefix)) return true;
    } else if (mimeLower === rule) {
      return true;
    }
  }
  return false;
}

export function validateUploadCandidate(
  candidate: UiFileCandidate,
  options: { accept?: string[]; maxFileSize?: number; currentCount?: number; maxFiles?: number }
): string | null {
  if (typeof options.maxFiles === 'number' && (options.currentCount ?? 0) >= options.maxFiles) {
    return `Maximum file limit (${options.maxFiles}) reached.`;
  }
  if (!matchesAcceptPattern(candidate, options.accept)) {
    return `Unsupported file type for "${candidate.name}".`;
  }
  if (typeof options.maxFileSize === 'number' && candidate.size > options.maxFileSize) {
    return `"${candidate.name}" exceeds maximum size (${formatBytes(options.maxFileSize)}).`;
  }
  return null;
}

/**
 * Renders SSR-ready accessible file upload dropzone and upload queue HTML.
 */
export function renderFileUploadHtml(spec: UiFileUploadSpec): string {
  const baseId = safeId(spec.id) ?? `pui-upload-${++uploadCounter}`;
  const inputId = `${baseId}-input`;
  const acceptAttr = spec.accept && spec.accept.length > 0 ? spec.accept.join(',') : undefined;
  const files = Array.isArray(spec.files) ? spec.files : [];

  const listHtml = files
    .map((item) => {
      const pct = typeof item.progress === 'number' ? Math.max(0, Math.min(100, item.progress)) : item.status === 'done' ? 100 : 0;
      const tone = item.status === 'done' ? 'success' : item.status === 'error' ? 'danger' : 'accent';
      const progressHtml =
        item.status === 'uploading' || item.status === 'done'
          ? renderProgressHtml({
              value: pct,
              max: 100,
              tone,
              showValue: false,
              ariaLabel: `${item.name} upload progress`,
            })
          : '';
      const errHtml = item.error ? `<div class="pui-upload-error" role="alert">${escapeHtml(item.error)}</div>` : '';
      const retryBtn = item.status === 'error'
        ? `<button type="button" class="pui-btn pui-btn--secondary" data-pui-upload-retry="${escapeHtml(item.id)}">Retry</button>`
        : '';
      return (
        `<li class="pui-upload-item" data-pui-file-id="${escapeHtml(item.id)}">` +
        `<div class="pui-upload-item-row"><div class="pui-upload-item-meta">${renderUiIconSvg('file', 16)}` +
        `<span class="pui-upload-item-name">${escapeHtml(item.name)}</span>` +
        `<span class="pui-upload-item-size">(${escapeHtml(formatBytes(item.size))})</span></div>` +
        `<div class="pui-upload-item-actions">${retryBtn}` +
        `<button type="button" class="pui-btn pui-btn--ghost" aria-label="Remove ${escapeHtml(item.name)}" data-pui-upload-remove="${escapeHtml(item.id)}">${renderUiIconSvg('close', 14)}</button>` +
        `</div></div>${progressHtml}${errHtml}</li>`
      );
    })
    .join('');

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-upload',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-upload': 'true',
    })}>` +
    `<div class="pui-upload-dropzone" data-pui-dropzone="true">` +
    `${renderUiIconSvg('upload', 20)}` +
    `<label for="${inputId}" class="pui-upload-title">${escapeHtml(spec.label ?? 'Upload files')}</label>` +
    `${spec.description ? `<span class="pui-upload-desc">${escapeHtml(spec.description)}</span>` : ''}` +
    `<input${renderAttrs({
      id: inputId,
      type: 'file',
      class: 'pui-sr-only',
      accept: acceptAttr,
      multiple: spec.multiple ? true : undefined,
      disabled: spec.disabled ? true : undefined,
      'data-pui-file-input': 'true',
    })}/>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary',
      disabled: spec.disabled ? true : undefined,
      'data-pui-browse': 'true',
    })}>${escapeHtml(spec.buttonLabel ?? 'Browse files')}</button>` +
    `</div>` +
    `<div class="pui-upload-error" role="alert" data-pui-upload-alert="true" hidden></div>` +
    `<ul class="pui-upload-list" aria-live="polite">${listHtml}</ul></div>`
  );
}

export class FileUpload {
  private container: HTMLElement;
  private options: FileUploadOptions;
  private files: UiFileUploadItemSpec[] = [];
  private rawFiles = new Map<string, File | null>();
  private controllers = new Map<string, AbortController>();
  private seq = 0;

  constructor(container: HTMLElement, options: FileUploadOptions) {
    this.container = container;
    this.options = { ...options };
    this.files = (options.files ?? []).map((f) => ({ ...f }));
    this.onClickBound = this.onClick.bind(this);
    this.onChangeBound = this.onInputChange.bind(this);
    this.onDragOverBound = this.onDragOver.bind(this);
    this.onDragLeaveBound = this.onDragLeave.bind(this);
    this.onDropBound = this.onDrop.bind(this);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('change', this.onChangeBound);
    this.container.addEventListener('dragover', this.onDragOverBound);
    this.container.addEventListener('dragleave', this.onDragLeaveBound);
    this.container.addEventListener('drop', this.onDropBound);
    this.render();
  }

  private onClickBound: (ev: MouseEvent) => void;
  private onChangeBound: (ev: Event) => void;
  private onDragOverBound: (ev: DragEvent) => void;
  private onDragLeaveBound: () => void;
  private onDropBound: (ev: DragEvent) => void;

  private render(bannerError?: string): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderFileUploadHtml({ ...this.options, files: this.files });
    const alertEl = this.container.querySelector<HTMLElement>('[data-pui-upload-alert]');
    if (alertEl && bannerError) {
      alertEl.hidden = false;
      alertEl.textContent = bannerError;
    }
  }

  private emitFiles(): void {
    this.options.onFilesChange?.(this.getFiles());
  }

  getFiles(): UiFileUploadItemSpec[] {
    return this.files.map((f) => ({ ...f }));
  }

  addFiles(candidates: Array<File | UiFileCandidate>): UiFileUploadItemSpec[] {
    const errors: string[] = [];
    for (const cand of candidates) {
      const err = validateUploadCandidate(cand, {
        accept: this.options.accept,
        maxFileSize: this.options.maxFileSize,
        currentCount: this.files.length,
        maxFiles: this.options.multiple ? this.options.maxFiles : 1,
      });
      if (err) {
        errors.push(err);
        continue;
      }
      const id = `file-${++this.seq}`;
      const raw = typeof File !== 'undefined' && cand instanceof File ? cand : null;
      const item: UiFileUploadItemSpec = {
        id,
        name: cand.name,
        size: cand.size,
        type: cand.type,
        status: this.options.onUpload ? 'uploading' : 'queued',
        progress: 0,
      };
      this.files.push(item);
      this.rawFiles.set(id, raw);
      if (this.options.onUpload) {
        void this.startUpload(item, raw);
      }
    }
    this.render(errors.join(' ') || undefined);
    this.emitFiles();
    return this.getFiles();
  }

  private async startUpload(item: UiFileUploadItemSpec, raw: File | null): Promise<void> {
    if (!this.options.onUpload) return;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (ctrl) this.controllers.set(item.id, ctrl);
    item.status = 'uploading';
    item.error = undefined;
    item.progress = 0;
    this.render();
    try {
      await this.options.onUpload(item, raw, {
        signal: ctrl?.signal ?? new AbortController().signal,
        onProgress: (pct: number) => {
          const target = this.files.find((f) => f.id === item.id);
          if (!target || target.status !== 'uploading') return;
          target.progress = Math.max(0, Math.min(100, Math.round(pct)));
          this.render();
          this.emitFiles();
        },
      });
      const target = this.files.find((f) => f.id === item.id);
      if (target && !ctrl?.signal.aborted) {
        target.status = 'done';
        target.progress = 100;
        this.render();
        this.emitFiles();
      }
    } catch (err) {
      const target = this.files.find((f) => f.id === item.id);
      if (target && !ctrl?.signal.aborted) {
        target.status = 'error';
        target.error = err instanceof Error ? err.message : String(err);
        this.render();
        this.emitFiles();
      }
    } finally {
      this.controllers.delete(item.id);
    }
  }

  retryFile(id: string): void {
    const item = this.files.find((f) => f.id === id);
    if (!item || !this.options.onUpload) return;
    void this.startUpload(item, this.rawFiles.get(id) ?? null);
  }

  cancelFile(id: string): void {
    this.controllers.get(id)?.abort();
    this.controllers.delete(id);
  }

  removeFile(id: string): void {
    this.cancelFile(id);
    this.rawFiles.delete(id);
    this.files = this.files.filter((f) => f.id !== id);
    this.render();
    this.emitFiles();
  }

  clear(): void {
    for (const ctrl of this.controllers.values()) ctrl.abort();
    this.controllers.clear();
    this.rawFiles.clear();
    this.files = [];
    this.render();
    this.emitFiles();
  }

  private onClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('[data-pui-browse]')) {
      const input = this.container.querySelector<HTMLInputElement>('[data-pui-file-input]');
      input?.click();
      return;
    }
    const retryBtn = target?.closest<HTMLElement>('[data-pui-upload-retry]');
    if (retryBtn) {
      this.retryFile(retryBtn.getAttribute('data-pui-upload-retry') ?? '');
      return;
    }
    const remBtn = target?.closest<HTMLElement>('[data-pui-upload-remove]');
    if (remBtn) {
      this.removeFile(remBtn.getAttribute('data-pui-upload-remove') ?? '');
    }
  }

  private onInputChange(ev: Event): void {
    const input = ev.target as HTMLInputElement | null;
    if (!input || !input.matches('[data-pui-file-input]') || !input.files) return;
    this.addFiles(Array.from(input.files));
    input.value = '';
  }

  private onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.container.querySelector('[data-pui-dropzone]')?.setAttribute('data-dragover', 'true');
  }

  private onDragLeave(): void {
    this.container.querySelector('[data-pui-dropzone]')?.removeAttribute('data-dragover');
  }

  private onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.container.querySelector('[data-pui-dropzone]')?.removeAttribute('data-dragover');
    if (ev.dataTransfer?.files?.length) {
      this.addFiles(Array.from(ev.dataTransfer.files));
    }
  }

  update(nextOptions: Partial<FileUploadOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    if (nextOptions.files) {
      this.files = nextOptions.files.map((f) => ({ ...f }));
    }
    this.render();
  }

  destroy(): void {
    for (const ctrl of this.controllers.values()) ctrl.abort();
    this.controllers.clear();
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('change', this.onChangeBound);
    this.container.removeEventListener('dragover', this.onDragOverBound);
    this.container.removeEventListener('dragleave', this.onDragLeaveBound);
    this.container.removeEventListener('drop', this.onDropBound);
    this.container.innerHTML = '';
  }
}

export class FileUploadElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'accept', 'multiple', 'theme', 'dir', 'config'];
  }
  private _ctrl: FileUpload | null = null;
  private _opts: FileUploadOptions | null = null;
  set options(next: FileUploadOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): FileUploadOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) this._opts = { ...(this._opts ?? {}), files: this._ctrl.getFiles() };
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiFileUploadSpec>>(rawCfg) : null;
    const acceptAttr = this.getAttribute('accept');
    const opts: FileUploadOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      ...(this.getAttribute('label') ? { label: this.getAttribute('label')! } : {}),
      ...(acceptAttr ? { accept: acceptAttr.split(',').map((s) => s.trim()).filter(Boolean) } : {}),
      ...(this.hasAttribute('multiple') ? { multiple: this.getAttribute('multiple') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new FileUpload(this, opts);
  }
}

export function registerFileUploadElement(tagName = 'pallattu-file-upload'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, FileUploadElement);
}

/** @deprecated Use `FileUpload` instead. */
export { FileUpload as PallattuFileUpload };
/** @deprecated Use `FileUploadElement` instead. */
export { FileUploadElement as PallattuFileUploadElement };
/** @deprecated Use `registerFileUploadElement` instead. */
export { registerFileUploadElement as registerPallattuFileUploadElement };
/** @deprecated Use `FileUploadOptions` instead. */
export type PallattuFileUploadOptions = FileUploadOptions;
/** @deprecated Use `FileUploadElementAttributes` instead. */
export type PallattuFileUploadElementAttributes = FileUploadElementAttributes;
