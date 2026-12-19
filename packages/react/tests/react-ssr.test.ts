import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Chart,
  Deck,
  Flow,
  Form,
  Ingest,
  Query,
  Schedule,
  Diff,
  Table,
  PallattuChartView,
  PallattuDeckView,
  PallattuDiffView,
  PallattuFlowView,
  PallattuFormView,
  PallattuIngestView,
  PallattuQueryView,
  PallattuScheduleView,
  PallattuTableView,
} from '../src/index.js';
import { ChartCore, PallattuChartCoreView } from '../src/charts/core.js';
import { BarChartView } from '../src/charts/cartesian.js';
import { DonutChartView } from '../src/charts/pie.js';
import { FunnelChartView } from '../src/charts/funnel.js';
import { GeoMapChartView } from '../src/charts/geo.js';
import { KpiCardView } from '../src/charts/kpi.js';
import { SankeyChartView } from '../src/charts/sankey.js';
import {
  Badge,
  Switch,
  Tabs,
  Toast,
  PallattuAvatarGroupView,
  PallattuAvatarView,
  PallattuBadgeView,
  PallattuCalendarView,
  PallattuCalloutView,
  PallattuCardGridView,
  PallattuCardView,
  PallattuComboboxView,
  PallattuDescriptionListView,
  PallattuDividerView,
  PallattuEmptyStateView,
  PallattuKbdView,
  PallattuProgressView,
  PallattuSkeletonView,
  PallattuStatStripView,
  PallattuSwitchView,
  PallattuTabsView,
  PallattuToastView,
  PallattuTreeView,
} from '../src/ui.js';

