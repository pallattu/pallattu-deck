import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(__dirname, '../../..');

describe('Chart @layer pallattu scaffold styles (UX1.2)', () => {
  it('wraps base chrome styles in @layer pallattu and wires ensureChartBaseStyles', () => {
    const scaffoldSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    const coreSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-core.ts'), 'utf8');

    expect(scaffoldSrc).toContain('@layer pallattu {');
    expect(scaffoldSrc).toContain('export function ensureChartBaseStyles(');
    expect(scaffoldSrc).toContain('data-pc-base-styles="true"');
    expect(scaffoldSrc).toContain('rootNode instanceof ShadowRoot ? rootNode : document.head');
    expect(scaffoldSrc).toContain('.pc-chart-overlay-actions');
    expect(coreSrc).toContain('ensureChartBaseStyles(this.rootEl);');
    expect(coreSrc).not.toContain("style.right = isZoomed ? '96px'");

    const createFn = scaffoldSrc.slice(scaffoldSrc.indexOf('export function createChartDomScaffold('));
    expect(createFn).not.toContain('rootEl.style.fontFamily');
    expect(createFn).not.toContain('tooltipEl.style.background');
    expect(createFn).not.toContain('legendEl.style.gap');
    // Dynamic visibility toggles remain intact
    expect(createFn).toContain("tooltipEl.style.display = 'none'");
    expect(createFn).toContain("navigatorEl.style.display = 'none'");
    expect(createFn).toContain("downsampleBadgeEl.style.display = 'none'");
  });

  it('defines container queries for narrow embedded charts (UX4.1)', () => {
    const scaffoldSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    expect(scaffoldSrc).toContain('container-type: inline-size;');
    expect(scaffoldSrc).toContain('container-name: pc-chart;');
    expect(scaffoldSrc).toContain('@container pc-chart (max-width: 420px)');
  });

  it('expands overlay and legend touch targets under @media (pointer: coarse) (UX4.2)', () => {
    const scaffoldSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    expect(scaffoldSrc).toContain('@media (pointer: coarse)');
    expect(scaffoldSrc).toContain('.pc-chart-overlay-btn');
    expect(scaffoldSrc).toContain('min-height: 40px;');
  });

  it('includes @media (forced-colors: active) rules (UX1.4)', () => {
    const scaffoldSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    expect(scaffoldSrc).toContain('@media (forced-colors: active)');
    expect(scaffoldSrc).toContain('CanvasText');
    expect(scaffoldSrc).toContain('Highlight');
  });

  it('uses shared motion tokens with unified reduced-motion rules (UX3.5)', () => {
    const scaffoldSrc = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/chart-dom-scaffold.ts'), 'utf8');
    expect(scaffoldSrc).toContain('--pd-duration-fast, 120ms');
    expect(scaffoldSrc).toContain('--pd-ease-standard, cubic-bezier(0.2, 0, 0, 1)');
    expect(scaffoldSrc).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
