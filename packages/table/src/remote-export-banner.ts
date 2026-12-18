import type { ResolvedTableMessages } from './messages.js';
import type { TableRemoteExportJobState } from './types.js';

export function renderRemoteExportBanner(
  bannerEl: HTMLElement,
  job: TableRemoteExportJobState | null,
  messages: ResolvedTableMessages,
  locale: string | undefined,
  callbacks: {
    onCancel: () => void;
    onRetry: () => void;
    onDismiss: () => void;
  }
): void {
  if (!job) {
    bannerEl.style.display = 'none';
    bannerEl.innerHTML = '';
    return;
  }

  bannerEl.style.display = 'flex';
  bannerEl.innerHTML = '';
  bannerEl.setAttribute('aria-label', messages.remoteExportRegion);
  bannerEl.dataset.ptRemoteExportStatus = job.status;

  const isError = job.status === 'error';
  const isDone = job.status === 'completed';
  bannerEl.style.border = isError
    ? '1px solid #ef4444'
    : isDone
      ? '1px solid rgba(22, 163, 74, 0.45)'
      : '1px solid var(--pd-border, #cbd5e1)';
  bannerEl.style.background = isError
    ? 'color-mix(in srgb, #dc2626 12%, var(--pd-surface, #ffffff))'
    : isDone
      ? 'color-mix(in srgb, #16a34a 10%, var(--pd-surface, #ffffff))'
      : 'var(--pd-surface-subtle, #f8fafc)';
  bannerEl.style.color = 'var(--pd-text, #0f172a)';

  const infoWrap = document.createElement('div');
  infoWrap.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0;max-width:100%';

  const scopeEl = document.createElement('span');
  scopeEl.dataset.ptRemoteExportScope = 'true';
  scopeEl.style.fontWeight = '600';
  scopeEl.textContent = job.scopeSummary;
  infoWrap.appendChild(scopeEl);

  const statusTextEl = document.createElement('span');
  statusTextEl.dataset.ptRemoteExportMessage = 'true';
  if (isError) statusTextEl.setAttribute('role', 'alert');

  if (job.status === 'running') {
    const progressEl = document.createElement('progress');
    progressEl.dataset.ptRemoteExportProgress = 'true';
    progressEl.max = 100;
    if (job.percent !== null) {
      progressEl.value = Math.min(100, Math.max(0, job.percent));
    }
    progressEl.style.cssText = 'width:110px;height:12px;vertical-align:middle';
    infoWrap.appendChild(progressEl);

    const pctText =
      job.percent !== null
        ? `${Math.round(job.percent)}%`
        : job.exportedRows !== null
          ? job.totalRows !== null
            ? `${job.exportedRows.toLocaleString(locale)} / ${job.totalRows.toLocaleString(locale)}`
            : job.exportedRows.toLocaleString(locale)
          : '';
    statusTextEl.textContent = job.message ?? messages.remoteExportRunning(pctText);
  } else if (job.status === 'completed') {
    const rowsText =
      job.exportedRows !== null ? job.exportedRows.toLocaleString(locale) : '';
    statusTextEl.textContent = job.message ?? messages.remoteExportCompleted(rowsText);
  } else if (job.status === 'cancelled') {
    statusTextEl.textContent = job.message ?? messages.remoteExportCancelled;
  } else {
    statusTextEl.textContent = job.message ?? messages.remoteExportFailed('');
  }
  infoWrap.appendChild(statusTextEl);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px';

  if (job.status === 'running') {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'pd-btn';
    cancelBtn.dataset.ptRemoteExportCancel = 'true';
    cancelBtn.textContent = messages.remoteExportCancel;
    cancelBtn.addEventListener('click', callbacks.onCancel);
    actions.appendChild(cancelBtn);
  } else {
    if (job.status === 'cancelled' || job.status === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'pd-btn';
      retryBtn.dataset.ptRemoteExportRetry = 'true';
      retryBtn.textContent = messages.remoteExportRetry;
      retryBtn.addEventListener('click', callbacks.onRetry);
      actions.appendChild(retryBtn);
    }
    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'pd-btn';
    dismissBtn.dataset.ptRemoteExportDismiss = 'true';
    dismissBtn.textContent = messages.remoteExportDismiss;
    dismissBtn.addEventListener('click', callbacks.onDismiss);
    actions.appendChild(dismissBtn);
  }

  bannerEl.append(infoWrap, actions);
}
