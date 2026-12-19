import { describe, expect, it } from 'vitest';

import {
  Deck,
  PallattuDeck,
  DeckElement,
  PallattuDeckElement,
  registerDeckElement,
  registerPallattuDeckElement,
} from '../src/index.js';
import {
  Table,
  PallattuTable,
  TableElement,
  PallattuTableElement,
  registerTableElement,
  registerPallattuTableElement,
} from '../../table/src/index.js';
import {
  Chart,
  PallattuChart,
  ChartCore,
  PallattuChartCore,
  ChartElement,
  PallattuChartElement,
  registerChartElement,
  registerPallattuChartElement,
} from '../../charts/src/index.js';
import {
  ChartCore as SubpathChartCore,
  PallattuChartCore as SubpathPallattuChartCore,
} from '../../charts/src/entries/core.js';
import {
  Flow,
  PallattuFlow,
  FlowCore,
  PallattuFlowCore,
  FlowEditor,
  PallattuFlowEditor,
  FlowElement,
  PallattuFlowElement,
  FlowEditorElement,
  PallattuFlowEditorElement,
  registerFlowElement,
  registerPallattuFlowElement,
  registerFlowEditorElement,
  registerPallattuFlowEditorElement,
} from '../../flow/src/index.js';
import {
  remarkFlow,
  remarkPallattuFlow,
  markdownItFlow,
  markdownItPallattuFlow,
} from '../../flow/src/markdown.js';
import {
  Ingest,
  PallattuIngest,
  IngestElement,
  PallattuIngestElement,
  registerIngestElement,
  registerPallattuIngestElement,
} from '../../ingest/src/index.js';
import {
  Export,
  PallattuExport,
  ExportElement,
  PallattuExportElement,
  registerExportElement,
  registerPallattuExportElement,
} from '../../export/src/index.js';
import {
  Schedule,
  PallattuSchedule,
  ScheduleElement,
  PallattuScheduleElement,
  registerScheduleElement,
  registerPallattuScheduleElement,
} from '../../schedule/src/index.js';
import {
  Query,
  PallattuQuery,
  QueryElement,
  PallattuQueryElement,
  registerQueryElement,
  registerPallattuQueryElement,
} from '../../query/src/index.js';
import {
  Diff,
  PallattuDiff,
  DiffElement,
  PallattuDiffElement,
  registerDiffElement,
  registerPallattuDiffElement,
} from '../../diff/src/index.js';
import {
  Form,
  PallattuForm,
  FormElement,
  PallattuFormElement,
  registerFormElement,
  registerPallattuFormElement,
} from '../../forms/src/index.js';
import {
  Badge,
  PallattuBadge,
  Switch,
  PallattuSwitch,
  SwitchElement,
  PallattuSwitchElement,
  Tabs,
  PallattuTabs,
  TabsElement,
  PallattuTabsElement,
  registerTabsElement,
  registerPallattuTabsElement,
  ToastRegion,
  PallattuToastRegion,
  ToastElement,
  PallattuToastElement,
  registerToastElement,
  registerPallattuToastElement,
} from '../../ui/src/index.js';

describe('clean unprefixed exports & deprecated Pallattu* alias identity', () => {
  it('exports identical runtime constructors and functions for all core & product packages', () => {
    expect(Deck).toBe(PallattuDeck);
    expect(DeckElement).toBe(PallattuDeckElement);
    expect(registerDeckElement).toBe(registerPallattuDeckElement);

    expect(Table).toBe(PallattuTable);
    expect(TableElement).toBe(PallattuTableElement);
    expect(registerTableElement).toBe(registerPallattuTableElement);

    expect(Chart).toBe(PallattuChart);
    expect(ChartCore).toBe(PallattuChartCore);
    expect(SubpathChartCore).toBe(SubpathPallattuChartCore);
    expect(ChartElement).toBe(PallattuChartElement);
    expect(registerChartElement).toBe(registerPallattuChartElement);

    expect(Flow).toBe(PallattuFlow);
    expect(FlowCore).toBe(PallattuFlowCore);
    expect(FlowEditor).toBe(PallattuFlowEditor);
    expect(FlowElement).toBe(PallattuFlowElement);
    expect(FlowEditorElement).toBe(PallattuFlowEditorElement);
    expect(registerFlowElement).toBe(registerPallattuFlowElement);
    expect(registerFlowEditorElement).toBe(registerPallattuFlowEditorElement);
    expect(remarkFlow).toBe(remarkPallattuFlow);
    expect(markdownItFlow).toBe(markdownItPallattuFlow);

    expect(Ingest).toBe(PallattuIngest);
    expect(IngestElement).toBe(PallattuIngestElement);
    expect(registerIngestElement).toBe(registerPallattuIngestElement);

    expect(Export).toBe(PallattuExport);
    expect(ExportElement).toBe(PallattuExportElement);
    expect(registerExportElement).toBe(registerPallattuExportElement);

    expect(Schedule).toBe(PallattuSchedule);
    expect(ScheduleElement).toBe(PallattuScheduleElement);
    expect(registerScheduleElement).toBe(registerPallattuScheduleElement);

    expect(Query).toBe(PallattuQuery);
    expect(QueryElement).toBe(PallattuQueryElement);
    expect(registerQueryElement).toBe(registerPallattuQueryElement);

    expect(Diff).toBe(PallattuDiff);
    expect(DiffElement).toBe(PallattuDiffElement);
    expect(registerDiffElement).toBe(registerPallattuDiffElement);

    expect(Form).toBe(PallattuForm);
    expect(FormElement).toBe(PallattuFormElement);
    expect(registerFormElement).toBe(registerPallattuFormElement);
  });

  it('exports identical runtime constructors and registrars for @pallattu/ui', () => {
    expect(Badge).toBe(PallattuBadge);
    expect(Switch).toBe(PallattuSwitch);
    expect(SwitchElement).toBe(PallattuSwitchElement);
    expect(Tabs).toBe(PallattuTabs);
    expect(TabsElement).toBe(PallattuTabsElement);
    expect(registerTabsElement).toBe(registerPallattuTabsElement);
    expect(ToastRegion).toBe(PallattuToastRegion);
    expect(ToastElement).toBe(PallattuToastElement);
    expect(registerToastElement).toBe(registerPallattuToastElement);
  });
});
