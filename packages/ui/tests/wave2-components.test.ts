import { describe, expect, it } from 'vitest';
import {
  renderCarouselHtml,
  resolveCarouselStepIndex,
  validateCarouselSpec,
} from '../src/carousel.js';
import {
  renderToolbarHtml,
  validateToolbarSpec,
} from '../src/toolbar.js';
import {
  renderContextMenuHtml,
  validateContextMenuSpec,
} from '../src/context-menu.js';
import {
  formatRatingText,
  renderRatingHtml,
  validateRatingSpec,
} from '../src/rating.js';
import {
  normalizeOtpValue,
  renderOtpInputHtml,
  validateOtpInputSpec,
} from '../src/otp.js';
import {
  computeColorContrastRatio,
  normalizeHexColor,
  renderColorPickerHtml,
  validateColorPickerSpec,
} from '../src/color-picker.js';
import {
  moveTransferItems,
  renderTransferHtml,
  validateTransferSpec,
} from '../src/transfer.js';

describe('@pallattu/ui Wave 2 subpaths and pure helpers', () => {
  it('validates and renders Carousel with ARIA slide labels and markers', () => {
    expect(
      validateCarouselSpec({
        ariaLabel: 'Featured hardware',
        slides: [
          { id: 's1', title: 'Sensor A' },
          { id: 's2', title: 'Sensor B' },
          { id: 's3', title: 'Sensor C' },
        ],
      }).valid,
    ).toBe(true);
    expect(resolveCarouselStepIndex(0, -1, 3, true)).toBe(2);
    expect(resolveCarouselStepIndex(0, -1, 3, false)).toBe(0);

    const html = renderCarouselHtml({
      ariaLabel: 'Featured hardware',
      slides: [
        { id: 's1', title: 'Camera <104>' },
        { id: 's2', title: 'Gateway 209' },
        { id: 's3', title: 'Switch 301' },
      ],
    });
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('aria-roledescription="slide"');
    expect(html).toContain('aria-label="1 of 3"');
    expect(html).toContain('Camera &lt;104&gt;');
  });

  it('validates and renders Toolbar with focusgroup and toggle vs action semantics', () => {
    expect(
      validateToolbarSpec({
        ariaLabel: 'Editor formatting',
        groups: [
          {
            id: 'fmt',
            ariaLabel: 'Style',
            items: [
              { id: 'bold', label: 'Bold', kind: 'toggle', pressed: true },
              { id: 'copy', label: 'Copy', kind: 'action' },
            ],
          },
        ],
      }).valid,
    ).toBe(true);

    const html = renderToolbarHtml({
      ariaLabel: 'Editor',
      groups: [
        {
          id: 'g1',
          ariaLabel: 'Formatting',
          items: [
            { id: 'b', label: 'Bold', kind: 'toggle', pressed: false },
            { id: 'save', label: 'Save', kind: 'action' },
          ],
        },
        {
          id: 'g2',
          ariaLabel: 'Align',
          exclusive: true,
          items: [{ id: 'left', label: 'Left', pressed: true }],
        },
      ],
    });
    expect(html).toContain('role="toolbar"');
    expect(html).toContain('focusgroup="toolbar wrap"');
    expect(html).toContain('role="separator"');
    expect(html).toContain('data-pui-tb-item="b"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('data-pui-tb-item="save" aria-pressed');
  });

  it('validates and renders ContextMenu with cursor anchor, visible trigger button, and top-layer popover', () => {
    expect(
      validateContextMenuSpec({
        targetTitle: 'Sensor #104',
        items: [{ id: 'edit', label: 'Edit' }],
      }).valid,
    ).toBe(true);
    const html = renderContextMenuHtml({
      targetTitle: 'Thermal Camera <104>',
      items: [
        { id: 'open', label: 'Open Details', kind: 'link', href: 'javascript:alert(1)' },
        { id: 'pin', label: 'Pin Item', kind: 'checkbox', checked: true },
      ],
    });
    expect(html).toContain('pui-ctx-anchor');
    expect(html).toContain('data-pui-ctx-trigger="true"');
    expect(html).toContain('popover="auto"');
    expect(html).toContain('href="#"');
  });

  it('validates and renders Star Rating as meter (readOnly) or range input', () => {
    expect(validateRatingSpec({ label: 'Score', value: 4.5, max: 5, step: 0.5 }).valid).toBe(true);
    expect(validateRatingSpec({ label: 'Score', step: 0.25 as never }).valid).toBe(false);
    expect(formatRatingText(3.5, 5)).toBe('3.5 out of 5 stars');

    const meterHtml = renderRatingHtml({ label: 'Average', value: 4, max: 5, readOnly: true });
    expect(meterHtml).toContain('<meter');
    expect(meterHtml).toContain('aria-valuetext="4 out of 5 stars"');

    const rangeHtml = renderRatingHtml({ label: 'Your Rating', value: 3.5, max: 5, step: 0.5 });
    expect(rangeHtml).toContain('type="range"');
    expect(rangeHtml).toContain('aria-valuetext="3.5 out of 5 stars"');
  });

  it('validates, normalizes, and renders single-input SMS OTP form', () => {
    expect(normalizeOtpValue('12-3a4b5678', 6, false)).toBe('123456');
    expect(normalizeOtpValue('ab-12!cd', 6, true)).toBe('AB12CD');
    expect(validateOtpInputSpec({ label: 'Code', length: 6 }).valid).toBe(true);
    expect(validateOtpInputSpec({ label: 'Code', length: 2 }).valid).toBe(false);

    const html = renderOtpInputHtml({
      label: 'SMS Verification',
      length: 6,
      submitLabel: 'Verify',
    });
    expect(html).toContain('autocomplete="one-time-code"');
    expect(html).toContain('inputmode="numeric"');
    expect(html).toContain('pui-otp-hint');
  });

  it('validates, computes WCAG contrast, and renders ColorPicker', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('xyz')).toBeNull();
    expect(computeColorContrastRatio('#0f172a', '#ffffff')).toBeGreaterThan(15);
    expect(validateColorPickerSpec({ label: 'Brand', value: '#1d4ed8' }).valid).toBe(true);
    expect(validateColorPickerSpec({ label: 'Brand', value: 'red' }).valid).toBe(false);

    const html = renderColorPickerHtml({ label: 'Accent Color', value: '#1d4ed8' });
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('data-pui-swatch="#1d4ed8"');
    expect(html).toContain('data-pui-color-contrast="true"');
  });

  it('validates, transfers items cleanly, and renders dual-list Transfer', () => {
    const items = [
      { id: 'a', label: 'Alpha' },
      { id: 'b', label: 'Beta', disabled: true },
      { id: 'c', label: 'Gamma' },
    ];
    expect(validateTransferSpec({ items, selectedIds: ['a'] }).valid).toBe(true);
    expect(moveTransferItems(items, ['a'], ['b', 'c'], 'to-selected')).toEqual(['a', 'c']);
    expect(moveTransferItems(items, ['a', 'c'], ['a'], 'to-available')).toEqual(['c']);

    const html = renderTransferHtml({ items, selectedIds: ['a'] });
    expect(html).toContain('data-pui-transfer-pane="available"');
    expect(html).toContain('data-pui-transfer-pane="selected"');
    expect(html).toContain('data-pui-transfer-move="to-selected"');
  });
});
