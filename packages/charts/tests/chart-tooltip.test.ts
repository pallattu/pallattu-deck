import { describe, expect, it } from 'vitest';
import { computeChartTooltipPosition } from '../src/chart-export-actions.js';

describe('computeChartTooltipPosition (UX3.2)', () => {
  it('places tooltip top-right by default when room is available', () => {
    const pos = computeChartTooltipPosition({
      pointerX: 100,
      pointerY: 160,
      containerWidth: 400,
      containerHeight: 260,
      tooltipWidth: 120,
      tooltipHeight: 60,
      offset: 10,
      padding: 8,
    });
    expect(pos.placementX).toBe('right');
    expect(pos.placementY).toBe('top');
    expect(pos.x).toBe(110);
    expect(pos.y).toBe(90);
  });

  it('flips horizontally to the left near the right edge', () => {
    const pos = computeChartTooltipPosition({
      pointerX: 350,
      pointerY: 160,
      containerWidth: 400,
      containerHeight: 260,
      tooltipWidth: 120,
      tooltipHeight: 60,
    });
    expect(pos.placementX).toBe('left');
    expect(pos.placementY).toBe('top');
    expect(pos.x).toBe(220);
  });

  it('flips vertically below the pointer near the top edge', () => {
    const pos = computeChartTooltipPosition({
      pointerX: 100,
      pointerY: 20,
      containerWidth: 400,
      containerHeight: 260,
      tooltipWidth: 120,
      tooltipHeight: 60,
    });
    expect(pos.placementX).toBe('right');
    expect(pos.placementY).toBe('bottom');
    expect(pos.y).toBe(30);
  });

  it('clamps cleanly within small containers on both axes', () => {
    const pos = computeChartTooltipPosition({
      pointerX: 90,
      pointerY: 40,
      containerWidth: 100,
      containerHeight: 60,
      tooltipWidth: 140,
      tooltipHeight: 80,
      padding: 8,
    });
    expect(pos.x).toBe(8);
    expect(pos.y).toBe(8);
  });
});
