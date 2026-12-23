import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeSeriesEmphasisState } from '../src/series-emphasis.js';

const REPO_ROOT = resolve(__dirname, '../../..');

describe('@pallattu/charts hover/focus series de-emphasis (UX3.3)', () => {
  it('emphasizes the active series and dims siblings on multi-series charts', () => {
    const state = computeSeriesEmphasisState(['rev', 'cost', 'margin'], 'cost');
    expect(state.get('rev')).toBe('dimmed');
    expect(state.get('cost')).toBe('emphasized');
    expect(state.get('margin')).toBe('dimmed');
  });

  it('leaves single-series and cleared states normal', () => {
    expect(computeSeriesEmphasisState(['rev'], 'rev').get('rev')).toBe('normal');
    const cleared = computeSeriesEmphasisState(['rev', 'cost'], null);
    expect(cleared.get('rev')).toBe('normal');
    expect(cleared.get('cost')).toBe('normal');
    const unknown = computeSeriesEmphasisState(['rev', 'cost'], 'other');
    expect(unknown.get('rev')).toBe('normal');
    expect(unknown.get('cost')).toBe('normal');
  });

  it('respects prefers-reduced-motion in chart scaffold styles', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('.pc-series-dimmed');
    expect(src).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
