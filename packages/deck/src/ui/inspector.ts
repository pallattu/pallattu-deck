import type { ComputedFieldOp, ComputedFieldSpec } from '@pallattu/data';
import type {
  AggregationOp,
  DatasetRelationship,
  DeckActionConfig,
  DeckPageConfig,
  DeckParameterConfig,
  DeckSectionConfig,
  QueryResult,
  QuerySpec,
  RegisteredDataset,
  WidgetConfig,
} from '../core/types.js';
import {
  appendActionsAndConditionsControls,
  clearInspectorActionDraft,
  saveInspectorActionDraft,
} from './inspector-actions.js';
import {
  AGG_OPS,
  appendChartDataControls,
  appendChartInteractionControls,
  appendChartStyleControls,
} from './inspector-chart.js';
import { appendModelingControls } from './inspector-modeling.js';
import {
  appendTableDataControls,
  appendTableInteractionControls,
  appendTableStyleControls,
} from './inspector-table.js';

type InspectorTabId = 'data' | 'style' | 'interactions';

const INSPECTOR_TABS: ReadonlyArray<{ id: InspectorTabId; label: string }> = [
  { id: 'data', label: 'Data' },
  { id: 'style', label: 'Style' },
  { id: 'interactions', label: 'Interactions' },
];

const inspectorTabState = new WeakMap<HTMLElement, InspectorTabId>();
let nextInspectorId = 0;
const inspectorIdMap = new WeakMap<HTMLElement, number>();

function getInspectorPrefix(container: HTMLElement): string {
  let id = inspectorIdMap.get(container);
  if (id === undefined) {
    id = ++nextInspectorId;
    inspectorIdMap.set(container, id);
  }
  return `pd-insp-${id}`;
}

export interface InspectorCallbacks {
  datasets: RegisteredDataset[];
  relationships?: DatasetRelationship[];
  pages?: DeckPageConfig[];
  sections?: DeckSectionConfig[];
  parameters?: DeckParameterConfig[];
  actions?: DeckActionConfig[];
  onAddAction?: (action: DeckActionConfig) => void;
  onRemoveAction?: (actionId: string) => void;
  onAddRelationship?: (rel: DatasetRelationship) => void;
  previewQuery?: (
    spec: QuerySpec
  ) => { ok: true; result: QueryResult } | { ok: false; error: string };
  onUpdate: (widgetId: string, patch: Partial<Omit<WidgetConfig, 'id'>>) => void;
  onDuplicate?: (widgetId: string) => void;
  onRemove: (widgetId: string) => void;
  onClose: () => void;
}

function createFieldGroup(labelText: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'pd-inspector-field';
  const label = document.createElement('span');
  label.className = 'pd-inspector-label';
  label.textContent = labelText;
  wrap.append(label, control);
  return wrap;
}

