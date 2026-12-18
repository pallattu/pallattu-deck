import { formatTableCellValue, withTableLocale } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import type {
  TableColumnProfile,
  TableColumnProfileBin,
  TableColumnProfileFrequentValue,
} from './types.js';

export interface ColumnProfileDialogHandle {
  close: (restoreFocus?: boolean) => void;
}

export interface OpenColumnProfileDialogParams {
  rootEl: HTMLElement;
  profile: TableColumnProfile;
  messages: ResolvedTableMessages;
  locale?: string;
  restoreFocusTo?: HTMLElement | null;
  onApplyValueFilter: (entry: TableColumnProfileFrequentValue) => void;
  onApplyBinFilter: (bin: TableColumnProfileBin) => void;
  onClosed?: () => void;
}

function formatNum(value: number, locale?: string): string {
  return formatTableCellValue(value, withTableLocale({ type: 'number', decimals: Number.isInteger(value) ? 0 : 2 }, locale));
}

/**
 * Opens an accessible modal dialog presenting column statistics, remote loaded-only notices,
 * derived-field metadata, and one-click filter actions for frequent values or interval bins.
 */
export function openColumnProfileDialog(
  params: OpenColumnProfileDialogParams
): ColumnProfileDialogHandle {
  const { rootEl, profile, messages, locale, restoreFocusTo } = params;

  const backdrop = document.createElement('div');
  backdrop.dataset.ptColumnProfileDialog = 'true';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', messages.profileDialogTitle(profile.columnLabel));
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:85;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,0.45);box-sizing:border-box';

  const card = document.createElement('div');
  card.style.cssText = [
    'width:min(560px, 100%)',
    'max-height:85vh',
    'overflow:auto',
    'display:flex',
    'flex-direction:column',
    'gap:12px',
    'padding:16px',
    'border-radius:8px',
    'border:1px solid var(--pd-border, #cbd5e1)',
    'background:var(--pd-surface, #ffffff)',
    'color:var(--pd-text, #0f172a)',
    'box-shadow:0 18px 40px rgba(15,23,42,0.22)',
    'box-sizing:border-box',
    'font-size:13px',
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';

  const titleWrap = document.createElement('div');
  titleWrap.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
  const titleEl = document.createElement('h3');
  titleEl.style.cssText = 'margin:0;font-size:15px;font-weight:600';
  titleEl.textContent = messages.profileDialogTitle(profile.columnLabel);
  titleWrap.appendChild(titleEl);

  if (profile.isDerived) {
    const derivedBadge = document.createElement('span');
    derivedBadge.dataset.ptProfileDerived = 'true';
    derivedBadge.style.cssText =
      'padding:2px 6px;border-radius:4px;font-size:11px;font-weight:600;background:rgba(37,99,235,0.12);color:var(--pd-accent, #2563eb)';
    derivedBadge.textContent = messages.profileDerivedBadge;
    titleWrap.appendChild(derivedBadge);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pd-btn';
  closeBtn.dataset.ptProfileClose = 'true';
  closeBtn.textContent = messages.profileClose;

  header.append(titleWrap, closeBtn);
  card.appendChild(header);

  if (profile.isRemoteLoadedOnly) {
    const notice = document.createElement('div');
    notice.dataset.ptProfileRemoteNotice = 'true';
    notice.setAttribute('role', 'note');
    notice.style.cssText =
      'padding:8px 10px;border-radius:6px;font-size:12px;border:1px solid rgba(217,119,6,0.4);background:rgba(245,158,11,0.12);color:var(--pd-text, #0f172a)';
    notice.textContent = messages.profileRemoteLoadedOnlyNotice(
      String(profile.totalRows),
      typeof profile.remoteTotalRows === 'number' ? String(profile.remoteTotalRows) : ''
    );
    card.appendChild(notice);
  }

  const statsGrid = document.createElement('div');
  statsGrid.dataset.ptProfileStats = 'true';
  statsGrid.style.cssText =
    'display:grid;grid-template-columns:repeat(auto-fit, minmax(110px, 1fr));gap:8px';

  const statItems: Array<{ label: string; value: string; key: string }> = [
    { key: 'total', label: messages.profileTotalRowsLabel, value: String(profile.totalRows) },
    { key: 'non-missing', label: messages.profileNonMissingLabel, value: String(profile.nonMissingCount) },
    { key: 'missing', label: messages.profileMissingLabel, value: String(profile.missingCount) },
    { key: 'distinct', label: messages.profileDistinctLabel, value: String(profile.distinctCount) },
  ];

  if (profile.numeric) {
    statItems.push(
      { key: 'min', label: messages.profileMinLabel, value: formatNum(profile.numeric.min, locale) },
      { key: 'max', label: messages.profileMaxLabel, value: formatNum(profile.numeric.max, locale) },
      { key: 'mean', label: messages.profileMeanLabel, value: formatNum(profile.numeric.mean, locale) },
      { key: 'median', label: messages.profileMedianLabel, value: formatNum(profile.numeric.median, locale) }
    );
  } else if (profile.date) {
    statItems.push(
      { key: 'min', label: messages.profileMinLabel, value: profile.date.minLabel },
      { key: 'max', label: messages.profileMaxLabel, value: profile.date.maxLabel }
    );
  }

  for (const stat of statItems) {
    const box = document.createElement('div');
    box.dataset.ptProfileStat = stat.key;
    box.style.cssText =
      'padding:6px 8px;border-radius:6px;border:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface-subtle, #f8fafc)';
    const l = document.createElement('div');
    l.style.cssText = 'font-size:11px;color:var(--pd-text-muted, #64748b)';
    l.textContent = stat.label;
    const v = document.createElement('div');
    v.style.cssText = 'font-size:13px;font-weight:600;margin-top:2px';
    v.textContent = stat.value;
    box.append(l, v);
    statsGrid.appendChild(box);
  }
  card.appendChild(statsGrid);

  if (profile.bins.length > 0) {
    const binsSection = document.createElement('div');
    const heading = document.createElement('div');
    heading.style.cssText = 'font-size:12px;font-weight:600;margin-bottom:6px';
    heading.textContent = messages.profileIntervalsHeading;
    binsSection.appendChild(heading);

    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    for (const bin of profile.bins) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border-radius:4px;border:1px solid var(--pd-border, #e2e8f0)';
      const label = document.createElement('span');
      label.textContent = `${bin.label} (${bin.count})`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pd-btn';
      btn.dataset.ptProfileFilterBin = bin.label;
      btn.disabled = bin.count === 0;
      btn.textContent = messages.profileApplyFilterAction;
      btn.addEventListener('click', () => {
        close(true);
        params.onApplyBinFilter(bin);
      });
      row.append(label, btn);
      list.appendChild(row);
    }
    binsSection.appendChild(list);
    card.appendChild(binsSection);
  }

  if (profile.frequentValues.length > 0) {
    const freqSection = document.createElement('div');
    const heading = document.createElement('div');
    heading.style.cssText = 'font-size:12px;font-weight:600;margin-bottom:6px';
    heading.textContent = messages.profileFrequentValuesHeading;
    freqSection.appendChild(heading);

    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    for (const entry of profile.frequentValues) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border-radius:4px;border:1px solid var(--pd-border, #e2e8f0)';
      const label = document.createElement('span');
      label.textContent = `${entry.label} (${entry.count}, ${entry.percent}%)`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pd-btn';
      btn.dataset.ptProfileFilterValue = entry.isMissing ? '__missing__' : entry.label;
      btn.textContent = messages.profileApplyFilterAction;
      btn.addEventListener('click', () => {
        close(true);
        params.onApplyValueFilter(entry);
      });
      row.append(label, btn);
      list.appendChild(row);
    }
    freqSection.appendChild(list);
    card.appendChild(freqSection);
  }

  let closed = false;
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close(true);
    }
  };
  const close = (restoreFocus = true): void => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    if (restoreFocus && restoreFocusTo && restoreFocusTo.isConnected) {
      restoreFocusTo.focus();
    }
    params.onClosed?.();
  };

  closeBtn.addEventListener('click', () => close(true));
  backdrop.addEventListener('mousedown', (ev) => {
    if (ev.target === backdrop) close(true);
  });
  window.addEventListener('keydown', onKeyDown, true);

  backdrop.appendChild(card);
  rootEl.appendChild(backdrop);
  closeBtn.focus();

  return { close };
}
