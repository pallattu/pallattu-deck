import { Chart } from '@pallattu/charts';
import { applyThemeTokensToElement, type DeckDensity, type DeckThemeTokens } from '@pallattu/deck';
import { Flow } from '@pallattu/flow';
import { Form } from '@pallattu/forms';
import { Table } from '@pallattu/table';
import {
  deriveBrandPalette,
  getContrastRatio,
  injectUiStyles,
  renderBadgeHtml,
  renderCalloutHtml,
  renderStepperHtml,
  type DerivedBrandPalette,
} from '@pallattu/ui';

export interface ThemeBuilderOptions {
  onApplyToSite?: (tokens: DeckThemeTokens, density: DeckDensity) => void;
}

type PresetId = 'slate' | 'editorial-warm' | 'high-contrast' | 'compact-fintech';

interface BuilderState {
  name: string;
  base: 'light' | 'dark';
  density: DeckDensity;
  accent: string;
  surface: string;
  border: string;
  text: string;
  fontFamily: string;
  radius: string;
  paletteKey: 'ocean' | 'emerald' | 'warm' | 'vivid';
}

const PALETTES: Record<BuilderState['paletteKey'], string[]> = {
  ocean: ['#2563eb', '#0891b2', '#6366f1', '#0ea5e9', '#14b8a6', '#8b5cf6'],
  emerald: ['#059669', '#0d9488', '#0284c7', '#65a30d', '#d97706', '#0f766e'],
  warm: ['#c2410c', '#d97706', '#be123c', '#0f766e', '#7c3aed', '#65a30d'],
  vivid: ['#7c3aed', '#db2777', '#2563eb', '#059669', '#ea580c', '#0891b2'],
};

const PRESETS: Record<PresetId, { label: string; state: Partial<BuilderState> }> = {
  slate: {
    label: 'Slate',
    state: {
      name: 'slate-default',
      base: 'light',
      density: 'comfortable',
      accent: '#1d4ed8',
      surface: '#ffffff',
      border: '#cbd5e1',
      text: '#0f172a',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      radius: '8px',
      paletteKey: 'ocean',
    },
  },
  'editorial-warm': {
    label: 'Editorial Warm',
    state: {
      name: 'editorial-warm',
      base: 'light',
      density: 'comfortable',
      accent: '#b45309',
      surface: '#fffbf5',
      border: '#d6c7b2',
      text: '#292018',
      fontFamily: "Georgia, 'Times New Roman', serif",
      radius: '6px',
      paletteKey: 'warm',
    },
  },
  'high-contrast': {
    label: 'High-Contrast',
    state: {
      name: 'high-contrast',
      base: 'light',
      density: 'comfortable',
      accent: '#1d4ed8',
      surface: '#ffffff',
      border: '#0f172a',
      text: '#000000',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      radius: '2px',
      paletteKey: 'ocean',
    },
  },
  'compact-fintech': {
    label: 'Compact Fintech',
    state: {
      name: 'compact-fintech',
      base: 'light',
      density: 'compact',
      accent: '#047857',
      surface: '#ffffff',
      border: '#cbd5e1',
      text: '#0f172a',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      radius: '6px',
      paletteKey: 'emerald',
    },
  },
};

function contrastBadgeHtml(label: string, fg: string, bg: string): string {
  const ratio = getContrastRatio(fg, bg);
  const formatted = `${ratio.toFixed(2)}:1`;
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'Fail';
  const cls = ratio >= 4.5 ? 'tb-contrast-pass' : 'tb-contrast-fail';
  return `<div class="tb-contrast-chip ${cls}"><span>${label}</span><strong>${formatted} (${grade})</strong></div>`;
}

