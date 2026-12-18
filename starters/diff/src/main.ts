import {
  PallattuDiff,
  applyTableDiffDecisions,
  diffJson,
  diffTable,
  diffText,
} from '@pallattu/diff';

const OLD_ROWS = [
  { id: 'SKU-101', product: 'Cloud Starter', price: 49, region: 'US-East' },
  { id: 'SKU-102', product: 'Team Seats', price: 199, region: 'EU-West' },
  { id: 'SKU-103', product: 'Legacy Add-on', price: 29, region: 'US-West' },
];

const NEW_ROWS = [
  { id: 'SKU-101', product: 'Cloud Starter', price: 59, region: 'US-East' },
  { id: 'SKU-102', product: 'Team Seats', price: 199, region: 'EU-West' },
  { id: 'SKU-104', product: 'Enterprise SLA', price: 499, region: 'Global' },
];

const tableDiff = diffTable(OLD_ROWS, NEW_ROWS, { keyField: 'id' });
const jsonDiff = diffJson(
  { theme: 'light', pagination: { pageSize: 25 }, exportCsv: true },
  { theme: 'dark', pagination: { pageSize: 50 }, exportXlsx: true }
);
const textDiff = diffText(
  'SELECT region, SUM(revenue) AS total\nFROM orders\nGROUP BY region;',
  'SELECT region, SUM(revenue) AS net_total, COUNT(*) AS orders\nFROM orders\nWHERE status = \'open\'\nGROUP BY region;'
);

const host = document.getElementById('diff-mount');
const statusEl = document.getElementById('diff-status');
const previewEl = document.getElementById('diff-preview');
const themeBtn = document.getElementById('toggle-theme');

if (host) {
  let theme: 'light' | 'dark' = 'light';

  const updatePreview = (viewer: PallattuDiff): void => {
    const state = viewer.getState();
    if (statusEl) {
      statusEl.textContent = `Accepted: ${state.acceptedCount} | Rejected: ${state.rejectedCount} | Pending: ${state.pendingCount}`;
    }
    if (previewEl) {
      if (state.diff.kind === 'table') {
        const merged = applyTableDiffDecisions(OLD_ROWS, state.diff, state.decisions);
        previewEl.textContent = JSON.stringify(merged, null, 2);
      } else {
        previewEl.textContent = `Summary: +${state.diff.summary.added} -${state.diff.summary.removed} ~${state.diff.summary.modified}`;
      }
    }
  };

  const viewer = new PallattuDiff(host, {
    diff: tableDiff,
    layout: 'side-by-side',
    showApprovals: true,
    theme,
    onDecisionChange: () => updatePreview(viewer),
  });

  updatePreview(viewer);

  document.getElementById('btn-mode-table')?.addEventListener('click', () => {
    viewer.setDiff(tableDiff);
    updatePreview(viewer);
  });
  document.getElementById('btn-mode-json')?.addEventListener('click', () => {
    viewer.setDiff(jsonDiff);
    updatePreview(viewer);
  });
  document.getElementById('btn-mode-text')?.addEventListener('click', () => {
    viewer.setDiff(textDiff);
    updatePreview(viewer);
  });
  themeBtn?.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
    viewer.setTheme(theme);
  });
}
