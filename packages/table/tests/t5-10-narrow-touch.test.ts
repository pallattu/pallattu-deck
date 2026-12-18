import { describe, expect, it } from 'vitest';
import { clampViewportPopupPosition } from '../src/popup-position.js';

describe('T5.10 narrow viewport popup positioning', () => {
  it('clamps horizontal overflow and oversized width at 320px and 390px viewports', () => {
    const narrow = clampViewportPopupPosition({
      anchorRect: { left: 260, right: 312, top: 44, bottom: 72 },
      preferredWidth: 340,
      preferredHeight: 200,
      viewportWidth: 320,
      viewportHeight: 640,
    });
    expect(narrow.maxWidth).toBe(304);
    expect(narrow.left).toBe(8);
    expect(narrow.left + narrow.maxWidth).toBeLessThanOrEqual(312);
    expect(narrow.top).toBe(76);

    const medium = clampViewportPopupPosition({
      anchorRect: { left: 300, right: 382, top: 44, bottom: 72 },
      preferredWidth: 260,
      preferredHeight: 220,
      viewportWidth: 390,
      viewportHeight: 844,
    });
    expect(medium.maxWidth).toBe(374);
    expect(medium.left).toBe(122);
    expect(medium.left + 260).toBeLessThanOrEqual(382);
  });

  it('aligns to anchor right edge in RTL and clamps to left viewport edge', () => {
    const rtlRightAnchor = clampViewportPopupPosition({
      anchorRect: { left: 250, right: 300, top: 50, bottom: 78 },
      preferredWidth: 200,
      preferredHeight: 160,
      viewportWidth: 320,
      viewportHeight: 640,
      dir: 'rtl',
    });
    expect(rtlRightAnchor.left).toBe(100);

    const rtlNearLeftEdge = clampViewportPopupPosition({
      anchorRect: { left: 10, right: 50, top: 50, bottom: 78 },
      preferredWidth: 220,
      preferredHeight: 160,
      viewportWidth: 320,
      viewportHeight: 640,
      dir: 'rtl',
    });
    expect(rtlNearLeftEdge.left).toBe(8);
  });

  it('flips above the anchor near the bottom edge and supports point coordinates', () => {
    const flipped = clampViewportPopupPosition({
      anchorRect: { left: 20, right: 140, top: 560, bottom: 590 },
      preferredWidth: 220,
      preferredHeight: 180,
      viewportWidth: 320,
      viewportHeight: 640,
    });
    expect(flipped.top).toBe(376);

    const fromCoords = clampViewportPopupPosition({
      anchorRect: { left: 0, right: 0, top: 0, bottom: 0 },
      coords: { x: 310, y: 630 },
      preferredWidth: 190,
      preferredHeight: 140,
      viewportWidth: 320,
      viewportHeight: 640,
    });
    expect(fromCoords.left).toBe(122);
    expect(fromCoords.top).toBe(492);
  });
});
