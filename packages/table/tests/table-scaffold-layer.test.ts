import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(__dirname, '../../..');

describe('Table @layer pallattu scaffold styles (UX1.2)', () => {
  it('wraps base chrome styles in @layer pallattu and injects once per root', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('@layer pallattu {');
    expect(src).toContain('data-pt-base-styles="true"');
    expect(src).toContain('rootNode instanceof ShadowRoot ? rootNode : document.head');

    // Static chrome styles moved out of inline assignments on core elements
    const createFn = src.slice(src.indexOf('export function createTableDomScaffold('));
    expect(createFn).not.toContain('rootEl.style.fontFamily');
    expect(createFn).not.toContain('scrollerEl.style.border');
    expect(createFn).not.toContain('totalsEl.style.background');
    expect(createFn).not.toContain('paginationEl.style.color');
    // Dynamic visibility inline toggles remain intact
    expect(createFn).toContain("editBannerEl.style.display = 'none'");
    expect(createFn).toContain("draftBarEl.style.display = 'none'");
    expect(createFn).toContain('pinnedRecordsEl.hidden = true');
  });

  it('defines container queries for narrow embedded tables (UX4.1)', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('container-type: inline-size;');
    expect(src).toContain('container-name: pt-table;');
    expect(src).toContain('@container pt-table (max-width: 520px)');
  });

  it('expands interactive touch targets under @media (pointer: coarse) (UX4.2)', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('@media (pointer: coarse)');
    expect(src).toContain('.pt-col-resize-handle');
    expect(src).toContain('[data-pt-row-drag-handle]');
    expect(src).toContain('min-height: 40px;');
  });

  it('includes @media (forced-colors: active) rules (UX1.4)', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('@media (forced-colors: active)');
    expect(src).toContain('CanvasText');
    expect(src).toContain('Highlight');
  });

  it('uses shared motion tokens with unified reduced-motion rules (UX3.5)', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('--pd-duration-fast, 120ms');
    expect(src).toContain('--pd-ease-standard, cubic-bezier(0.2, 0, 0, 1)');
    expect(src).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