describe('@pallattu/react SSR rendering', () => {
  it('renders PallattuTableView, PallattuChartView, PallattuIngestView, and PallattuDeckView cleanly via renderToString', () => {
    const tableHtml = renderToString(
      createElement(PallattuTableView, {
        rows: [{ id: '1', name: 'Alpha', amount: 100 }],
        className: 'ssr-table',
      })
    );
    expect(tableHtml).toContain('ssr-table');

    const chartHtml = renderToString(
      createElement(PallattuChartView, {
        type: 'bar',
        xField: 'q',
        yField: 'v',
        data: [{ q: 'Q1', v: 10 }],
        className: 'ssr-chart',
      })
    );
    expect(chartHtml).toContain('ssr-chart');

    const deckHtml = renderToString(
      createElement(PallattuDeckView, {
        mode: 'view',
        theme: 'light',
        className: 'ssr-deck',
      })
    );
    expect(deckHtml).toContain('ssr-deck');

    const ingestHtml = renderToString(
      createElement(PallattuIngestView, {
        schema: { fields: [{ key: 'orderId', type: 'string', required: true }] },
        className: 'ssr-ingest',
      })
    );
    expect(ingestHtml).toContain('ssr-ingest');

    const scheduleHtml = renderToString(
      createElement(PallattuScheduleView, {
        resources: [{ id: 'r1', label: 'Team' }],
        tasks: [],
        className: 'ssr-schedule',
      })
    );
    expect(scheduleHtml).toContain('ssr-schedule');
  });

  it('renders PallattuChartCoreView and modular per-family chart components cleanly via renderToString', () => {
    const coreHtml = renderToString(
      createElement(PallattuChartCoreView, {
        type: 'gauge',
        gauge: { value: 78, max: 100 },
        data: [],
        className: 'ssr-core-chart',
      })
    );
    expect(coreHtml).toContain('ssr-core-chart');

    const samples = [
      ['ssr-bar', createElement(BarChartView, { xField: 'q', yField: 'v', data: [{ q: 'Q1', v: 10 }], className: 'ssr-bar' })],
      ['ssr-donut', createElement(DonutChartView, { xField: 'k', yField: 'v', data: [{ k: 'A', v: 5 }], className: 'ssr-donut' })],
      ['ssr-funnel', createElement(FunnelChartView, { xField: 'stage', yField: 'users', data: [], className: 'ssr-funnel' })],
      ['ssr-geo', createElement(GeoMapChartView, { data: [], className: 'ssr-geo' })],
      ['ssr-kpi', createElement(KpiCardView, { yField: 'arr', data: [{ arr: 1000 }], className: 'ssr-kpi' })],
      ['ssr-sankey', createElement(SankeyChartView, { data: [], className: 'ssr-sankey' })],
    ] as const;

    for (const [cls, el] of samples) {
      expect(renderToString(el)).toContain(cls);
    }
  });

  it('keeps modular React chart entry points isolated from the root @pallattu/charts bundle', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const chartsDistDir = resolve(here, '../dist/charts');
    if (!existsSync(chartsDistDir)) return;

    const esFiles = readdirSync(chartsDistDir).filter((f) => f.endsWith('.es.js'));
    expect(esFiles).toContain('core.es.js');
    expect(esFiles).toContain('pie.es.js');
    expect(esFiles.length).toBe(19);

    for (const file of esFiles) {
      const code = readFileSync(resolve(chartsDistDir, file), 'utf8');
      // Must never import the root "@pallattu/charts" entry point (only "@pallattu/charts/<subpath>")
      expect(code).not.toMatch(/from\s+["']@pallattu\/charts["']/);
    }
  });

  it('renders @pallattu/react/ui components cleanly via renderToString', () => {
    const samples = [
      ['ssr-ui-tabs', createElement(PallattuTabsView, { items: [{ id: 'a', label: 'A', content: 'Alpha' }], className: 'ssr-ui-tabs' })],
      ['ssr-ui-cal', createElement(PallattuCalendarView, { events: [], className: 'ssr-ui-cal' })],
      ['ssr-ui-toast', createElement(PallattuToastView, { className: 'ssr-ui-toast' })],
      ['ssr-ui-combo', createElement(PallattuComboboxView, { options: [], className: 'ssr-ui-combo' })],
      ['ssr-ui-tree', createElement(PallattuTreeView, { nodes: [], className: 'ssr-ui-tree' })],
      ['ssr-ui-badge', createElement(PallattuBadgeView, { label: 'Live', tone: 'success', className: 'ssr-ui-badge' })],
      ['ssr-ui-callout', createElement(PallattuCalloutView, { title: 'Note', body: 'Saved', className: 'ssr-ui-callout' })],
      ['ssr-ui-stat-strip', createElement(PallattuStatStripView, { items: [{ label: 'Users', value: '42' }], className: 'ssr-ui-stat-strip' })],
      ['ssr-ui-card', createElement(PallattuCardView, { title: 'Workspace', className: 'ssr-ui-card' })],
      ['ssr-ui-card-grid', createElement(PallattuCardGridView, { cards: [{ title: 'Orders' }], className: 'ssr-ui-card-grid' })],
      ['ssr-ui-empty-state', createElement(PallattuEmptyStateView, { title: 'Empty', className: 'ssr-ui-empty-state' })],
      ['ssr-ui-skeleton', createElement(PallattuSkeletonView, { variant: 'text', className: 'ssr-ui-skeleton' })],
      ['ssr-ui-progress', createElement(PallattuProgressView, { label: 'Sync', value: 50, className: 'ssr-ui-progress' })],
      ['ssr-ui-avatar', createElement(PallattuAvatarView, { name: 'Ada Lovelace', className: 'ssr-ui-avatar' })],
      ['ssr-ui-avatar-group', createElement(PallattuAvatarGroupView, { avatars: [{ name: 'Ada Lovelace' }], className: 'ssr-ui-avatar-group' })],
      ['ssr-ui-desc-list', createElement(PallattuDescriptionListView, { items: [{ term: 'Env', description: 'prod' }], className: 'ssr-ui-desc-list' })],
      ['ssr-ui-kbd', createElement(PallattuKbdView, { keys: ['Cmd', 'K'], className: 'ssr-ui-kbd' })],
      ['ssr-ui-divider', createElement(PallattuDividerView, { label: 'OR', className: 'ssr-ui-divider' })],
    ] as const;

    for (const [cls, el] of samples) {
      expect(renderToString(el)).toContain(cls);
    }
  });

  it('exports clean unprefixed React components strictly equal to deprecated Pallattu*View aliases', () => {
    expect(Table).toBe(PallattuTableView);
    expect(Chart).toBe(PallattuChartView);
    expect(ChartCore).toBe(PallattuChartCoreView);
    expect(Deck).toBe(PallattuDeckView);
    expect(Flow).toBe(PallattuFlowView);
    expect(Ingest).toBe(PallattuIngestView);
    expect(Schedule).toBe(PallattuScheduleView);
    expect(Query).toBe(PallattuQueryView);
    expect(Diff).toBe(PallattuDiffView);
    expect(Form).toBe(PallattuFormView);
    expect(Badge).toBe(PallattuBadgeView);
    expect(Switch).toBe(PallattuSwitchView);
    expect(Tabs).toBe(PallattuTabsView);
    expect(Toast).toBe(PallattuToastView);
  });
});