function createSelect(
  options: Array<{ value: string; label: string }>,
  selected: string,
  onChange: (value: string) => void
): HTMLSelectElement {
  const select = document.createElement('select');
  select.className = 'pd-select';
  for (const item of options) {
    const opt = document.createElement('option');
    opt.value = item.value;
    opt.textContent = item.label;
    if (item.value === selected) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

export function renderInspector(
  container: HTMLElement,
  widget: WidgetConfig | null,
  callbacks: InspectorCallbacks
): void {
  if (widget) {
    saveInspectorActionDraft(container, widget.id);
  } else {
    clearInspectorActionDraft(container);
  }

  container.innerHTML = '';

  if (!widget) {
    inspectorTabState.delete(container);
    container.style.display = 'none';
    return;
  }

  container.dataset.pdInspectorWidgetId = widget.id;
  container.style.display = 'flex';

  const activeTab: InspectorTabId = inspectorTabState.get(container) ?? 'data';
  const idPrefix = getInspectorPrefix(container);

  const header = document.createElement('div');
  header.className = 'pd-inspector-header';

  const heading = document.createElement('div');
  heading.className = 'pd-inspector-heading';
  heading.textContent = 'Widget Settings';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pd-widget-remove pd-inspector-close';
  closeBtn.setAttribute('aria-label', 'Close inspector');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', callbacks.onClose);

  header.append(heading, closeBtn);

  // Title stays visible above tabs across all sections
  const titleBar = document.createElement('div');
  titleBar.className = 'pd-inspector-title-bar';
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'pd-input';
  titleInput.value = widget.title;
  titleInput.addEventListener('change', () => {
    callbacks.onUpdate(widget.id, { title: titleInput.value });
  });
  titleBar.appendChild(createFieldGroup('Title', titleInput));

  // Accessible progressive-disclosure tablist
  const tablist = document.createElement('div');
  tablist.className = 'pd-inspector-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Widget settings sections');
  tablist.dataset.pdInspectorTabs = 'true';

  const dataPanel = document.createElement('div');
  const stylePanel = document.createElement('div');
  const interactionsPanel = document.createElement('div');
  const panels: Record<InspectorTabId, HTMLElement> = {
    data: dataPanel,
    style: stylePanel,
    interactions: interactionsPanel,
  };
  const tabButtons: HTMLButtonElement[] = [];

  const activateTab = (nextTab: InspectorTabId, focusBtn = false): void => {
    inspectorTabState.set(container, nextTab);
    for (let i = 0; i < INSPECTOR_TABS.length; i += 1) {
      const tab = INSPECTOR_TABS[i]!;
      const btn = tabButtons[i]!;
      const selected = tab.id === nextTab;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      panels[tab.id].hidden = !selected;
      if (selected && focusBtn) btn.focus();
    }
  };

  for (let i = 0; i < INSPECTOR_TABS.length; i += 1) {
    const tab = INSPECTOR_TABS[i]!;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pd-inspector-tab';
    btn.id = `${idPrefix}-tab-${tab.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', `${idPrefix}-panel-${tab.id}`);
    btn.setAttribute('aria-selected', tab.id === activeTab ? 'true' : 'false');
    btn.tabIndex = tab.id === activeTab ? 0 : -1;
    btn.dataset.pdInspectorTab = tab.id;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => activateTab(tab.id));
    btn.addEventListener('keydown', (ev) => {
      let nextIdx = -1;
      if (ev.key === 'ArrowRight') nextIdx = (i + 1) % INSPECTOR_TABS.length;
      else if (ev.key === 'ArrowLeft') nextIdx = (i - 1 + INSPECTOR_TABS.length) % INSPECTOR_TABS.length;
      else if (ev.key === 'Home') nextIdx = 0;
      else if (ev.key === 'End') nextIdx = INSPECTOR_TABS.length - 1;
      if (nextIdx >= 0) {
        ev.preventDefault();
        activateTab(INSPECTOR_TABS[nextIdx]!.id, true);
      }
    });
    tabButtons.push(btn);
    tablist.appendChild(btn);

    const panel = panels[tab.id];
    panel.className = 'pd-inspector-panel';
    panel.id = `${idPrefix}-panel-${tab.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', btn.id);
    panel.dataset.pdInspectorPanel = tab.id;
    panel.hidden = tab.id !== activeTab;
  }

  const form = document.createElement('div');
  form.className = 'pd-inspector-body';
  form.append(dataPanel, stylePanel, interactionsPanel);

  const activeDatasetId = widget.query?.datasetId ?? widget.datasetId ?? callbacks.datasets[0]?.id ?? '';
  const activeDataset = callbacks.datasets.find((d) => d.id === activeDatasetId);

  if (widget.type === 'chart' || widget.type === 'kpi' || widget.type === 'table') {
    if (callbacks.datasets.length > 0) {
      const datasetSelect = createSelect(
        callbacks.datasets.map((d) => ({ value: d.id, label: d.name })),
        activeDatasetId,
        (nextDatasetId) => {
          const nextDs = callbacks.datasets.find((d) => d.id === nextDatasetId);
          const firstDim = nextDs?.schema.find((f) => f.role === 'dimension')?.name ?? nextDs?.schema[0]?.name;
          const firstMeasure = nextDs?.schema.find((f) => f.role === 'measure')?.name ?? nextDs?.schema[0]?.name;
          if (widget.type === 'chart' && firstDim && firstMeasure) {
            callbacks.onUpdate(widget.id, {
              datasetId: nextDatasetId,
              query: {
                datasetId: nextDatasetId,
                groupBy: [firstDim],
                aggregations: [{ field: firstMeasure, op: 'sum', as: firstMeasure }],
              },
              options: { xField: firstDim, yField: firstMeasure },
            });
          } else if (widget.type === 'kpi' && firstMeasure) {
            callbacks.onUpdate(widget.id, {
              datasetId: nextDatasetId,
              query: {
                datasetId: nextDatasetId,
                aggregations: [{ field: firstMeasure, op: 'sum', as: firstMeasure }],
              },
              options: { yField: firstMeasure },
            });
          } else {
            callbacks.onUpdate(widget.id, {
              datasetId: nextDatasetId,
              query: { datasetId: nextDatasetId },
            });
          }
        }
      );
      dataPanel.appendChild(createFieldGroup('Dataset', datasetSelect));
    }
  }

  if (widget.type === 'chart' && activeDataset) {
    appendChartDataControls(dataPanel, widget, activeDataset, callbacks.onUpdate, {
      createFieldGroup,
      createSelect,
    });
    appendChartStyleControls(stylePanel, widget, callbacks.onUpdate, {
      createFieldGroup,
      createSelect,
    });
    appendChartInteractionControls(interactionsPanel, widget, callbacks.onUpdate);
  }

  if (widget.type === 'table' && activeDataset) {
    appendTableDataControls(dataPanel, widget, activeDataset, callbacks, {
      createFieldGroup,
      createSelect,
    });
    appendTableStyleControls(stylePanel, widget, activeDataset, callbacks, {
      createFieldGroup,
      createSelect,
    });
    appendTableInteractionControls(interactionsPanel, widget, callbacks, {
      createFieldGroup,
      createSelect,
    });
  }

  if ((widget.type === 'chart' || widget.type === 'kpi' || widget.type === 'table') && activeDataset) {
    const numericFields = activeDataset.schema.filter((f) => f.type === 'number');
    if (numericFields.length >= 1) {
      const cfContainer = document.createElement('div');
      cfContainer.style.display = 'flex';
      cfContainer.style.flexDirection = 'column';
      cfContainer.style.gap = '6px';

      const currentComputed = widget.query?.computedFields ?? [];
      for (const cf of currentComputed) {
        const chip = document.createElement('div');
        chip.style.display = 'flex';
        chip.style.alignItems = 'center';
        chip.style.justifyContent = 'space-between';
        chip.style.fontSize = '12px';
        const label = document.createElement('span');
        label.textContent = `${cf.as} = ${String(cf.left ?? '')} ${cf.op ?? ''} ${String(cf.right ?? '')}`;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'pd-btn-mini';
        rm.textContent = '×';
        rm.setAttribute('aria-label', `Remove computed field ${cf.as}`);
        rm.addEventListener('click', () => {
          const next = currentComputed.filter((item) => item.as !== cf.as);
          callbacks.onUpdate(widget.id, {
            query: {
              ...(widget.query ?? { datasetId: activeDataset.id }),
              datasetId: activeDataset.id,
              computedFields: next.length > 0 ? next : undefined,
            },
          });
        });
        chip.append(label, rm);
        cfContainer.appendChild(chip);
      }

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'pd-input';
      nameInput.placeholder = 'Field name (e.g. unitPrice)';
      nameInput.setAttribute('aria-label', 'Computed field name');

      const leftSel = createSelect(
        numericFields.map((f) => ({ value: f.name, label: f.label ?? f.name })),
        numericFields[0]!.name,
        () => {}
      );
      leftSel.setAttribute('aria-label', 'Computed field left operand');

      const opSel = createSelect(
        [
          { value: 'add', label: '+ (add)' },
          { value: 'sub', label: '- (sub)' },
          { value: 'mul', label: '* (mul)' },
          { value: 'div', label: '/ (div)' },
        ],
        'div',
        () => {}
      );
      opSel.setAttribute('aria-label', 'Computed field operator');

      const rightSel = createSelect(
        numericFields.map((f) => ({ value: f.name, label: f.label ?? f.name })),
        numericFields[Math.min(1, numericFields.length - 1)]!.name,
        () => {}
      );
      rightSel.setAttribute('aria-label', 'Computed field right operand');

      const addCfBtn = document.createElement('button');
      addCfBtn.type = 'button';
      addCfBtn.className = 'pd-btn';
      addCfBtn.textContent = '+ Add Computed Field';
      addCfBtn.addEventListener('click', () => {
        const as = nameInput.value.trim();
        if (!as) return;
        const spec: ComputedFieldSpec = {
          as,
          op: opSel.value as ComputedFieldOp,
          left: leftSel.value,
          right: rightSel.value,
        };
        callbacks.onUpdate(widget.id, {
          query: {
            ...(widget.query ?? { datasetId: activeDataset.id }),
            datasetId: activeDataset.id,
            computedFields: [...currentComputed.filter((c) => c.as !== as), spec],
          },
        });
      });

      cfContainer.append(nameInput, leftSel, opSel, rightSel, addCfBtn);
      dataPanel.appendChild(createFieldGroup('Computed Fields', cfContainer));
    }
  }

  if (widget.type === 'kpi' && activeDataset) {
    const currentAgg = widget.query?.aggregations?.[0];
    const currentField = currentAgg?.field ?? '*';
    const currentOp: AggregationOp = currentAgg?.op ?? 'sum';
    const fieldOptions = [
      { value: '*', label: 'All Rows (*)' },
      ...activeDataset.schema.map((f) => ({ value: f.name, label: f.label ?? f.name })),
    ];

    const fieldSelect = createSelect(fieldOptions, currentField, (nextField) => {
      const alias = nextField === '*' ? 'count' : nextField;
      const op: AggregationOp = nextField === '*' ? 'count' : currentOp;
      callbacks.onUpdate(widget.id, {
        query: {
          datasetId: activeDataset.id,
          aggregations: [{ field: nextField, op, as: alias }],
        },
        options: { yField: alias },
      });
    });
    dataPanel.appendChild(createFieldGroup('Metric Field', fieldSelect));

    const opSelect = createSelect(AGG_OPS, currentOp, (nextOp) => {
      const alias = currentField === '*' ? 'count' : currentField;
      callbacks.onUpdate(widget.id, {
        query: {
          datasetId: activeDataset.id,
          aggregations: [{ field: currentField, op: nextOp as AggregationOp, as: alias }],
        },
        options: { yField: alias },
      });
    });
    dataPanel.appendChild(createFieldGroup('Aggregation', opSelect));

    const subInput = document.createElement('input');
    subInput.type = 'text';
    subInput.className = 'pd-input';
    subInput.value = typeof widget.options?.kpiLabel === 'string' ? widget.options.kpiLabel : '';
    subInput.addEventListener('change', () => {
      callbacks.onUpdate(widget.id, { options: { kpiLabel: subInput.value } });
    });
    dataPanel.appendChild(createFieldGroup('Subtitle', subInput));
  }

  if (widget.type === 'text') {
    const textarea = document.createElement('textarea');
    textarea.className = 'pd-textarea';
    textarea.rows = 4;
    textarea.value = typeof widget.options?.content === 'string' ? widget.options.content : '';
    textarea.addEventListener('change', () => {
      callbacks.onUpdate(widget.id, { options: { content: textarea.value } });
    });
    dataPanel.appendChild(createFieldGroup('Content', textarea));
  }

  if (activeDataset) {
    appendModelingControls(dataPanel, {
      widget,
      activeDataset,
      datasets: callbacks.datasets,
      relationships: callbacks.relationships ?? [],
      onAddRelationship: callbacks.onAddRelationship,
      previewQuery: callbacks.previewQuery,
      onUpdate: callbacks.onUpdate,
    });
  }

  appendActionsAndConditionsControls(
    interactionsPanel,
    {
      container,
      widget,
      pages: callbacks.pages,
      parameters: callbacks.parameters,
      actions: callbacks.actions,
      onAddAction: callbacks.onAddAction,
      onRemoveAction: callbacks.onRemoveAction,
      onUpdate: callbacks.onUpdate,
    },
    { createFieldGroup, createSelect }
  );

  const hasSections = Boolean(callbacks.sections && callbacks.sections.length > 0);
  if (hasSections || widget.sectionId !== undefined || widget.pageBreakBefore !== undefined) {
    const compSection = document.createElement('div');
    compSection.className = 'pd-inspector-field pd-composition-section';
    compSection.setAttribute('data-pd-composition-section', 'true');

    const sectionTitle = document.createElement('div');
    sectionTitle.className = 'pd-inspector-label';
    sectionTitle.textContent = 'Section & Pagination';
    compSection.appendChild(sectionTitle);

    if (hasSections) {
      const secSelect = createSelect(
        [
          { value: '', label: 'Ungrouped' },
          ...(callbacks.sections ?? []).map((s) => ({
            value: s.id,
            label: s.title,
          })),
        ],
        widget.sectionId ?? '',
        (val) => {
          callbacks.onUpdate(widget.id, { sectionId: val || undefined });
        }
      );
      secSelect.setAttribute('data-pd-widget-section', 'true');
      secSelect.setAttribute('aria-label', 'Widget section');
      compSection.appendChild(secSelect);
    }

    const pbLabel = document.createElement('label');
    pbLabel.className = 'pd-param-checkbox-label';
    const pbCheck = document.createElement('input');
    pbCheck.type = 'checkbox';
    pbCheck.checked = Boolean(widget.pageBreakBefore);
    pbCheck.setAttribute('data-pd-widget-page-break', 'true');
    pbCheck.setAttribute('aria-label', 'Page break before widget');
    pbCheck.addEventListener('change', () => {
      callbacks.onUpdate(widget.id, { pageBreakBefore: pbCheck.checked });
    });
    const pbText = document.createElement('span');
    pbText.textContent = 'Page break before widget';
    pbLabel.append(pbCheck, pbText);
    compSection.appendChild(pbLabel);

    stylePanel.appendChild(compSection);
  }

  const footer = document.createElement('div');
  footer.className = 'pd-inspector-footer';
  footer.style.display = 'flex';
  footer.style.gap = '8px';

  if (callbacks.onDuplicate) {
    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'pd-btn';
    dupBtn.textContent = 'Duplicate Widget';
    dupBtn.addEventListener('click', () => callbacks.onDuplicate?.(widget.id));
    footer.appendChild(dupBtn);
  }

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'pd-btn pd-btn-danger';
  deleteBtn.textContent = 'Delete Widget';
  deleteBtn.addEventListener('click', () => callbacks.onRemove(widget.id));
  footer.appendChild(deleteBtn);

  if (stylePanel.childElementCount === 0) {
    const emptyStyle = document.createElement('div');
    emptyStyle.className = 'pd-inspector-empty';
    emptyStyle.textContent = 'No additional style settings for this widget.';
    stylePanel.appendChild(emptyStyle);
  }
  if (interactionsPanel.childElementCount === 0) {
    const emptyInteractions = document.createElement('div');
    emptyInteractions.className = 'pd-inspector-empty';
    emptyInteractions.textContent = 'No interaction settings for this widget.';
    interactionsPanel.appendChild(emptyInteractions);
  }

  container.append(header, titleBar, tablist, form, footer);
}