export function mountThemeBuilder(
  container: HTMLElement,
  options: ThemeBuilderOptions = {}
): () => void {
  const state: BuilderState = {
    name: 'acme-brand',
    base: 'light',
    density: 'comfortable',
    accent: '#047857',
    surface: '#ffffff',
    border: '#cbd5e1',
    text: '#0f172a',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    radius: '10px',
    paletteKey: 'emerald',
  };

  let derivedPair: DerivedBrandPalette | null = null;

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'tb-shell';

  // Left: Controls
  const controls = document.createElement('div');
  controls.className = 'tb-controls';
  controls.innerHTML = `
    <div class="tb-presets" role="group" aria-label="Theme presets">
      ${(Object.keys(PRESETS) as PresetId[])
        .map(
          (id) =>
            `<button type="button" class="demo-btn" data-tb-preset="${id}">${PRESETS[id].label}</button>`
        )
        .join('')}
    </div>
    <div class="tb-mode-row" role="group" aria-label="Preview color mode">
      <button type="button" class="demo-btn primary" data-tb-mode="light" aria-pressed="true">Light</button>
      <button type="button" class="demo-btn" data-tb-mode="dark" aria-pressed="false">Dark</button>
      <button type="button" class="demo-btn" data-tb-action="generate-pair">Generate Light + Dark Pair (OKLCH)</button>
    </div>
    <div class="tb-contrast-panel" data-tb-contrast="true" aria-label="WCAG contrast checks"></div>
    <div class="tb-grid">
      <label class="tb-field">
        <span>Theme Name</span>
        <input type="text" data-tb="name" value="${state.name}" />
      </label>
      <label class="tb-field">
        <span>Density</span>
        <select data-tb="density">
          <option value="compact">Compact (30px rows)</option>
          <option value="comfortable" selected>Comfortable (36px rows)</option>
          <option value="spacious">Spacious (44px rows)</option>
        </select>
      </label>
      <label class="tb-field">
        <span>Brand Accent</span>
        <input type="color" data-tb="accent" value="${state.accent}" />
      </label>
      <label class="tb-field">
        <span>Surface</span>
        <input type="color" data-tb="surface" value="${state.surface}" />
      </label>
      <label class="tb-field">
        <span>Border</span>
        <input type="color" data-tb="border" value="${state.border}" />
      </label>
      <label class="tb-field">
        <span>Text</span>
        <input type="color" data-tb="text" value="${state.text}" />
      </label>
      <label class="tb-field">
        <span>Font Family</span>
        <select data-tb="fontFamily">
          <option value="system-ui, -apple-system, sans-serif" selected>System Sans</option>
          <option value="Georgia, 'Times New Roman', serif">Editorial Serif</option>
          <option value="ui-monospace, SFMono-Regular, Menlo, monospace">Technical Mono</option>
        </select>
      </label>
      <label class="tb-field">
        <span>Border Radius</span>
        <select data-tb="radius">
          <option value="2px">Sharp (2px)</option>
          <option value="6px">Balanced (6px)</option>
          <option value="8px">Standard (8px)</option>
          <option value="10px" selected>Rounded (10px)</option>
          <option value="14px">Soft (14px)</option>
        </select>
      </label>
      <label class="tb-field" style="grid-column: 1 / -1;">
        <span>Chart Series Palette</span>
        <select data-tb="paletteKey">
          <option value="ocean">Ocean Blue</option>
          <option value="emerald" selected>Emerald Fintech</option>
          <option value="warm">Warm Terracotta</option>
          <option value="vivid">Vivid Spectrum</option>
        </select>
      </label>
    </div>
    <div class="tb-actions">
      <button type="button" class="demo-btn primary" data-tb-action="apply-site">Apply to Entire Demo</button>
      <button type="button" class="demo-btn" data-tb-action="copy-ts">Copy TypeScript</button>
      <button type="button" class="demo-btn" data-tb-action="copy-css">Copy CSS</button>
    </div>
    <pre class="tb-code" data-tb-code></pre>
  `;

  // Right: Live 5-Package Preview
  const preview = document.createElement('div');
  preview.className = 'tb-preview';
  preview.setAttribute('data-theme', state.base);
  preview.innerHTML = `
    <div class="tb-preview-label">Live Preview (Charts + Table + UI Kit + Flow + Forms)</div>
    <div class="tb-preview-chart" style="height:200px;"></div>
    <div class="tb-preview-table" style="height:200px;"></div>
    <div class="tb-preview-ui" style="display:flex;flex-direction:column;gap:8px;margin-top:4px;"></div>
    <div class="tb-preview-extras">
      <div class="tb-preview-flow" style="height:170px;"></div>
      <div class="tb-preview-form"></div>
    </div>
  `;

  root.append(controls, preview);
  container.appendChild(root);

  injectUiStyles(container.ownerDocument);
  const chartHost = preview.querySelector<HTMLElement>('.tb-preview-chart')!;
  const tableHost = preview.querySelector<HTMLElement>('.tb-preview-table')!;
  const uiHost = preview.querySelector<HTMLElement>('.tb-preview-ui')!;
  const flowHost = preview.querySelector<HTMLElement>('.tb-preview-flow')!;
  const formHost = preview.querySelector<HTMLElement>('.tb-preview-form')!;
  const contrastEl = controls.querySelector<HTMLElement>('[data-tb-contrast]')!;
  const codeEl = controls.querySelector<HTMLElement>('[data-tb-code]')!;

  uiHost.innerHTML =
    `<div class="pui-surface" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">` +
    renderBadgeHtml({ label: 'Active Theme', tone: 'accent', variant: 'solid' }) +
    renderBadgeHtml({ label: 'WCAG AA Ready', tone: 'success', icon: 'check' }) +
    `</div>` +
    renderCalloutHtml({
      title: 'Shared Token Sync',
      body: 'Accent, surface, border, font family, and radius sync across all five products.',
      tone: 'info',
    }) +
    renderStepperHtml({
      ariaLabel: 'Theme preview steps',
      activeId: 'preview',
      steps: [
        { id: 'tokens', label: 'Tokens' },
        { id: 'preview', label: 'Preview' },
        { id: 'export', label: 'Export' },
      ],
    });

  const previewChart = new Chart(chartHost, {
    type: 'stackedBar',
    xField: 'quarter',
    series: [
      { key: 'Core', label: 'Core' },
      { key: 'Addons', label: 'Add-ons' },
      { key: 'Services', label: 'Services' },
    ],
    valueFormat: 'currency',
    data: [
      { quarter: 'Q1', Core: 120000, Addons: 48000, Services: 24000 },
      { quarter: 'Q2', Core: 145000, Addons: 62000, Services: 31000 },
      { quarter: 'Q3', Core: 172000, Addons: 79000, Services: 36000 },
      { quarter: 'Q4', Core: 205000, Addons: 94000, Services: 42000 },
    ],
  });

  const previewRows = [
    { id: '1', account: 'Northwind Bio', tier: 'Enterprise', arr: 184000, growth: 0.24 },
    { id: '2', account: 'Helios Cloud', tier: 'Enterprise', arr: 142000, growth: 0.18 },
    { id: '3', account: 'Kestrel Labs', tier: 'Growth', arr: 78500, growth: 0.31 },
    { id: '4', account: 'Verve Health', tier: 'Growth', arr: 64200, growth: 0.14 },
  ];

  const previewTable = new Table(tableHost, {
    rows: previewRows,
    density: state.density,
    columns: [
      { key: 'account', label: 'Account', width: 150 },
      { key: 'tier', label: 'Tier', width: 100 },
      { key: 'arr', label: 'ARR', type: 'number', valueFormat: 'currency', width: 110 },
      { key: 'growth', label: 'YoY', type: 'number', valueFormat: 'percent', width: 80 },
    ],
  });

  const previewFlow = new Flow(flowHost, {
    direction: 'LR',
    nodes: [
      { id: 'n1', label: 'Ingest', x: 12, y: 42, width: 88, height: 40 },
      { id: 'n2', label: 'Validate', x: 132, y: 42, width: 92, height: 40 },
      { id: 'n3', label: 'Publish', x: 256, y: 42, width: 88, height: 40 },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n2', to: 'n3' },
    ],
    showMinimap: false,
  });

  const previewForm = new Form(formHost, {
    schema: {
      title: 'Approval Note',
      steps: [
        {
          id: 'approve',
          title: 'Sign-off',
          fields: [
            { name: 'owner', type: 'text', label: 'Reviewer', required: true },
            { name: 'decision', type: 'select', label: 'Decision', options: [{ value: 'approve', label: 'Approve' }, { value: 'revise', label: 'Request changes' }] },
          ],
        },
      ],
    },
  });

  let appliedPreviewProps: string[] = [];

  function syncControlInputs(): void {
    controls.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-tb]').forEach((input) => {
      const key = input.dataset.tb as keyof BuilderState;
      input.value = String(state[key]);
    });
    controls.querySelectorAll<HTMLButtonElement>('[data-tb-mode]').forEach((btn) => {
      const active = btn.dataset.tbMode === state.base;
      btn.classList.toggle('primary', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function buildTokens(): DeckThemeTokens {
    return {
      fontFamily: state.fontFamily,
      surface: state.surface,
      border: state.border,
      text: state.text,
      accent: state.accent,
      radius: state.radius,
      chartColors: [...PALETTES[state.paletteKey]],
    };
  }

  function formatTsSnippet(tokens: DeckThemeTokens): string {
    const safeName = state.name.replace(/'/g, '') || 'custom-brand';
    const pairNote = derivedPair
      ? `\n// Derived OKLCH dark pair:\nconst darkAccent = '${derivedPair.dark.accent}';\nconst darkAccentText = '${derivedPair.dark.accentText}';\n`
      : '';
    return `import { Deck, registerTheme } from '@pallattu/deck';

registerTheme({
  name: '${safeName}',
  base: '${state.base}',
  density: '${state.density}',
  tokens: ${JSON.stringify(tokens, null, 2).replace(/\n/g, '\n  ')},
});
${pairNote}
const deck = new Deck({ theme: '${safeName}' }).mount('#app');`;
  }

  function formatCssSnippet(tokens: DeckThemeTokens): string {
    const lines = [
      `:root {`,
      `  --pd-font-family: ${tokens.fontFamily};`,
      `  --pd-surface: ${tokens.surface};`,
      `  --pd-border: ${tokens.border};`,
      `  --pd-text: ${tokens.text};`,
      `  --pd-accent: ${tokens.accent};`,
      `  --pd-radius: ${tokens.radius};`,
      ...(tokens.chartColors ?? []).map((c, idx) => `  --pd-chart-${idx + 1}: ${c};`),
      `}`,
    ];
    if (derivedPair) {
      lines.push(
        `[data-theme="dark"] {`,
        `  --pd-accent: ${derivedPair.dark.accent};`,
        `  --pd-accent-text: ${derivedPair.dark.accentText};`,
        `  --pd-focus: ${derivedPair.dark.focus};`,
        `}`
      );
    }
    return lines.join('\n');
  }

  function syncPreview(): void {
    const tokens = buildTokens();
    preview.setAttribute('data-theme', state.base);
    appliedPreviewProps = applyThemeTokensToElement(preview, tokens, appliedPreviewProps);
    preview.style.background = tokens.surface ?? '#ffffff';
    preview.style.borderColor = tokens.border ?? '#cbd5e1';
    preview.style.borderRadius = tokens.radius ?? '10px';
    preview.style.fontFamily = tokens.fontFamily ?? 'inherit';
    preview.style.color = tokens.text ?? '#0f172a';

    contrastEl.innerHTML =
      contrastBadgeHtml('Text / Surface', state.text, state.surface) +
      contrastBadgeHtml('Button / Accent', '#ffffff', state.accent) +
      contrastBadgeHtml('Accent / Surface', state.accent, state.surface);

    previewChart.resize();
    previewTable.update({
      rows: previewRows,
      density: state.density,
      theme: tokens,
      columns: [
        { key: 'account', label: 'Account', width: 150 },
        { key: 'tier', label: 'Tier', width: 100 },
        { key: 'arr', label: 'ARR', type: 'number', valueFormat: 'currency', width: 110 },
        { key: 'growth', label: 'YoY', type: 'number', valueFormat: 'percent', width: 80 },
      ],
    });
    codeEl.textContent = formatTsSnippet(tokens);
  }

  controls.querySelectorAll<HTMLButtonElement>('[data-tb-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.tbPreset as PresetId;
      const preset = PRESETS[id];
      if (!preset) return;
      Object.assign(state, preset.state);
      derivedPair = deriveBrandPalette(state.accent);
      syncControlInputs();
      syncPreview();
    });
  });

  controls.querySelectorAll<HTMLButtonElement>('[data-tb-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.tbMode === 'dark' ? 'dark' : 'light';
      state.base = nextMode;
      derivedPair = deriveBrandPalette(state.accent);
      if (nextMode === 'dark') {
        state.surface = '#0f172a';
        state.border = '#334155';
        state.text = '#f8fafc';
        state.accent = derivedPair.dark.accent ?? state.accent;
      } else {
        state.surface = derivedPair.light.surface ?? '#ffffff';
        state.border = '#cbd5e1';
        state.text = '#0f172a';
        state.accent = derivedPair.light.accent ?? state.accent;
      }
      syncControlInputs();
      syncPreview();
    });
  });

  controls.querySelector('[data-tb-action="generate-pair"]')?.addEventListener('click', () => {
    derivedPair = deriveBrandPalette(state.accent);
    if (state.base === 'dark') {
      state.surface = '#0f172a';
      state.border = '#334155';
      state.text = '#f8fafc';
      state.accent = derivedPair.dark.accent ?? state.accent;
    } else {
      state.surface = derivedPair.light.surface ?? '#ffffff';
      state.border = '#cbd5e1';
      state.text = '#0f172a';
      state.accent = derivedPair.light.accent ?? state.accent;
    }
    syncControlInputs();
    syncPreview();
    codeEl.textContent = formatCssSnippet(buildTokens());
  });

  controls.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-tb]').forEach((input) => {
    const onInput = () => {
      const key = input.dataset.tb as keyof BuilderState;
      (state as unknown as Record<string, string>)[key] = input.value;
      syncPreview();
    };
    input.addEventListener('input', onInput);
    input.addEventListener('change', onInput);
  });

  controls.querySelector('[data-tb-action="apply-site"]')?.addEventListener('click', () => {
    options.onApplyToSite?.(buildTokens(), state.density);
  });

  controls.querySelector('[data-tb-action="copy-ts"]')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const text = formatTsSnippet(buildTokens());
    codeEl.textContent = text;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
    const orig = btn.textContent;
    btn.textContent = 'Copied TS!';
    setTimeout(() => {
      btn.textContent = orig;
    }, 1500);
  });

  controls.querySelector('[data-tb-action="copy-css"]')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const text = formatCssSnippet(buildTokens());
    codeEl.textContent = text;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
    const orig = btn.textContent;
    btn.textContent = 'Copied CSS!';
    setTimeout(() => {
      btn.textContent = orig;
    }, 1500);
  });

  syncControlInputs();
  syncPreview();

  return () => {
    previewChart.destroy();
    previewTable.destroy();
    previewFlow.destroy();
    previewForm.destroy();
  };
}
