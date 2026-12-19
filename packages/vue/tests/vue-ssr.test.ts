import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';
import {
  Chart,
  Deck,
  Diff,
  Flow,
  Form,
  Ingest,
  Query,
  Schedule,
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
  PallattuDescriptionListView,
  PallattuDividerView,
  PallattuEmptyStateView,
  PallattuKanbanView,
  PallattuKbdView,
  PallattuProgressView,
  PallattuSkeletonView,
  PallattuStatStripView,
  PallattuSwitchView,
  PallattuTabsView,
  PallattuToastView,
  PallattuTreeView,
} from '../src/ui.js';

describe('@pallattu/vue SSR rendering', () => {
  it('renders PallattuTableView, PallattuChartView, PallattuIngestView, and PallattuDeckView cleanly via vue/server-renderer', async () => {
    const tableHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuTableView, {
            options: { rows: [{ id: '1', name: 'Alpha', amount: 100 }] },
            className: 'ssr-vue-table',
          }),
      })
    );
    expect(tableHtml).toContain('ssr-vue-table');

    const chartHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuChartView, {
            options: {
              type: 'bar',
              xField: 'q',
              yField: 'v',
              data: [{ q: 'Q1', v: 10 }],
            },
            className: 'ssr-vue-chart',
          }),
      })
    );
    expect(chartHtml).toContain('ssr-vue-chart');

    const deckHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuDeckView, {
            mode: 'view',
            theme: 'light',
            className: 'ssr-vue-deck',
          }),
      })
    );
    expect(deckHtml).toContain('ssr-vue-deck');

    const ingestHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuIngestView, {
            options: { schema: { fields: [{ key: 'orderId', type: 'string', required: true }] } },
            className: 'ssr-vue-ingest',
          }),
      })
    );
    expect(ingestHtml).toContain('ssr-vue-ingest');

    const scheduleHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuScheduleView, {
            options: { resources: [{ id: 'r1', label: 'Team' }], tasks: [] },
            className: 'ssr-vue-schedule',
          }),
      })
    );
    expect(scheduleHtml).toContain('ssr-vue-schedule');
  });

  it('renders @pallattu/vue/ui components cleanly via vue/server-renderer', async () => {
    const tabsHtml = await renderToString(
      createSSRApp({
        render: () =>
          h(PallattuTabsView, {
            options: { items: [{ id: 't1', label: 'One', content: 'Body' }] },
            className: 'ssr-vue-tabs',
          }),
      }),
    );
    expect(tabsHtml).toContain('ssr-vue-tabs');

    const calHtml = await renderToString(
      createSSRApp({
        render: () => h(PallattuCalendarView, { options: { events: [] }, className: 'ssr-vue-cal' }),
      }),
    );
    expect(calHtml).toContain('ssr-vue-cal');

    const kbHtml = await renderToString(
      createSSRApp({
        render: () => h(PallattuKanbanView, { options: { columns: [], cards: [] }, className: 'ssr-vue-kb' }),
      }),
    );
    expect(kbHtml).toContain('ssr-vue-kb');

    const treeHtml = await renderToString(
      createSSRApp({
        render: () => h(PallattuTreeView, { options: { nodes: [] }, className: 'ssr-vue-tree' }),
      }),
    );
    expect(treeHtml).toContain('ssr-vue-tree');

    const primitiveSamples = [
      ['ssr-vue-badge', h(PallattuBadgeView, { options: { label: 'Live', tone: 'success' }, className: 'ssr-vue-badge' })],
      ['ssr-vue-callout', h(PallattuCalloutView, { options: { title: 'Note', body: 'Saved' }, className: 'ssr-vue-callout' })],
      ['ssr-vue-stat-strip', h(PallattuStatStripView, { options: { items: [{ label: 'Users', value: '42' }] }, className: 'ssr-vue-stat-strip' })],
      ['ssr-vue-card', h(PallattuCardView, { options: { title: 'Card' }, className: 'ssr-vue-card' })],
      ['ssr-vue-card-grid', h(PallattuCardGridView, { options: { cards: [{ title: 'Orders' }] }, className: 'ssr-vue-card-grid' })],
      ['ssr-vue-empty-state', h(PallattuEmptyStateView, { options: { title: 'Empty' }, className: 'ssr-vue-empty-state' })],
      ['ssr-vue-skeleton', h(PallattuSkeletonView, { options: { variant: 'text' }, className: 'ssr-vue-skeleton' })],
      ['ssr-vue-progress', h(PallattuProgressView, { options: { label: 'Sync', value: 50 }, className: 'ssr-vue-progress' })],
      ['ssr-vue-avatar', h(PallattuAvatarView, { options: { name: 'Ada' }, className: 'ssr-vue-avatar' })],
      ['ssr-vue-avatar-group', h(PallattuAvatarGroupView, { options: { avatars: [{ name: 'Ada' }] }, className: 'ssr-vue-avatar-group' })],
      ['ssr-vue-dl', h(PallattuDescriptionListView, { options: { items: [{ term: 'Env', description: 'prod' }] }, className: 'ssr-vue-dl' })],
      ['ssr-vue-kbd', h(PallattuKbdView, { options: { keys: ['Cmd', 'K'] }, className: 'ssr-vue-kbd' })],
      ['ssr-vue-divider', h(PallattuDividerView, { options: { label: 'OR' }, className: 'ssr-vue-divider' })],
    ] as const;

    for (const [cls, vnode] of primitiveSamples) {
      const html = await renderToString(createSSRApp({ render: () => vnode }));
      expect(html).toContain(cls);
    }
  });

  it('exports clean unprefixed Vue components strictly equal to deprecated Pallattu*View aliases', () => {
    expect(Table).toBe(PallattuTableView);
    expect(Chart).toBe(PallattuChartView);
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
