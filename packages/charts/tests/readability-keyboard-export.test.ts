import { describe, expect, it } from 'vitest';
import {
  buildPieExportLegendItems,
  resolveExportLegendItems,
} from '../src/chart-export-actions.js';
import { sampleDenseSeriesPoints, type DenseKeyboardPoint } from '../src/dense-keyboard.js';
import { computeColorContrast, resolveExportThemeColors } from '../src/export-svg.js';
import { computeXAxisLabelLayout } from '../src/svg-helpers.js';

describe('@pallattu/charts readability, keyboard exploration, and export helpers', () => {
  it('samples dense series points while preserving endpoints, min, max, and order', () => {
    const pts: DenseKeyboardPoint[] = Array.from({ length: 500 }, (_, i) => ({
      x: i,
      y: 100 - (i % 50),
      index: i,
      category: `P${i}`,
      value: i === 123 ? -5000 : i === 387 ? 99999 : Math.sin(i / 10) * 100,
      formattedValue: String(i),
      row: { x: i },
      seriesKey: 'rev',
      seriesLabel: 'Revenue',
      color: '#2563eb',
    }));

    const sampled = sampleDenseSeriesPoints(pts, 28);
    expect(sampled.length).toBeLessThanOrEqual(28);
    expect(sampled[0]!.index).toBe(0);
    expect(sampled[sampled.length - 1]!.index).toBe(499);
    expect(sampled.some((p) => p.index === 123 && p.value === -5000)).toBe(true);
    expect(sampled.some((p) => p.index === 387 && p.value === 99999)).toBe(true);
    for (let i = 1; i < sampled.length; i++) {
      expect(sampled[i]!.index).toBeGreaterThan(sampled[i - 1]!.index);
    }
  });

  it('enforces accessible >=4.5:1 export contrast when overriding background across themes', () => {
    const mockComputed = (vars: Record<string, string>) => ({
      getPropertyValue: (prop: string) => vars[prop] ?? '',
    });

    // Light page exported with dark background override
    const darkExport = resolveExportThemeColors(
      mockComputed({ '--pd-surface': '#ffffff', '--pd-text': '#0f172a', '--pd-text-muted': '#64748b' }),
      '#0f172a'
    );
    expect(darkExport.background).toBe('#0f172a');
    expect(computeColorContrast(darkExport.textMuted, darkExport.background)!).toBeGreaterThanOrEqual(4.5);
    expect(computeColorContrast(darkExport.text, darkExport.background)!).toBeGreaterThanOrEqual(4.5);

    // Unset CSS vars exported with dark background override
    const unsetDarkExport = resolveExportThemeColors(mockComputed({}), '#0f172a');
    expect(unsetDarkExport.overrides['--pd-text-muted']).toBe('#cbd5e1');
    expect(computeColorContrast(unsetDarkExport.textMuted, unsetDarkExport.background)!).toBeGreaterThanOrEqual(4.5);

    // Dark page exported with light background override
    const lightExport = resolveExportThemeColors(
      mockComputed({ '--pd-surface': '#0f172a', '--pd-text': '#f8fafc', '--pd-text-muted': '#94a3b8' }),
      '#ffffff'
    );
    expect(lightExport.background).toBe('#ffffff');
    expect(computeColorContrast(lightExport.textMuted, lightExport.background)!).toBeGreaterThanOrEqual(4.5);
    expect(computeColorContrast(lightExport.text, lightExport.background)!).toBeGreaterThanOrEqual(4.5);

    // Dark theme already >=4.5:1 preserves host muted token
    const preservedDark = resolveExportThemeColors(
      mockComputed({ '--pd-surface': '#0f172a', '--pd-text': '#f8fafc', '--pd-text-muted': '#94a3b8' }),
      '#0f172a'
    );
    expect(preservedDark.textMuted).toBe('#94a3b8');
  });

  it('clamps edge X-axis labels cleanly inside SVG bounds', () => {
    const leftEdge = computeXAxisLabelLayout('North America Enterprise', 0, 120, {
      minX: -20,
      maxX: 280,
    });
    expect(leftEdge.anchor).toBe('start');
    expect(leftEdge.left).toBeGreaterThanOrEqual(-20);

    const rightEdge = computeXAxisLabelLayout('$12,450,000,000', 268, 130, {
      minX: -40,
      maxX: 280,
    });
    expect(rightEdge.anchor).toBe('end');
    expect(rightEdge.right).toBeLessThanOrEqual(280);
  });

  it('builds slice legend items matching pie/donut chart formatting', () => {
    const items = buildPieExportLegendItems(
      {
        type: 'donut',
        xField: 'region',
        yField: 'revenue',
        data: [
          { region: 'North America', revenue: 75 },
          { region: 'EMEA', revenue: 25 },
        ],
      },
      ['#2563eb', '#0d9488']
    );
    expect(items).toEqual([
      { label: 'North America (75%)', color: '#2563eb' },
      { label: 'EMEA (25%)', color: '#0d9488' },
    ]);
  });

  it('resolves export legend independently of showLegend when includeLegend is set', () => {
    const series = [
      { key: 'actual', label: 'Actual Revenue' },
      { key: 'target', label: 'Target Revenue' },
    ];
    const palette = ['#2563eb', '#0d9488'];
    const base = {
      allSeries: series,
      hiddenSeries: new Set<string>(),
      getSeriesColor: (_s: (typeof series)[number], idx: number) => palette[idx]!,
    };

    const hiddenDefault = resolveExportLegendItems({ ...base, showLegend: false });
    expect(hiddenDefault).toEqual({ includeLegend: false, legendItems: [] });

    const forcedInclude = resolveExportLegendItems({
      ...base,
      showLegend: false,
      includeLegend: true,
    });
    expect(forcedInclude.includeLegend).toBe(true);
    expect(forcedInclude.legendItems.map((i) => i.label)).toEqual([
      'Actual Revenue',
      'Target Revenue',
    ]);

    const pieOverride = [{ label: 'North America (75%)', color: '#2563eb' }];
    const forcedPieInclude = resolveExportLegendItems({
      ...base,
      showLegend: false,
      includeLegend: true,
      legendItemsOverride: pieOverride,
    });
    expect(forcedPieInclude).toEqual({ includeLegend: true, legendItems: pieOverride });

    const forcedExclude = resolveExportLegendItems({
      ...base,
      showLegend: true,
      includeLegend: false,
    });
    expect(forcedExclude).toEqual({ includeLegend: false, legendItems: [] });

    const shownDefault = resolveExportLegendItems({ ...base, showLegend: true });
    expect(shownDefault.includeLegend).toBe(true);
    expect(shownDefault.legendItems.map((i) => i.label)).toEqual([
      'Actual Revenue',
      'Target Revenue',
    ]);
  });
});
