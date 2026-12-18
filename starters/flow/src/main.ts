import { PallattuFlowEditor } from '@pallattu/flow/editor';

const host = document.getElementById('flow-editor');
const statusEl = document.getElementById('flow-status');
const themeBtn = document.getElementById('toggle-theme');

if (host) {
  let theme: 'light' | 'dark' = 'light';

  const editor = new PallattuFlowEditor(host, {
    theme,
    direction: 'LR',
    initialDsl: `flow LR
gateway(API Gateway)::gateway --> auth(Auth Service)::service
auth -->|verified| orders[(Orders DB)]::db`,
    showPalette: true,
    showInspector: true,
    showDsl: true,
    onChange: (ev) => {
      if (statusEl) {
        statusEl.textContent = `Last edit (${ev.action}): ${ev.nodes.length} nodes, ${ev.edges.length} edges.`;
      }
    },
    onDslError: (err) => {
      if (statusEl && err) {
        statusEl.textContent = `DSL syntax issue at line ${err.line ?? '?'}: ${err.message}`;
      }
    },
  });

  themeBtn?.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
    editor.update({ theme });
  });
}
