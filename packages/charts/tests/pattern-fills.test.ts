import { describe, expect, it } from 'vitest';
import { PATTERN_COUNT, getPatternKind } from '../src/pattern-fills.js';

describe('@pallattu/charts SVG pattern fills (UX1.4)', () => {
  it('cycles deterministically through 6 distinct non-color pattern kinds', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < PATTERN_COUNT; i++) {
      kinds.add(getPatternKind(i));
    }
    expect(kinds.size).toBe(6);
    expect(getPatternKind(PATTERN_COUNT)).toBe(getPatternKind(0));
    expect(getPatternKind(-1)).toBe(getPatternKind(PATTERN_COUNT - 1));
  });
});
