import {
  PallattuAccordion,
  PallattuStepper,
  PallattuTabs,
  createThemeCss,
  injectUiStyles,
  mapHostPaletteToTokens,
  registerPallattuAccordionElement,
  registerPallattuStepperElement,
  registerPallattuTabsElement,
  renderBadgeHtml,
  renderCalloutHtml,
  renderCardGridHtml,
  renderEmptyStateHtml,
  renderStatStripHtml,
  type PallattuAccordionElement,
  type PallattuStepperElement,
  type PallattuTabsElement,
  type UiCardGridSpec,
  type UiThemeTokens,
} from '@pallattu/ui';

let initialized = false;

const PALETTES: Record<string, { label: string; light: Partial<UiThemeTokens>; dark: Partial<UiThemeTokens> }> = {
  blue: {
    label: 'Default Blue',
    light: {},
    dark: {},
  },
  indigo: {
    label: 'Indigo Brand',
    light: mapHostPaletteToTokens({
      accent: '#4338ca',
      accentSurface: '#eef2ff',
      accentText: '#3730a3',
      radius: 14,
    }),
    dark: mapHostPaletteToTokens(
      {
        accent: '#4f46e5',
        accentSurface: '#1e1b4b',
        accentText: '#c7d2fe',
        focus: '#818cf8',
        radius: 14,
      },
      'dark',
    ),
  },
  emerald: {
    label: 'Emerald Brand',
    light: mapHostPaletteToTokens({
      accent: '#047857',
      accentSurface: '#ecfdf5',
      accentText: '#065f46',
      radius: 6,
    }),
    dark: mapHostPaletteToTokens(
      {
        accent: '#059669',
        accentSurface: '#064e3b',
        accentText: '#a7f3d0',
        focus: '#34d399',
        radius: 6,
      },
      'dark',
    ),
  },
};

