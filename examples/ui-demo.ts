import {
  PallattuAccordion,
  PallattuAppShell,
  PallattuBreadcrumbs,
  PallattuCalendar,
  PallattuChipGroup,
  PallattuCodeSnippet,
  PallattuCombobox,
  PallattuCommand,
  PallattuDatePicker,
  PallattuDialog,
  PallattuFileUpload,
  PallattuKanban,
  PallattuMenu,
  PallattuPagination,
  PallattuPopover,
  PallattuSegmented,
  PallattuSlider,
  PallattuSplitPane,
  PallattuStepper,
  PallattuSwitch,
  PallattuTabs,
  PallattuTimeline,
  PallattuToastRegion,
  PallattuTooltip,
  PallattuTree,
  createThemeCss,
  injectUiStyles,
  mapHostPaletteToTokens,
  registerPallattuAccordionElement,
  registerPallattuAppShellElement,
  registerPallattuBreadcrumbsElement,
  registerPallattuCalendarElement,
  registerPallattuChipGroupElement,
  registerPallattuCodeSnippetElement,
  registerPallattuComboboxElement,
  registerPallattuCommandElement,
  registerPallattuDatePickerElement,
  registerPallattuDialogElement,
  registerPallattuFileUploadElement,
  registerPallattuKanbanElement,
  registerPallattuMenuElement,
  registerPallattuPaginationElement,
  registerPallattuPopoverElement,
  registerPallattuSegmentedElement,
  registerPallattuSliderElement,
  registerPallattuSplitPaneElement,
  registerPallattuStepperElement,
  registerPallattuSwitchElement,
  registerPallattuTabsElement,
  registerPallattuTimelineElement,
  registerPallattuToastElement,
  registerPallattuTooltipElement,
  registerPallattuTreeElement,
  renderAvatarGroupHtml,
  renderAvatarHtml,
  renderBadgeHtml,
  renderCalloutHtml,
  renderCardGridHtml,
  renderDescriptionListHtml,
  renderEmptyStateHtml,
  renderProgressHtml,
  renderSkeletonHtml,
  renderStatStripHtml,
  type PallattuAccordionElement,
  type PallattuAppShellElement,
  type PallattuBreadcrumbsElement,
  type PallattuCalendarElement,
  type PallattuChipGroupElement,
  type PallattuCodeSnippetElement,
  type PallattuComboboxElement,
  type PallattuCommandElement,
  type PallattuDatePickerElement,
  type PallattuDialogElement,
  type PallattuFileUploadElement,
  type PallattuKanbanElement,
  type PallattuMenuElement,
  type PallattuPaginationElement,
  type PallattuPopoverElement,
  type PallattuSegmentedElement,
  type PallattuSliderElement,
  type PallattuSplitPaneElement,
  type PallattuStepperElement,
  type PallattuSwitchElement,
  type PallattuTabsElement,
  type PallattuTimelineElement,
  type PallattuTooltipElement,
  type PallattuTreeElement,
  type UiCardGridSpec,
  type UiChipItemSpec,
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

  // 5. Dialog & Drawer Demo (PallattuDialog + <pallattu-dialog>)
  const dialogHost = document.getElementById('standalone-ui-dialog');
  if (dialogHost) {
    registerPallattuDialogElement();
    dialogHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <div id="ui-dialog-modal-mount"></div>
        <div id="ui-dialog-drawer-mount"></div>
        <button type="button" class="demo-btn" id="ui-dialog-wc-open">Open &lt;pallattu-dialog&gt;</button>
        <pallattu-dialog id="ui-dialog-wc" variant="modal" closed-by="any"></pallattu-dialog>
        <span id="ui-dialog-status" style="font-size:12px;color:var(--text-muted);">No dialog closed yet.</span>
      </div>
    `;
    const dialogStatusEl = document.getElementById('ui-dialog-status')!;

    new PallattuDialog(document.getElementById('ui-dialog-modal-mount')!, {
      id: 'ui-demo-confirm-modal',
      title: 'Archive Equipment Record',
      body: 'Archiving removes this asset from active dispatch pools while retaining its inspection history.',
      variant: 'modal',
      closedBy: 'any',
      triggerLabel: 'Open Confirmation Modal',
      triggerVariant: 'primary',
      secondaryAction: { label: 'Cancel', returnValue: 'cancel', autofocus: true },
      primaryAction: { label: 'Archive Record', returnValue: 'archive', variant: 'danger' },
      onClose: (ev) => {
        dialogStatusEl.textContent = `Modal closed (returnValue: "${ev.returnValue || 'dismissed'}")`;
      },
    });

    new PallattuDialog(document.getElementById('ui-dialog-drawer-mount')!, {
      id: 'ui-demo-detail-drawer',
      title: 'Inspection Details',
      body: 'Slide-over drawer built on native <dialog> with logical RTL-aware edge alignment and scroll containment.',
      variant: 'drawer-end',
      closedBy: 'any',
      triggerLabel: 'Open Slide-Over Drawer',
      triggerVariant: 'secondary',
      secondaryAction: { label: 'Close Drawer', returnValue: 'close', autofocus: true },
      onClose: (ev) => {
        dialogStatusEl.textContent = `Drawer closed (returnValue: "${ev.returnValue || 'dismissed'}")`;
      },
    });

    const dialogWc = document.getElementById('ui-dialog-wc') as PallattuDialogElement;
    dialogWc.options = {
      id: 'ui-demo-wc-dialog',
      title: 'Custom Element Dialog',
      body: 'Rendered via <pallattu-dialog> with top-layer showModal() and Escape support.',
      secondaryAction: { label: 'Done', returnValue: 'done', autofocus: true },
      onClose: (ev) => {
        dialogStatusEl.textContent = `<pallattu-dialog> closed (returnValue: "${ev.returnValue || 'dismissed'}")`;
      },
    };
    document.getElementById('ui-dialog-wc-open')!.addEventListener('click', () => dialogWc.open());
  }

  // 6. Action Menu Demo (PallattuMenu + <pallattu-menu>)
  const menuHost = document.getElementById('standalone-ui-menu');
  if (menuHost) {
    registerPallattuMenuElement();
    menuHost.innerHTML = `
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
        <div id="ui-menu-mount"></div>
        <pallattu-menu id="ui-menu-wc"></pallattu-menu>
        <span id="ui-menu-status" style="font-size:12px;color:var(--text-muted);">Open a menu with click or ArrowDown.</span>
      </div>
    `;
    const menuStatusEl = document.getElementById('ui-menu-status')!;

    new PallattuMenu(document.getElementById('ui-menu-mount')!, {
      id: 'ui-demo-actions-menu',
      triggerLabel: 'Record Actions ▾',
      triggerVariant: 'secondary',
      items: [
        { id: 'duplicate', label: 'Duplicate Record', shortcut: 'D' },
        { id: 'pin', kind: 'checkbox', label: 'Pin to Top', checked: true },
        { id: 'sep-1', kind: 'separator' },
        { id: 'view-compact', kind: 'radio', label: 'Compact Density', group: 'density', checked: false },
        { id: 'view-comfy', kind: 'radio', label: 'Comfortable Density', group: 'density', checked: true },
        { id: 'sep-2', kind: 'separator' },
        { id: 'archive', label: 'Archive Record', danger: true },
      ],
      onSelect: (ev) => {
        menuStatusEl.textContent = `Selected "${ev.id}" (${ev.kind}${ev.checked !== undefined ? `, checked=${ev.checked}` : ''})`;
      },
    });

    const menuWc = document.getElementById('ui-menu-wc') as PallattuMenuElement;
    menuWc.options = {
      id: 'ui-demo-wc-menu',
      triggerLabel: '<pallattu-menu> Options ▾',
      items: [
        { id: 'export-csv', label: 'Export CSV' },
        { id: 'docs-link', kind: 'link', label: 'Open Overlays API', href: '#docs/ui-overlays-api' },
      ],
      onSelect: (ev) => {
        menuStatusEl.textContent = `<pallattu-menu> selected "${ev.id}"`;
      },
    };
  }

  // 7. Toast Notifications Demo (PallattuToastRegion + <pallattu-toast>)
  const toastHost = document.getElementById('standalone-ui-toast');
  if (toastHost) {
    registerPallattuToastElement();
    toastHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="demo-btn primary" id="ui-toast-success">Show Success + Undo</button>
        <button type="button" class="demo-btn" id="ui-toast-warning">Show Warning</button>
        <button type="button" class="demo-btn" id="ui-toast-danger">Show Persistent Error</button>
        <button type="button" class="demo-btn" id="ui-toast-clear">Dismiss All</button>
        <span id="ui-toast-status" style="font-size:12px;color:var(--text-muted);">Active: 0 | History: 0</span>
      </div>
      <div id="ui-toast-region-mount"></div>
    `;
    const toastStatusEl = document.getElementById('ui-toast-status')!;
    const syncToastStatus = (region: PallattuToastRegion, note?: string): void => {
      const base = `Active: ${region.getToasts().length} | History: ${region.getHistory().length}`;
      toastStatusEl.textContent = note ? `${base} (${note})` : base;
    };

    const toastRegion = new PallattuToastRegion(document.getElementById('ui-toast-region-mount')!, {
      id: 'ui-demo-toasts',
      position: 'bottom-end',
      maxVisible: 4,
      onAction: (toast) => syncToastStatus(toastRegion, `action clicked on ${toast.title ?? toast.id}`),
      onDismiss: () => syncToastStatus(toastRegion),
    });

    document.getElementById('ui-toast-success')!.addEventListener('click', () => {
      toastRegion.show({
        title: 'Inventory Updated',
        message: 'Assigned Thermal Camera #104 to North Hub.',
        tone: 'success',
        action: { label: 'Undo' },
      });
      syncToastStatus(toastRegion);
    });

    document.getElementById('ui-toast-warning')!.addEventListener('click', () => {
      toastRegion.show({
        title: 'Calibration Due',
        message: 'Gateway Sensor #209 is due within 48 hours.',
        tone: 'warning',
      });
      syncToastStatus(toastRegion);
    });

    document.getElementById('ui-toast-danger')!.addEventListener('click', () => {
      toastRegion.show({
        title: 'Sync Failed',
        message: 'Could not reach telemetry endpoint. Retry from the toolbar.',
        tone: 'danger',
        persistent: true,
      });
      syncToastStatus(toastRegion);
    });

    document.getElementById('ui-toast-clear')!.addEventListener('click', () => {
      toastRegion.dismissAll();
      syncToastStatus(toastRegion, 'cleared');
    });
  }

  // 8. Kanban Board Demo (PallattuKanban + <pallattu-kanban>)
  const kanbanHost = document.getElementById('standalone-ui-kanban');
  if (kanbanHost) {
    registerPallattuKanbanElement();
    kanbanHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="demo-btn" id="ui-kanban-undo">Undo</button>
          <button type="button" class="demo-btn" id="ui-kanban-redo">Redo</button>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;">
            <input type="checkbox" id="ui-kanban-wip" checked /> Enforce WIP Limits
          </label>
          <span id="ui-kanban-status" style="font-size:12px;color:var(--text-muted);margin-left:auto;">Drag handles, use Space+Arrows, or click Move buttons.</span>
        </div>
        <div id="ui-kanban-mount"></div>
        <div>
          <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:6px;">&lt;pallattu-kanban&gt; Web Component</div>
          <pallattu-kanban id="ui-kanban-wc"></pallattu-kanban>
        </div>
      </div>
    `;
    const kbStatusEl = document.getElementById('ui-kanban-status')!;
    const kbUndoBtn = document.getElementById('ui-kanban-undo') as HTMLButtonElement;
    const kbRedoBtn = document.getElementById('ui-kanban-redo') as HTMLButtonElement;
    const kbWipCheck = document.getElementById('ui-kanban-wip') as HTMLInputElement;

    let kanban: PallattuKanban;
    const syncKbButtons = (): void => {
      kbUndoBtn.disabled = !kanban.canUndo();
      kbRedoBtn.disabled = !kanban.canRedo();
    };

    kanban = new PallattuKanban(document.getElementById('ui-kanban-mount')!, {
      id: 'ui-demo-kanban',
      ariaLabel: 'Field Operations Dispatch Board',
      enforceWipLimit: true,
      columns: [
        { id: 'backlog', title: 'Backlog', tone: 'neutral' },
        { id: 'doing', title: 'In Progress', tone: 'accent', wipLimit: 2 },
        { id: 'done', title: 'Done', tone: 'success' },
      ],
      cards: [
        {
          id: 'kb-1',
          columnId: 'backlog',
          title: 'Inspect Thermal Camera #104',
          subtitle: 'North Hub',
          assignee: 'Nadia Patel',
          tags: ['Field Kit', 'Urgent'],
          tone: 'warning',
        },
        {
          id: 'kb-2',
          columnId: 'doing',
          title: 'Calibrate Gateway #209',
          subtitle: 'West Hub',
          assignee: 'Marco Silva',
          tags: ['Telemetry'],
          tone: 'accent',
        },
        {
          id: 'kb-3',
          columnId: 'doing',
          title: 'Verify Battery Pack #88',
          subtitle: 'South Hub',
          assignee: 'Ava Chen',
          tags: ['Hardware'],
          tone: 'info',
        },
        {
          id: 'kb-4',
          columnId: 'done',
          title: 'Ship Spare Antenna Kit',
          subtitle: 'East Hub',
          assignee: 'Sam Lee',
          tags: ['Complete'],
          tone: 'success',
        },
      ],
      onCardMove: (ev) => {
        kbStatusEl.textContent = `Moved ${ev.cardId}: ${ev.fromColumnId} -> ${ev.toColumnId} (#${ev.toIndex + 1})`;
        syncKbButtons();
      },
      onMoveRejected: (ev) => {
        kbStatusEl.textContent = `Blocked move of ${ev.cardId} to ${ev.targetColumnId} (${ev.reason})`;
      },
      onColumnToggle: (ev) => {
        kbStatusEl.textContent = `Column ${ev.columnId} ${ev.collapsed ? 'collapsed' : 'expanded'}`;
      },
    });
    syncKbButtons();

    kbUndoBtn.addEventListener('click', () => {
      if (kanban.undo()) {
        kbStatusEl.textContent = 'Undid last card move';
        syncKbButtons();
      }
    });
    kbRedoBtn.addEventListener('click', () => {
      if (kanban.redo()) {
        kbStatusEl.textContent = 'Redid card move';
        syncKbButtons();
      }
    });
    kbWipCheck.addEventListener('change', () => {
      kanban.update({ enforceWipLimit: kbWipCheck.checked });
      kbStatusEl.textContent = `WIP limit enforcement: ${kbWipCheck.checked ? 'ON' : 'OFF'}`;
    });

    const kbWc = document.getElementById('ui-kanban-wc') as PallattuKanbanElement;
    kbWc.options = {
      ariaLabel: 'Release checklist board',
      columns: [
        { id: 'queued', title: 'Queued' },
        { id: 'shipped', title: 'Shipped', tone: 'success' },
      ],
      cards: [{ id: 'rel-1', columnId: 'queued', title: 'Publish v1.6 notes', assignee: 'Jacob' }],
    };
  }

  // 9. Calendar & Agenda Demo (PallattuCalendar + <pallattu-calendar>)
  const calHost = document.getElementById('standalone-ui-calendar');
  if (calHost) {
    registerPallattuCalendarElement();
    calHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <span id="ui-calendar-status" style="font-size:12px;color:var(--text-muted);">Navigate dates with Arrow keys, click an event, or switch to Agenda view to shift dates.</span>
      </div>
      <div id="ui-calendar-mount" style="margin-bottom:16px;"></div>
      <div>
        <h3 style="margin:0 0 8px;font-size:14px;">&lt;pallattu-calendar&gt; Web Component (Agenda Mode)</h3>
        <pallattu-calendar id="ui-calendar-wc" view="agenda" focus-date="2026-05-06"></pallattu-calendar>
      </div>
    `;

    const calStatusEl = document.getElementById('ui-calendar-status')!;
    const calEvents = [
      {
        id: 'cal-1',
        title: 'Thermal Camera Rollout',
        start: '2026-05-05',
        end: '2026-05-07',
        allDay: true,
        tone: 'accent' as const,
        location: 'North Hub',
        badge: 'Multi-day',
      },
      {
        id: 'cal-2',
        title: 'Gateway Calibration Sync',
        start: '2026-05-06',
        startTime: '09:30',
        endTime: '10:30',
        tone: 'info' as const,
        location: 'West Lab',
      },
      {
        id: 'cal-3',
        title: 'WCAG AA Signoff',
        start: '2026-05-12',
        startTime: '14:00',
        tone: 'success' as const,
        badge: 'Release',
      },
      {
        id: 'cal-4',
        title: 'Firmware Freeze Window',
        start: '2026-05-18',
        allDay: true,
        tone: 'warning' as const,
      },
    ];

    new PallattuCalendar(document.getElementById('ui-calendar-mount')!, {
      id: 'ui-demo-calendar',
      view: 'month',
      focusDate: '2026-05-06',
      today: '2026-05-06',
      selectedDate: '2026-05-06',
      allowReschedule: true,
      events: calEvents,
      onDateSelect: (ev) => {
        calStatusEl.textContent = `Selected ${ev.date} (${ev.events.length} events)`;
      },
      onViewChange: (ev) => {
        calStatusEl.textContent = `View changed to ${ev.view} (${ev.focusDate})`;
      },
      onEventClick: (ev) => {
        calStatusEl.textContent = `Clicked "${ev.event.title}" (${ev.event.start})`;
      },
      onEventReschedule: (ev) => {
        calStatusEl.textContent = `Rescheduled "${ev.event.title}": ${ev.previousStart} -> ${ev.newStart}`;
      },
    });

    const calWc = document.getElementById('ui-calendar-wc') as PallattuCalendarElement;
    calWc.options = {
      view: 'agenda',
      focusDate: '2026-05-06',
      today: '2026-05-06',
      allowReschedule: true,
      events: calEvents,
    };
  }

  // 10. Activity Timeline Demo (PallattuTimeline + <pallattu-timeline>)
  const tlHost = document.getElementById('standalone-ui-timeline');
  if (tlHost) {
    registerPallattuTimelineElement();
    tlHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <span id="ui-timeline-status" style="font-size:12px;color:var(--text-muted);">Filter entries by category or click an event title.</span>
      </div>
      <div id="ui-timeline-mount" style="margin-bottom:16px;"></div>
      <div>
        <h3 style="margin:0 0 8px;font-size:14px;">&lt;pallattu-timeline&gt; Web Component</h3>
        <pallattu-timeline id="ui-timeline-wc"></pallattu-timeline>
      </div>
    `;

    const tlStatusEl = document.getElementById('ui-timeline-status')!;
    const tlItems = [
      {
        id: 'tl-1',
        title: 'Production Release v1.6.0',
        timestamp: '2026-05-06 14:20',
        category: 'Deploy',
        actor: 'Release Bot',
        tone: 'success' as const,
        icon: 'check' as const,
        description: 'Rolled out zero-dependency calendar and kanban subpaths.',
        metadata: [{ label: 'Region', value: 'us-central1' }],
      },
      {
        id: 'tl-2',
        title: 'Rotate Edge Signing Keys',
        timestamp: '2026-05-06 10:05',
        category: 'Security',
        actor: 'Nadia Patel',
        tone: 'info' as const,
        icon: 'shield' as const,
        description: 'Rotated webhook verification keys cleanly with 0 dropped payloads.',
      },
      {
        id: 'tl-3',
        title: 'Verify Contrast Compliance Gate',
        timestamp: '2026-05-05 17:40',
        category: 'Audit',
        actor: 'Marco Silva',
        tone: 'warning' as const,
        icon: 'warning' as const,
        description: 'Confirmed >= 4.5:1 ratio across light and dark design tokens.',
      },
    ];

    new PallattuTimeline(document.getElementById('ui-timeline-mount')!, {
      id: 'ui-demo-timeline',
      groupByDate: true,
      items: tlItems,
      onFilterChange: (ev) => {
        tlStatusEl.textContent = `Filter: ${ev.category ?? 'All'} (${ev.visibleCount} entries)`;
      },
      onItemSelect: (ev) => {
        tlStatusEl.textContent = `Selected "${ev.item.title}" (${ev.item.timestamp})`;
      },
    });

    const tlWc = document.getElementById('ui-timeline-wc') as PallattuTimelineElement;
    tlWc.options = {
      items: tlItems.slice(0, 2),
    };
  }

  // 11. Command Palette Demo (PallattuCommand + <pallattu-command>)
  const cmdHost = document.getElementById('standalone-ui-command');
  if (cmdHost) {
    registerPallattuCommandElement();
    cmdHost.innerHTML = `
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <div id="ui-command-mount"></div>
        <pallattu-command id="ui-command-wc"></pallattu-command>
        <span id="ui-command-status" style="font-size:12px;color:var(--text-muted);">Open command palette to fuzzy-search with Arrow keys + Enter.</span>
      </div>
    `;

    const cmdStatusEl = document.getElementById('ui-command-status')!;
    const cmdItems = [
      {
        id: 'cmd-cal',
        label: 'Calibrate Gateway Sensors',
        subtitle: 'Open station calibration flow',
        group: 'Operations',
        shortcut: 'G C',
        keywords: ['sensors', 'gateway'],
      },
      {
        id: 'cmd-wcag',
        label: 'Run WCAG AA Audit',
        subtitle: 'Verify light & dark theme contrast',
        group: 'Quality',
        shortcut: 'Q A',
        keywords: ['contrast', 'accessibility'],
      },
      {
        id: 'cmd-export',
        label: 'Export Monthly Board Snapshot',
        subtitle: 'Download offline archive bundle',
        group: 'Reports',
        shortcut: 'E S',
      },
    ];

    new PallattuCommand(document.getElementById('ui-command-mount')!, {
      id: 'ui-demo-command',
      title: 'Workspace Commands',
      triggerLabel: 'Open Command Palette',
      triggerVariant: 'primary',
      globalShortcut: false,
      items: cmdItems,
      onSelect: (ev) => {
        cmdStatusEl.textContent = `Executed "${ev.item.label}" (query: "${ev.query || 'all'}")`;
      },
      onOpenChange: (isOpen) => {
        if (isOpen) cmdStatusEl.textContent = 'Command palette open';
      },
    });

    const cmdWc = document.getElementById('ui-command-wc') as PallattuCommandElement;
    cmdWc.options = {
      id: 'ui-demo-command-wc',
      triggerLabel: 'Open <pallattu-command>',
      triggerVariant: 'secondary',
      globalShortcut: false,
      items: cmdItems.slice(0, 2),
    };
  }

  // 12. Split-Pane Workbench Demo (PallattuSplitPane + <pallattu-split-pane>)
  const splitHost = document.getElementById('standalone-ui-split-pane');
  if (splitHost) {
    registerPallattuSplitPaneElement();
    splitHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <button type="button" class="demo-btn" id="ui-split-reset">Reset 40% Split</button>
        <span id="ui-split-status" style="font-size:12px;color:var(--text-muted);">Drag handle or focus divider and press ArrowLeft/ArrowRight, Home, End.</span>
      </div>
      <div id="ui-split-mount" style="margin-bottom:16px;"></div>
      <div>
        <h3 style="margin:0 0 8px;font-size:14px;">&lt;pallattu-split-pane&gt; Web Component (Vertical)</h3>
        <pallattu-split-pane id="ui-split-wc" orientation="vertical" initial-ratio="0.45"></pallattu-split-pane>
      </div>
    `;

    const splitStatusEl = document.getElementById('ui-split-status')!;
    const splitController = new PallattuSplitPane(document.getElementById('ui-split-mount')!, {
      id: 'ui-demo-split',
      orientation: 'horizontal',
      initialRatio: 0.4,
      minRatio: 0.2,
      maxRatio: 0.8,
      collapsible: true,
      storageKey: 'pui-demo-split-ratio',
      minHeight: 190,
      primaryTitle: 'Explorer',
      secondaryTitle: 'Inspector',
      primaryText: 'Navigation tree, saved filters, and quick workspace presets stay pinned on the primary pane.',
      secondaryText: 'Detailed record preview, telemetry properties, and audit logs adapt cleanly as you resize the divider.',
      onResize: (ev) => {
        splitStatusEl.textContent = `Split ratio: ${ev.percent}% / ${100 - ev.percent}%`;
      },
    });

    document.getElementById('ui-split-reset')!.addEventListener('click', () => {
      splitController.reset();
    });

    const splitWc = document.getElementById('ui-split-wc') as PallattuSplitPaneElement;
    splitWc.options = {
      orientation: 'vertical',
      initialRatio: 0.45,
      minHeight: 200,
      primaryTitle: 'Query Output',
      secondaryTitle: 'Execution Plan',
      primaryText: 'Filtered result set summary.',
      secondaryText: 'Stage timings and index metrics.',
    };
  }

  // 13. Date & Date-Range Picker Demo (PallattuDatePicker + <pallattu-date-picker>)
  const dpHost = document.getElementById('standalone-ui-date-picker');
  if (dpHost) {
    registerPallattuDatePickerElement();
    dpHost.innerHTML = `
      <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;">
        <div id="ui-date-picker-mount"></div>
        <div>
          <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-date-picker&gt; (Single)</div>
          <pallattu-date-picker id="ui-date-picker-wc" mode="single" value="2026-05-06"></pallattu-date-picker>
        </div>
        <span id="ui-date-picker-status" style="font-size:12px;color:var(--text-muted);align-self:center;">Pick a range or click a relative preset.</span>
      </div>
    `;

    const dpStatus = document.getElementById('ui-date-picker-status')!;
    new PallattuDatePicker(document.getElementById('ui-date-picker-mount')!, {
      id: 'ui-demo-dp-range',
      label: 'Reporting Window (UTC Range)',
      mode: 'range',
      today: '2026-05-06',
      focusDate: '2026-05-06',
      clearable: true,
      presets: [
        { id: 'today', label: 'Today', relativeDays: 0 },
        { id: 'last7', label: 'Last 7 days', relativeDays: 6, direction: 'past' },
        { id: 'last30', label: 'Last 30 days', relativeDays: 29, direction: 'past' },
        { id: 'next14', label: 'Next 14 days', relativeDays: 14, direction: 'future' },
      ],
      onChange: (ev) => {
        if (ev.mode === 'range') {
          dpStatus.textContent = ev.range.start
            ? `Range: ${ev.range.start} to ${ev.range.end ?? '...'}`
            : 'Range cleared';
        } else {
          dpStatus.textContent = `Date: ${ev.value ?? 'cleared'}`;
        }
      },
    });

    const dpWc = document.getElementById('ui-date-picker-wc') as PallattuDatePickerElement;
    dpWc.options = {
      label: 'Target Ship Date',
      mode: 'single',
      today: '2026-05-06',
      value: '2026-05-06',
      clearable: true,
    };
  }

  // 14. Virtualized Async Combobox & Multi-Select Demo (PallattuCombobox + <pallattu-combobox>)
  const cbHost = document.getElementById('standalone-ui-combobox');
  if (cbHost) {
    registerPallattuComboboxElement();
    cbHost.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start;">
        <div>
          <div id="ui-combobox-mount"></div>
          <span id="ui-combobox-status" style="display:block;margin-top:6px;font-size:12px;color:var(--text-muted);">500 virtualized stations loaded.</span>
        </div>
        <div>
          <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-combobox&gt; (Single Select)</div>
          <pallattu-combobox id="ui-combobox-wc"></pallattu-combobox>
        </div>
      </div>
    `;

    const cbStatus = document.getElementById('ui-combobox-status')!;
    const stations = Array.from({ length: 500 }, (_, i) => ({
      value: `st-${i + 1}`,
      label: `Station ${String(i + 1).padStart(3, '0')}`,
      description: i % 2 === 0 ? 'North Grid' : 'South Grid',
    }));

    new PallattuCombobox(document.getElementById('ui-combobox-mount')!, {
      id: 'ui-demo-combobox',
      label: 'Assigned Telemetry Stations (500 virtualized)',
      multiple: true,
      values: ['st-1'],
      options: stations,
      onChange: (ev) => {
        cbStatus.textContent = `Selected (${ev.values.length}): ${ev.values.join(', ') || 'none'}`;
      },
    });

    const cbWc = document.getElementById('ui-combobox-wc') as PallattuComboboxElement;
    cbWc.options = {
      label: 'Primary Gateway',
      multiple: false,
      value: 'gw-a',
      options: [
        { value: 'gw-a', label: 'Gateway Alpha (US East)' },
        { value: 'gw-b', label: 'Gateway Bravo (EU West)' },
        { value: 'gw-c', label: 'Gateway Charlie (AP South)' },
      ],
    };
  }

  // 15. Accessible Virtualized Tree Explorer Demo (PallattuTree + <pallattu-tree>)
  const treeHost = document.getElementById('standalone-ui-tree');
  if (treeHost) {
    registerPallattuTreeElement();
    treeHost.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <button type="button" class="demo-btn" id="ui-tree-expand-all">Expand All (204 nodes)</button>
        <button type="button" class="demo-btn" id="ui-tree-collapse-all">Collapse All</button>
        <span id="ui-tree-status" style="font-size:12px;color:var(--text-muted);">Use ArrowRight/ArrowLeft to expand/collapse, Enter to select.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start;">
        <div id="ui-tree-mount"></div>
        <div>
          <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-tree&gt; Web Component</div>
          <pallattu-tree id="ui-tree-wc"></pallattu-tree>
        </div>
      </div>
    `;

    const treeStatus = document.getElementById('ui-tree-status')!;
    const makeLeaves = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `${prefix}-${i + 1}`,
        label: `${prefix.toUpperCase()} Sensor #${i + 1}`,
        icon: 'dot' as const,
      }));

    const treeController = new PallattuTree(document.getElementById('ui-tree-mount')!, {
      id: 'ui-demo-tree',
      ariaLabel: 'Fleet folder explorer',
      nodes: [
        { id: 'ws-telemetry', label: 'Telemetry Streams', badge: '50', children: makeLeaves('tel', 50) },
        { id: 'ws-alerts', label: 'Alert Policies', badge: '50', children: makeLeaves('alr', 50) },
        { id: 'ws-reports', label: 'Scheduled Reports', badge: '50', children: makeLeaves('rep', 50) },
        { id: 'ws-archive', label: 'Cold Archive', badge: '50', children: makeLeaves('arc', 50) },
      ],
      onSelect: (ev) => {
        treeStatus.textContent = `Selected: ${ev.node.label} (${ev.node.id})`;
      },
      onToggle: (ev) => {
        treeStatus.textContent = `Folder ${ev.id} ${ev.expanded ? 'expanded' : 'collapsed'}`;
      },
    });

    document.getElementById('ui-tree-expand-all')!.addEventListener('click', () => {
      treeController.expandAll();
      treeStatus.textContent = 'Expanded all 204 tree nodes (virtualized)';
    });
    document.getElementById('ui-tree-collapse-all')!.addEventListener('click', () => {
      treeController.collapseAll();
      treeStatus.textContent = 'Collapsed all folders (4 root branches)';
    });

    const treeWc = document.getElementById('ui-tree-wc') as PallattuTreeElement;
    treeWc.options = {
      ariaLabel: 'Dataset schema',
      expandedIds: ['pkg-ui'],
      nodes: [
        {
          id: 'pkg-ui',
          label: '@pallattu/ui',
          children: [
            { id: 'mod-tokens', label: 'tokens.ts', icon: 'shield' },
            { id: 'mod-tree', label: 'tree.ts', icon: 'check' },
          ],
        },
      ],
    };
  }

  // 16. Skeleton, Progress & Avatars Demo
  const feedbackHost = document.getElementById('standalone-ui-feedback');
  if (feedbackHost) {
    let progressVal = 64;
    feedbackHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="demo-btn" id="ui-progress-step">Advance Progress (+12%)</button>
          <span id="ui-feedback-status" style="font-size:12px;color:var(--text-muted);">Linear progress: 64%</span>
        </div>
        <div id="ui-progress-mount" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;align-items:center;"></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">
          <div id="ui-skeleton-text"></div>
          <div id="ui-skeleton-card"></div>
        </div>
        <div id="ui-avatars-mount" style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;"></div>
      </div>
    `;
    const renderProgressDemo = (): void => {
      document.getElementById('ui-progress-mount')!.innerHTML =
        renderProgressHtml({ label: 'Dataset Ingestion', value: progressVal, showValue: true, tone: 'accent' }) +
        renderProgressHtml({ label: 'Syncing Stream', indeterminate: true, tone: 'info' }) +
        renderProgressHtml({ label: 'Verification SLA', value: 92, variant: 'circular', showValue: true, tone: 'success' });
      document.getElementById('ui-feedback-status')!.textContent = `Linear progress: ${progressVal}%`;
    };
    renderProgressDemo();
    document.getElementById('ui-progress-step')!.addEventListener('click', () => {
      progressVal = progressVal >= 100 ? 16 : Math.min(100, progressVal + 12);
      renderProgressDemo();
    });
    document.getElementById('ui-skeleton-text')!.innerHTML = renderSkeletonHtml({ variant: 'text', lines: 3, ariaLabel: 'Loading summary lines' });
    document.getElementById('ui-skeleton-card')!.innerHTML = renderSkeletonHtml({ variant: 'card', ariaLabel: 'Loading asset card' });
    document.getElementById('ui-avatars-mount')!.innerHTML =
      renderAvatarHtml({ name: 'Nadia Patel', size: 'lg', status: 'online', tone: 'accent' }) +
      renderAvatarHtml({ name: 'Marco Silva', size: 'md', status: 'away', tone: 'warning' }) +
      renderAvatarHtml({ name: 'Elena Novak', size: 'sm', status: 'busy', tone: 'info' }) +
      renderAvatarGroupHtml({
        ariaLabel: 'Assigned field crew',
        max: 3,
        avatars: [
          { name: 'Nadia Patel', tone: 'accent' },
          { name: 'Marco Silva', tone: 'info' },
          { name: 'Elena Novak', tone: 'success' },
          { name: 'Devon Brooks', tone: 'warning' },
          { name: 'Hana Kim', tone: 'neutral' },
        ],
      });
  }

  // 17. Switch, Description List & Code Snippet Demo
  const displayHost = document.getElementById('standalone-ui-display');
  if (displayHost) {
    registerPallattuSwitchElement();
    registerPallattuCodeSnippetElement();
    displayHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <span id="ui-display-status" style="font-size:12px;color:var(--text-muted);">Switch: enabled · Code snippet ready</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:start;">
          <div id="ui-switch-mount"></div>
          <div>
            <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-switch&gt; Web Component</div>
            <pallattu-switch id="ui-switch-wc"></pallattu-switch>
          </div>
        </div>
        <div id="ui-dl-mount"></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;align-items:start;">
          <div id="ui-snippet-mount"></div>
          <div>
            <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-code-snippet&gt; Web Component</div>
            <pallattu-code-snippet id="ui-snippet-wc"></pallattu-code-snippet>
          </div>
        </div>
      </div>
    `;
    const displayStatus = document.getElementById('ui-display-status')!;
    new PallattuSwitch(document.getElementById('ui-switch-mount')!, {
      id: 'ui-demo-switch',
      label: 'Real-time alert forwarding',
      description: 'Send webhook notifications when telemetry exceeds SLA bounds.',
      checked: true,
      onChange: (ev) => {
        displayStatus.textContent = `Switch: ${ev.checked ? 'enabled' : 'disabled'}`;
      },
    });
    const switchWc = document.getElementById('ui-switch-wc') as PallattuSwitchElement;
    switchWc.options = { label: 'Compact table density', checked: false };

    document.getElementById('ui-dl-mount')!.innerHTML = renderDescriptionListHtml({
      ariaLabel: 'Node deployment details',
      columns: 2,
      striped: true,
      items: [
        { term: 'Region', description: 'us-central-1 (Austin Hub)' },
        { term: 'Build Tag', description: 'v1.9.0-rc2', mono: true },
        { term: 'Health Status', description: 'Operational', tone: 'success' },
        { term: 'Latency p95', description: '18.4 ms', mono: true },
      ],
    });

    new PallattuCodeSnippet(document.getElementById('ui-snippet-mount')!, {
      label: 'Install standalone subpath',
      language: 'bash',
      code: "npm install @pallattu/ui\nimport { PallattuSwitch } from '@pallattu/ui/primitives';",
      onCopy: () => {
        displayStatus.textContent = 'Copied snippet to clipboard';
      },
    });
    const snippetWc = document.getElementById('ui-snippet-wc') as PallattuCodeSnippetElement;
    snippetWc.options = {
      label: 'Inline CLI',
      inline: true,
      code: 'npx vitest run packages/ui/tests/',
    };
  }

  // 18. Popover, Tooltip & Toggletip Demo
  const popoverHost = document.getElementById('standalone-ui-popover');
  if (popoverHost) {
    registerPallattuPopoverElement();
    registerPallattuTooltipElement();
    popoverHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
          <div id="ui-popover-mount"></div>
          <div id="ui-tooltip-hover-mount"></div>
          <div id="ui-tooltip-toggle-mount"></div>
          <span id="ui-popover-status" style="font-size:12px;color:var(--text-muted);">Popover closed</span>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
          <pallattu-popover id="ui-popover-wc"></pallattu-popover>
          <pallattu-tooltip id="ui-tooltip-wc"></pallattu-tooltip>
        </div>
      </div>
    `;
    const popStatus = document.getElementById('ui-popover-status')!;
    new PallattuPopover(document.getElementById('ui-popover-mount')!, {
      triggerLabel: 'Threshold Config',
      triggerVariant: 'primary',
      title: 'Alert Policy #4',
      body: 'Dispatch notifications if sensor temperature stays above 68 C for 3 consecutive checks.',
      placement: 'bottom',
      onToggle: (open) => {
        popStatus.textContent = open ? 'Popover opened' : 'Popover closed';
      },
    });
    new PallattuTooltip(document.getElementById('ui-tooltip-hover-mount')!, {
      triggerLabel: 'Hover Tip',
      content: 'Uses top-layer popover="hint" with keyboard focus trigger.',
      placement: 'top',
    });
    new PallattuTooltip(document.getElementById('ui-tooltip-toggle-mount')!, {
      triggerLabel: 'Click Toggletip',
      triggerVariant: 'secondary',
      toggletip: true,
      content: 'Toggletips stay interactive until Escape or outside click.',
      placement: 'bottom',
      onToggle: (open) => {
        popStatus.textContent = open ? 'Toggletip opened' : 'Toggletip closed';
      },
    });
    const popWc = document.getElementById('ui-popover-wc') as PallattuPopoverElement;
    popWc.options = { triggerLabel: 'WC Popover', title: 'Top-Layer', body: 'Rendered inside <pallattu-popover>.' };
    const tipWc = document.getElementById('ui-tooltip-wc') as PallattuTooltipElement;
    tipWc.options = { triggerLabel: 'WC Tooltip', content: 'Native hint inside <pallattu-tooltip>.' };
  }

  // 19. Segmented Control & Filter Chips Demo
  const segmentedHost = document.getElementById('standalone-ui-segmented');
  if (segmentedHost) {
    registerPallattuSegmentedElement();
    registerPallattuChipGroupElement();
    const initialChips: UiChipItemSpec[] = [
      { id: 'north', label: 'North Hub', selected: true, removable: true, tone: 'accent' },
      { id: 'online', label: 'Online', selected: true, removable: true, tone: 'success' },
      { id: 'warn', label: 'Warnings', selected: false, removable: true, tone: 'warning' },
      { id: 'maint', label: 'Maintenance', selected: false, removable: false, tone: 'neutral' },
    ];
    segmentedHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="demo-btn" id="ui-chips-reset">Reset Filter Chips</button>
          <span id="ui-segmented-status" style="font-size:12px;color:var(--text-muted);">Segment: day · Selected chips: north, online</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
          <div id="ui-segmented-mount"></div>
          <pallattu-segmented id="ui-segmented-wc"></pallattu-segmented>
        </div>
        <div id="ui-chips-mount"></div>
        <pallattu-chip-group id="ui-chips-wc"></pallattu-chip-group>
      </div>
    `;
    const segStatus = document.getElementById('ui-segmented-status')!;
    new PallattuSegmented(document.getElementById('ui-segmented-mount')!, {
      ariaLabel: 'Aggregation interval',
      value: 'day',
      options: [
        { id: 'hour', label: 'Hourly' },
        { id: 'day', label: 'Daily', badge: '24h' },
        { id: 'week', label: 'Weekly' },
      ],
      onChange: (ev) => {
        segStatus.textContent = `Segment: ${String(ev.value)}`;
      },
    });
    const segWc = document.getElementById('ui-segmented-wc') as PallattuSegmentedElement;
    segWc.options = {
      ariaLabel: 'Metrics filter',
      multiple: true,
      value: ['cpu'],
      options: [
        { id: 'cpu', label: 'CPU' },
        { id: 'mem', label: 'Memory' },
        { id: 'net', label: 'Network' },
      ],
    };
    const chipsController = new PallattuChipGroup(document.getElementById('ui-chips-mount')!, {
      ariaLabel: 'Fleet filters',
      selectable: true,
      showClearAll: true,
      items: initialChips,
      onChange: (ev) => {
        segStatus.textContent = `Chips (${ev.action}): ${ev.selectedIds.join(', ') || 'none'}`;
      },
    });
    document.getElementById('ui-chips-reset')!.addEventListener('click', () => {
      chipsController.update({ items: initialChips.map((item) => ({ ...item })) });
      segStatus.textContent = 'Chips reset to default selection';
    });
    const chipsWc = document.getElementById('ui-chips-wc') as PallattuChipGroupElement;
    chipsWc.options = {
      ariaLabel: 'WC tags',
      selectable: true,
      items: [
        { id: 'wc-a', label: 'v1.9', selected: true },
        { id: 'wc-b', label: 'WCAG AA', selected: false },
      ],
    };
  }

  // 20. Breadcrumbs & Pagination Demo
  const navHost = document.getElementById('standalone-ui-navigation');
  if (navHost) {
    registerPallattuBreadcrumbsElement();
    registerPallattuPaginationElement();
    navHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <span id="ui-navigation-status" style="font-size:12px;color:var(--text-muted);">Page 2 of 10 (25 per page)</span>
        <div id="ui-breadcrumbs-mount"></div>
        <pallattu-breadcrumbs id="ui-breadcrumbs-wc"></pallattu-breadcrumbs>
        <div id="ui-pagination-mount"></div>
        <pallattu-pagination id="ui-pagination-wc"></pallattu-pagination>
      </div>
    `;
    const navStatus = document.getElementById('ui-navigation-status')!;
    new PallattuBreadcrumbs(document.getElementById('ui-breadcrumbs-mount')!, {
      ariaLabel: 'Inventory path',
      maxItems: 3,
      items: [
        { id: 'org', label: 'Pallattu Ops', href: '#org' },
        { id: 'region', label: 'North Hub', href: '#north' },
        { id: 'zone', label: 'Zone B', href: '#zone-b' },
        { id: 'rack', label: 'Rack 14', href: '#rack-14' },
        { id: 'cam', label: 'Thermal Camera #104', current: true },
      ],
      onExpand: () => {
        navStatus.textContent = 'Expanded collapsed breadcrumb trail';
      },
      onNavigate: (item) => {
        navStatus.textContent = `Navigated breadcrumb: ${item.label}`;
      },
    });
    const bcWc = document.getElementById('ui-breadcrumbs-wc') as PallattuBreadcrumbsElement;
    bcWc.options = {
      items: [
        { id: 'home', label: 'Home', href: '#home' },
        { id: 'ui', label: 'UI Kit', href: '#ui' },
        { id: 'cur', label: 'Breadcrumbs', current: true },
      ],
    };
    new PallattuPagination(document.getElementById('ui-pagination-mount')!, {
      ariaLabel: 'Telemetry records pagination',
      page: 2,
      totalItems: 248,
      pageSize: 25,
      pageSizeOptions: [10, 25, 50],
      showFirstLast: true,
      onChange: (ev) => {
        navStatus.textContent = `Page ${ev.page} (${ev.pageSize} per page)`;
      },
    });
    const pgWc = document.getElementById('ui-pagination-wc') as PallattuPaginationElement;
    pgWc.options = { ariaLabel: 'WC Pager', page: 1, totalPages: 6 };
  }

  // 21. Range Slider Demo
  const sliderHost = document.getElementById('standalone-ui-slider');
  if (sliderHost) {
    registerPallattuSliderElement();
    sliderHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <span id="ui-slider-status" style="font-size:12px;color:var(--text-muted);">Opacity: 75% · Latency Band: 80 - 260 ms</span>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">
          <div id="ui-slider-single-mount"></div>
          <div id="ui-slider-range-mount"></div>
        </div>
        <pallattu-slider id="ui-slider-wc"></pallattu-slider>
      </div>
    `;
    const sliderStatus = document.getElementById('ui-slider-status')!;
    new PallattuSlider(document.getElementById('ui-slider-single-mount')!, {
      id: 'ui-demo-slider-single',
      label: 'Overlay Opacity',
      mode: 'single',
      min: 0,
      max: 100,
      step: 5,
      value: 75,
      unit: '%',
      ticks: [
        { value: 0, label: '0%' },
        { value: 50, label: '50%' },
        { value: 100, label: '100%' },
      ],
      onChange: (ev) => {
        sliderStatus.textContent = `Opacity: ${ev.value}%`;
      },
    });
    new PallattuSlider(document.getElementById('ui-slider-range-mount')!, {
      id: 'ui-demo-slider-range',
      label: 'Target Latency Band',
      mode: 'range',
      min: 0,
      max: 500,
      step: 10,
      range: [80, 260],
      unit: ' ms',
      onChange: (ev) => {
        sliderStatus.textContent = `Latency Band: ${ev.range[0]} - ${ev.range[1]} ms`;
      },
    });
    const sliderWc = document.getElementById('ui-slider-wc') as PallattuSliderElement;
    sliderWc.options = { label: '<pallattu-slider> Alert Threshold', mode: 'single', min: 10, max: 90, value: 45, unit: ' C' };
  }

  // 22. File Upload Dropzone Demo
  const uploadHost = document.getElementById('standalone-ui-file-upload');
  if (uploadHost) {
    registerPallattuFileUploadElement();
    uploadHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <span id="ui-upload-status" style="font-size:12px;color:var(--text-muted);">1 sample file queued · drop or select .csv / .json / .txt files</span>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start;">
          <div id="ui-upload-mount"></div>
          <div>
            <div style="font-size:12px;font-weight:600;margin-bottom:4px;">&lt;pallattu-file-upload&gt; Web Component</div>
            <pallattu-file-upload id="ui-upload-wc"></pallattu-file-upload>
          </div>
        </div>
      </div>
    `;
    const uploadStatus = document.getElementById('ui-upload-status')!;
    new PallattuFileUpload(document.getElementById('ui-upload-mount')!, {
      id: 'ui-demo-upload',
      label: 'Telemetry Batch Import',
      description: 'Accepts .csv, .json, .txt up to 5 MB (max 4 files).',
      accept: ['.csv', '.json', '.txt'],
      multiple: true,
      maxFileSize: 5 * 1024 * 1024,
      maxFiles: 4,
      files: [{ id: 'sample-1', name: 'sensor-april.csv', size: 48200, status: 'done', progress: 100 }],
      onFilesChange: (files) => {
        uploadStatus.textContent = `Queue (${files.length}): ${files.map((f) => `${f.name} [${f.status}]`).join(', ') || 'empty'}`;
      },
      onUpload: async (_item, _rawFile, { signal, onProgress }) => {
        onProgress(40);
        await new Promise((resolve) => setTimeout(resolve, 60));
        if (signal.aborted) throw new Error('Cancelled');
        onProgress(100);
      },
    });
    const uploadWc = document.getElementById('ui-upload-wc') as PallattuFileUploadElement;
    uploadWc.options = { label: 'Attachment', accept: ['.pdf', '.png'], multiple: false };
  }

  // 23. Responsive App Shell Demo
  const shellHost = document.getElementById('standalone-ui-app-shell');
  if (shellHost) {
    registerPallattuAppShellElement();
    shellHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <span id="ui-shell-status" style="font-size:12px;color:var(--text-muted);">Active route: overview · Sidebar expanded</span>
        <div id="ui-shell-mount"></div>
        <pallattu-app-shell id="ui-shell-wc"></pallattu-app-shell>
      </div>
    `;
    const shellStatus = document.getElementById('ui-shell-status')!;
    const shellController = new PallattuAppShell(document.getElementById('ui-shell-mount')!, {
      id: 'ui-demo-shell',
      brandTitle: 'Pallattu Ops',
      headerSubtitle: 'North Region',
      activeNavId: 'overview',
      minHeight: 300,
      navGroups: [
        {
          id: 'core',
          label: 'Operations',
          collapsible: true,
          items: [
            { id: 'overview', label: 'Fleet Overview', icon: 'info' },
            { id: 'alerts', label: 'Active Alerts', icon: 'warning', badge: '2' },
            { id: 'reports', label: 'Daily Reports', icon: 'file' },
          ],
        },
        {
          id: 'admin',
          label: 'System',
          collapsible: true,
          items: [{ id: 'tokens', label: 'Design Tokens', icon: 'shield' }],
        },
      ],
      mainText: 'Fleet Overview: all 48 field devices reporting nominally.',
      onNavSelect: (item) => {
        shellController.update({
          activeNavId: item.id,
          mainText: `Viewing ${item.label} (${item.id}).`,
        });
        shellStatus.textContent = `Active route: ${item.id}`;
      },
      onCollapseChange: (collapsed) => {
        shellStatus.textContent = `Sidebar ${collapsed ? 'collapsed to rail' : 'expanded'}`;
      },
    });
    const shellWc = document.getElementById('ui-shell-wc') as PallattuAppShellElement;
    shellWc.options = {
      brandTitle: '<pallattu-app-shell>',
      minHeight: 200,
      activeNavId: 'wc-home',
      navGroups: [{ id: 'g1', label: 'Workspace', items: [{ id: 'wc-home', label: 'Home' }] }],
      mainText: 'Custom Element app frame ready.',
    };
  }
}
