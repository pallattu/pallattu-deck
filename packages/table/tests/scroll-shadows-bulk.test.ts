import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeTableScrollShadowState, resolvePinEdge } from '../src/table-scroll-shadows.js';

const REPO_ROOT = resolve(__dirname, '../../..');

describe('@pallattu/table scroll shadows and bulk-action bar (UX3.4)', () => {
  it('computes scroll-activated shadow flags across overflow and scroll positions', () => {
    expect(
      computeTableScrollShadowState({ scrollLeft: 0, scrollTop: 0, scrollWidth: 400, clientWidth: 400 })
    ).toEqual({ top: false, inlineStart: false, inlineEnd: false });

    expect(
      computeTableScrollShadowState({ scrollLeft: 0, scrollTop: 0, scrollWidth: 800, clientWidth: 400 })
    ).toEqual({ top: false, inlineStart: false, inlineEnd: true });

    expect(
      computeTableScrollShadowState({ scrollLeft: 120, scrollTop: 40, scrollWidth: 800, clientWidth: 400 })
    ).toEqual({ top: true, inlineStart: true, inlineEnd: true });

    expect(
      computeTableScrollShadowState({ scrollLeft: 400, scrollTop: 0, scrollWidth: 800, clientWidth: 400 })
    ).toEqual({ top: false, inlineStart: true, inlineEnd: false });
  });

  it('handles RTL negative scrollLeft values cleanly', () => {
    expect(
      computeTableScrollShadowState({ scrollLeft: -120, scrollTop: 10, scrollWidth: 800, clientWidth: 400 })
    ).toEqual({ top: true, inlineStart: true, inlineEnd: true });
  });

  it('identifies only the innermost pinned column edges', () => {
    const left = new Map([
      ['a', 0],
      ['b', 120],
    ]);
    const right = new Map([
      ['y', 100],
      ['z', 0],
    ]);
    expect(resolvePinEdge('a', left, right)).toBeNull();
    expect(resolvePinEdge('b', left, right)).toBe('start');
    expect(resolvePinEdge('y', left, right)).toBe('end');
    expect(resolvePinEdge('z', left, right)).toBeNull();
    expect(resolvePinEdge('mid', left, right)).toBeNull();
  });

  it('includes bulk-action bar and scroll-shadow CSS in table-dom-scaffold.ts', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'packages/table/src/table-dom-scaffold.ts'), 'utf8');
    expect(src).toContain('.pt-table-bulk-bar');
    expect(src).toContain('data-pt-scroll-top="true"');
    expect(src).toContain('data-pt-scroll-start="true"');
    expect(src).toContain('data-pt-scroll-end="true"');
    expect(src).toContain('data-pt-pin-edge="start"');
    expect(src).toContain('data-pt-pin-edge="end"');
  });
});