export function initStandaloneUi(): void {
  if (initialized) return;
  const primitivesHost = document.getElementById('standalone-ui-primitives');
  const tabsHost = document.getElementById('standalone-ui-tabs');
  const accordionHost = document.getElementById('standalone-ui-accordion');
  const stepperHost = document.getElementById('standalone-ui-stepper');
  if (!primitivesHost || !tabsHost || !accordionHost || !stepperHost) return;
  initialized = true;

  injectUiStyles(document);
  registerPallattuTabsElement();
  registerPallattuAccordionElement();
  registerPallattuStepperElement();

  // 1. Primitives & Token Bridge Demo
  const gridSpec: UiCardGridSpec = {
    columns: 2,
    ariaLabel: 'Equipment inventory cards',
    cards: [
      {
        id: 'asset-104',
        title: 'Thermal Camera #104',
        subtitle: 'Field Kit · North Hub',
        href: '#example/standalone-ui-primitives',
        tone: 'success',
        badge: { label: 'Ready', tone: 'success', icon: 'check' },
        body: 'Calibrated and inspected for outdoor deployment.',
        meta: [
          { label: 'Custodian', value: 'Nadia Patel' },
          { label: 'Next Check', value: 'Jan 18' },
        ],
        actions: [
          { label: 'Assign', variant: 'primary', dataAction: 'assign-104' },
          { label: 'Inspect', variant: 'secondary', href: '#example/standalone-ui-primitives' },
        ],
      },
      {
        id: 'asset-209',
        title: 'Gateway Sensor #209',
        subtitle: 'Telemetry Unit · West Hub',
        tone: 'warning',
        badge: { label: 'Calibration Due', tone: 'warning', icon: 'warning' },
        body: 'Battery replacement scheduled before next site rotation.',
        meta: [
          { label: 'Custodian', value: 'Marco Silva' },
          { label: 'Priority', value: 'High', tone: 'warning' },
        ],
        actions: [
          { label: 'Schedule Check', variant: 'secondary', dataAction: 'check-209' },
        ],
      },
    ],
  };

  primitivesHost.innerHTML = `
    <style id="ui-demo-token-override"></style>
    <div id="ui-primitives-scope" style="display:flex;flex-direction:column;gap:14px;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span style="font-size:12px;font-weight:600;color:var(--text-muted);">Token Bridge Preset:</span>
        <button type="button" class="demo-btn" data-ui-palette="blue">Default Blue</button>
        <button type="button" class="demo-btn" data-ui-palette="indigo">Indigo (14px radius)</button>
        <button type="button" class="demo-btn" data-ui-palette="emerald">Emerald (6px radius)</button>
        <span id="ui-primitives-status" style="font-size:12px;color:var(--text-muted);margin-left:auto;">Click any card action or switch tokens.</span>
      </div>
      <div id="ui-primitives-stats"></div>
      <div id="ui-primitives-badges" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;"></div>
      <div id="ui-primitives-callouts" style="display:flex;flex-direction:column;gap:8px;"></div>
      <div id="ui-primitives-cards"></div>
      <div id="ui-primitives-empty"></div>
    </div>
  `;

  const overrideStyleEl = document.getElementById('ui-demo-token-override') as HTMLStyleElement;
  const primStatusEl = document.getElementById('ui-primitives-status')!;

  document.getElementById('ui-primitives-stats')!.innerHTML = renderStatStripHtml({
    ariaLabel: 'Fleet KPI strip',
    columns: 3,
    items: [
      { label: 'Available Units', value: '48', delta: '+6 this week', deltaDirection: 'up', tone: 'success' },
      { label: 'Pending Inspection', value: '5', delta: '2 overdue', deltaDirection: 'down', tone: 'warning' },
      { label: 'Uptime SLA', value: '99.8%', delta: 'Steady', deltaDirection: 'flat', tone: 'info' },
    ],
  });

  document.getElementById('ui-primitives-badges')!.innerHTML = [
    renderBadgeHtml({ label: 'Neutral', tone: 'neutral', dot: true }),
    renderBadgeHtml({ label: 'Accent', tone: 'accent', variant: 'solid' }),
    renderBadgeHtml({ label: 'Synced', tone: 'info', icon: 'info' }),
    renderBadgeHtml({ label: 'Approved', tone: 'success', icon: 'check' }),
    renderBadgeHtml({ label: 'Warning', tone: 'warning', icon: 'warning', variant: 'outline' }),
    renderBadgeHtml({ label: 'Blocked', tone: 'danger', icon: 'error' }),
  ].join('');

  document.getElementById('ui-primitives-callouts')!.innerHTML =
    renderCalloutHtml({
      title: 'Token Bridge Active',
      body: 'Every primitive renders from pure JSON specs into escaped SSR HTML with >= 4.5:1 WCAG 2.2 AA contrast.',
      tone: 'info',
    }) +
    renderCalloutHtml({
      title: 'Validation Notice',
      body: 'Two telemetry sensors need calibration before Friday dispatch.',
      tone: 'warning',
      action: { label: 'Acknowledge', variant: 'secondary', dataAction: 'ack-warning' },
    });

  document.getElementById('ui-primitives-cards')!.innerHTML = renderCardGridHtml(gridSpec);
  document.getElementById('ui-primitives-empty')!.innerHTML = renderEmptyStateHtml({
    title: 'No archived alerts',
    description: 'Resolved alerts appear here once operators close an incident.',
    icon: 'inbox',
    primaryAction: { label: 'Create Checklist', variant: 'primary', dataAction: 'create-checklist' },
    secondaryAction: { label: 'View Docs', href: '#docs/ui-primitives-api' },
  });

  const applyPalette = (key: string): void => {
    const preset = PALETTES[key] ?? PALETTES.blue!;
    overrideStyleEl.textContent =
      key === 'blue'
        ? ''
        : createThemeCss({
            selector: '#ui-primitives-scope',
            darkSelector: '[data-theme="dark"] #ui-primitives-scope, .dark #ui-primitives-scope',
            light: preset.light,
            dark: preset.dark,
          });
    primStatusEl.textContent = `Theme preset: ${preset.label}`;
  };

  primitivesHost.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const paletteBtn = target?.closest<HTMLButtonElement>('[data-ui-palette]');
    if (paletteBtn) {
      applyPalette(paletteBtn.dataset.uiPalette ?? 'blue');
      return;
    }
    const actionBtn = target?.closest<HTMLElement>('[data-pui-action]');
    if (actionBtn) {
      primStatusEl.textContent = `Triggered action: ${actionBtn.getAttribute('data-pui-action')}`;
    }
  });

  // 2. Tabs Demo (PallattuTabs + <pallattu-tabs>)
  tabsHost.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="demo-btn" id="ui-tabs-mode-btn">Mode: Automatic (Arrow keys select)</button>
        <span id="ui-tabs-status" style="font-size:12px;color:var(--text-muted);">Active tab: overview</span>
      </div>
      <div id="ui-tabs-mount"></div>
      <div>
        <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:6px;">&lt;pallattu-tabs&gt; Web Component (Manual Activation)</div>
        <pallattu-tabs id="ui-tabs-wc" activation="manual"></pallattu-tabs>
      </div>
    </div>
  `;

  const tabsStatusEl = document.getElementById('ui-tabs-status')!;
  const tabsModeBtn = document.getElementById('ui-tabs-mode-btn') as HTMLButtonElement;
  let tabActivation: 'automatic' | 'manual' = 'automatic';

  const tabsController = new PallattuTabs(document.getElementById('ui-tabs-mount')!, {
    ariaLabel: 'Service record sections',
    activation: tabActivation,
    items: [
      {
        id: 'overview',
        label: 'Overview',
        content: 'Overview panel: use Left/Right Arrow, Home, and End keys to navigate between tabs.',
      },
      {
        id: 'checks',
        label: 'Safety Checks',
        badge: '3',
        content: 'Three safety inspections passed on Dec 12. Hidden panels use hidden="until-found" for browser Find-in-Page.',
      },
      {
        id: 'audit',
        label: 'Audit History',
        content: 'Status transitioned from Draft to Active by Marco Silva.',
      },
      {
        id: 'locked',
        label: 'Restricted',
        disabled: true,
        content: 'Disabled tabs are skipped cleanly in keyboard navigation.',
      },
    ],
    onChange: (ev) => {
      tabsStatusEl.textContent = `Active tab: ${ev.id} (previous: ${ev.previousId ?? 'none'})`;
    },
  });

  tabsModeBtn.addEventListener('click', () => {
    tabActivation = tabActivation === 'automatic' ? 'manual' : 'automatic';
    tabsModeBtn.textContent =
      tabActivation === 'automatic'
        ? 'Mode: Automatic (Arrow keys select)'
        : 'Mode: Manual (Enter/Space selects)';
    tabsController.update({ activation: tabActivation });
  });

  const tabsWc = document.getElementById('ui-tabs-wc') as PallattuTabsElement;
  tabsWc.options = {
    ariaLabel: 'Deployment channels',
    items: [
      { id: 'staging', label: 'Staging', content: 'Staging preview builds run on commit.' },
      { id: 'prod', label: 'Production', badge: 'Live', content: 'Production traffic served with zero downtime.' },
    ],
  };

  // 3. Accordion Demo (PallattuAccordion + <pallattu-accordion> exclusive)
  accordionHost.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
      <div>
        <div id="ui-accordion-status" style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Open items: shipping</div>
        <div id="ui-accordion-mount"></div>
      </div>
      <div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">&lt;pallattu-accordion exclusive&gt; (one open at a time)</div>
        <pallattu-accordion id="ui-accordion-wc" exclusive></pallattu-accordion>
      </div>
    </div>
  `;

  const accStatusEl = document.getElementById('ui-accordion-status')!;
  new PallattuAccordion(document.getElementById('ui-accordion-mount')!, {
    heading: 'Operations FAQ',
    showToggleAll: true,
    items: [
      {
        id: 'shipping',
        summary: 'How are field kits dispatched?',
        content: 'Kits ship every Tuesday and Thursday from regional depots with tracking synced automatically.',
        open: true,
      },
      {
        id: 'calibration',
        summary: 'When is recalibration required?',
        content: 'Sensors require recalibration every 90 days or immediately after an impact alert.',
      },
      {
        id: 'warranty',
        summary: 'How do warranty replacements work?',
        content: 'Flagged units are swapped from spare pool inventory while vendor RMA runs asynchronously.',
      },
    ],
    onChange: (ev) => {
      accStatusEl.textContent = `Open items: ${ev.openIds.length ? ev.openIds.join(', ') : 'none'}`;
    },
  });

  const accWc = document.getElementById('ui-accordion-wc') as PallattuAccordionElement;
  accWc.options = {
    ariaLabel: 'Release policy',
    items: [
      { id: 'plan-a', summary: 'Standard Release Window', content: 'Deployments run Tuesday 09:00 UTC.', open: true },
      { id: 'plan-b', summary: 'Hotfix Override Window', content: 'Emergency fixes require two reviewers.' },
      { id: 'plan-c', summary: 'Freeze Period', content: 'No schema changes during quarter close.' },
    ],
  };

  // 4. Stepper Demo (PallattuStepper + vertical <pallattu-stepper>)
  stepperHost.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="demo-btn" id="ui-step-prev">Previous Step</button>
        <button type="button" class="demo-btn" id="ui-step-next">Next Step</button>
        <span id="ui-stepper-status" style="font-size:12px;color:var(--text-muted);">Current step: review</span>
      </div>
      <div id="ui-stepper-mount"></div>
      <div>
        <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Vertical &lt;pallattu-stepper&gt; with Error State</div>
        <pallattu-stepper id="ui-stepper-wc" orientation="vertical"></pallattu-stepper>
      </div>
    </div>
  `;

  const stepOrder = ['draft', 'review', 'approve', 'complete'];
  const stepStatusEl = document.getElementById('ui-stepper-status')!;

  const stepperController = new PallattuStepper(document.getElementById('ui-stepper-mount')!, {
    ariaLabel: 'Purchase approval workflow',
    interactive: true,
    activeId: 'review',
    steps: [
      { id: 'draft', label: 'Draft Request', description: 'Line items & cost center' },
      { id: 'review', label: 'Manager Review', description: 'Verify budget threshold' },
      { id: 'approve', label: 'Finance Sign-off', description: 'PO number issuance' },
      { id: 'complete', label: 'Dispatched', description: 'Vendor confirmed' },
    ],
    onStepSelect: (ev) => {
      stepStatusEl.textContent = `Current step: ${ev.id} (index ${ev.index})`;
    },
  });

  document.getElementById('ui-step-prev')!.addEventListener('click', () => {
    const idx = stepOrder.indexOf(stepperController.getActiveId() ?? 'draft');
    if (idx > 0) stepperController.setActiveStep(stepOrder[idx - 1]!);
  });

  document.getElementById('ui-step-next')!.addEventListener('click', () => {
    const idx = stepOrder.indexOf(stepperController.getActiveId() ?? 'draft');
    if (idx >= 0 && idx < stepOrder.length - 1) stepperController.setActiveStep(stepOrder[idx + 1]!);
  });

  const stepperWc = document.getElementById('ui-stepper-wc') as PallattuStepperElement;
  stepperWc.options = {
    ariaLabel: 'Preflight pipeline',
    steps: [
      { id: 'schema', label: 'Validate Schema', status: 'completed', description: '0 structural errors' },
      { id: 'build', label: 'Bundle Check', status: 'error', description: 'Missing signature key' },
      { id: 'publish', label: 'Publish Release', status: 'upcoming', description: 'Waiting on preflight' },
    ],
  };
}
