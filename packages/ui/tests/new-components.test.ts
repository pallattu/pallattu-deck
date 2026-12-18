import { describe, expect, it } from 'vitest';
import { renderAppShellHtml, validateAppShellSpec } from '../src/app-shell.js';
import {
  formatBytes,
  matchesAcceptPattern,
  renderFileUploadHtml,
  validateFileUploadSpec,
  validateUploadCandidate,
} from '../src/file-upload.js';
import {
  computePaginationRange,
  computeTotalPages,
  renderBreadcrumbsHtml,
  renderPaginationHtml,
  validateBreadcrumbsSpec,
  validatePaginationSpec,
} from '../src/navigation.js';
import {
  renderPopoverHtml,
  renderTooltipHtml,
  validatePopoverSpec,
  validateTooltipSpec,
} from '../src/popover.js';
import {
  renderChipGroupHtml,
  renderSegmentedHtml,
  validateChipGroupSpec,
  validateSegmentedSpec,
} from '../src/segmented.js';
import {
  clampSliderValue,
  normalizeSliderRange,
  renderSliderHtml,
  validateSliderSpec,
} from '../src/slider.js';

describe('@pallattu/ui 6 new subpath components', () => {
  it('validates and renders popover and tooltip/toggletip SSR HTML', () => {
    expect(validatePopoverSpec({ triggerLabel: 'Filters', body: 'Apply active segments.' }).valid).toBe(true);
    expect(validatePopoverSpec({ triggerLabel: '', body: 'x' }).valid).toBe(false);
    const popHtml = renderPopoverHtml({
      id: 'pop-1',
      triggerLabel: 'Details',
      title: 'Metric Rule',
      body: 'Sum of closed revenue.',
      placement: 'bottom',
    });
    expect(popHtml).toContain('popover="auto"');
    expect(popHtml).toContain('popovertarget="pop-1-panel"');
    expect(popHtml).toContain('aria-expanded="false"');

    expect(validateTooltipSpec({ triggerLabel: '?', content: 'Net revenue after refunds.' }).valid).toBe(true);
    expect(validateTooltipSpec({ triggerLabel: 'Info', content: '' }).valid).toBe(false);

    const tipHtml = renderTooltipHtml({
      id: 'tip-1',
      triggerLabel: 'Help',
      content: 'Hover or focus tip.',
    });
    expect(tipHtml).toContain('popover="hint"');
    expect(tipHtml).toContain('role="tooltip"');
    expect(tipHtml).toContain('interestfor="tip-1-tip"');
    expect(tipHtml).toContain('aria-describedby="tip-1-tip"');
    expect(tipHtml).not.toContain('aria-expanded');

    const toggletipHtml = renderTooltipHtml({
      id: 'tt-1',
      triggerLabel: '?',
      triggerAriaLabel: 'Revenue formula',
      content: 'Gross minus returns.',
      toggletip: true,
    });
    expect(toggletipHtml).toContain('popovertarget="tt-1-tip"');
    expect(toggletipHtml).toContain('popovertargetaction="show"');
    expect(toggletipHtml).toContain('aria-expanded="false"');
  });

  it('validates and renders segmented controls and filter chips', () => {
    expect(
      validateSegmentedSpec({
        options: [
          { id: '7d', label: '7D' },
          { id: '30d', label: '30D' },
        ],
        value: '30d',
      }).valid
    ).toBe(true);
    expect(
      validateSegmentedSpec({
        options: [
          { id: 'dup', label: 'A' },
          { id: 'dup', label: 'B' },
        ],
      }).valid
    ).toBe(false);

    const segHtml = renderSegmentedHtml({
      ariaLabel: 'Timeframe',
      value: '30d',
      options: [
        { id: '7d', label: '7D' },
        { id: '30d', label: '30D', badge: 'New' },
      ],
    });
    expect(segHtml).toContain('role="radiogroup"');
    expect(segHtml).toContain('data-pui-seg-id="30d"');
    expect(segHtml).toContain('aria-checked="true"');

    expect(
      validateChipGroupSpec({
        items: [{ id: 'emea', label: 'EMEA', selected: true }],
      }).valid
    ).toBe(true);
    const chipsHtml = renderChipGroupHtml({
      showClearAll: true,
      items: [
        { id: 'emea', label: 'Region: EMEA', selected: true },
        { id: 'q1', label: 'Q1', removable: true },
      ],
    });
    expect(chipsHtml).toContain('data-pui-chip-toggle="emea"');
    expect(chipsHtml).toContain('data-pui-chip-remove="q1"');
    expect(chipsHtml).toContain('data-pui-chips-clear="true"');
  });

  it('validates breadcrumbs, collapses middle items, and computes pagination ranges cleanly', () => {
    expect(
      validateBreadcrumbsSpec({
        items: [{ label: 'Home', href: '/' }, { label: 'Reports', href: 'javascript:evil()' }],
      }).valid
    ).toBe(false);

    const crumbHtml = renderBreadcrumbsHtml({
      maxItems: 3,
      items: [
        { label: 'Home', href: '/' },
        { label: 'Analytics', href: '/analytics' },
        { label: 'Sales', href: '/analytics/sales' },
        { label: 'Q4 Summary' },
      ],
    });
    expect(crumbHtml).toContain('data-pui-crumb-expand="true"');
    expect(crumbHtml).toContain('aria-current="page"');
    expect(crumbHtml).not.toContain('/analytics"');

    expect(validatePaginationSpec({ page: 2, totalPages: 10 }).valid).toBe(true);
    expect(validatePaginationSpec({ page: 0 }).valid).toBe(false);
    expect(computeTotalPages({ page: 1, totalItems: 95, pageSize: 10 })).toBe(10);
    expect(computePaginationRange(6, 20, 1)).toEqual([
      { type: 'page', page: 1 },
      { type: 'ellipsis', key: 'left' },
      { type: 'page', page: 5 },
      { type: 'page', page: 6 },
      { type: 'page', page: 7 },
      { type: 'ellipsis', key: 'right' },
      { type: 'page', page: 20 },
    ]);

    const pageHtml = renderPaginationHtml({
      page: 6,
      totalPages: 20,
      showFirstLast: true,
      pageSize: 25,
      pageSizeOptions: [25, 50, 100],
    });
    expect(pageHtml).toContain('aria-current="page"');
    expect(pageHtml).toContain('data-pui-page-size="true"');
  });

  it('clamps slider values, normalizes dual ranges, and renders native range inputs', () => {
    expect(validateSliderSpec({ label: 'Deal Size', min: 0, max: 500, step: 25 }).valid).toBe(true);
    expect(validateSliderSpec({ label: 'Invalid', min: 100, max: 50 }).valid).toBe(false);
    expect(clampSliderValue(37, 0, 100, 10)).toBe(40);
    expect(normalizeSliderRange([80, 20], 0, 100, 5)).toEqual([20, 80]);

    const rangeHtml = renderSliderHtml({
      label: 'ARR Band',
      mode: 'range',
      min: 0,
      max: 100,
      step: 5,
      range: [20, 75],
      unit: 'k',
    });
    expect(rangeHtml).toContain('data-mode="range"');
    expect(rangeHtml).toContain('data-pui-slider-thumb="start"');
    expect(rangeHtml).toContain('data-pui-slider-thumb="end"');
    expect(rangeHtml).toContain('20k - 75k');
  });

  it('validates file upload candidates against MIME/extension, size, and maxFiles constraints', () => {
    expect(
      validateFileUploadSpec({
        accept: ['.csv', 'application/json'],
        maxFileSize: 1024 * 1024,
        maxFiles: 3,
      }).valid
    ).toBe(true);
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(matchesAcceptPattern({ name: 'sales.csv', size: 100, type: 'text/csv' }, ['.csv'])).toBe(true);
    expect(matchesAcceptPattern({ name: 'chart.png', size: 100, type: 'image/png' }, ['image/*'])).toBe(true);
    expect(
      validateUploadCandidate(
        { name: 'huge.csv', size: 5000, type: 'text/csv' },
        { accept: ['.csv'], maxFileSize: 2048 }
      )
    ).toContain('exceeds maximum size');

    const uploadHtml = renderFileUploadHtml({
      label: 'Import dataset',
      accept: ['.csv'],
      files: [{ id: 'f1', name: 'orders.csv', size: 4096, status: 'uploading', progress: 55 }],
    });
    expect(uploadHtml).toContain('data-pui-dropzone="true"');
    expect(uploadHtml).toContain('orders.csv');
    expect(uploadHtml).toContain('width:55%;');
  });

  it('validates and renders app shell navigation, skip link, and safe URLs', () => {
    expect(
      validateAppShellSpec({
        brandTitle: 'Pallattu Ops',
        brandHref: 'javascript:bad()',
        navGroups: [{ id: 'g1', label: 'Core', items: [{ id: 'home', label: 'Overview' }] }],
      }).valid
    ).toBe(false);

    const shellHtml = renderAppShellHtml({
      id: 'app-1',
      brandTitle: 'Pallattu Analytics',
      headerSubtitle: 'v1.6',
      activeNavId: 'overview',
      collapsed: true,
      navGroups: [
        {
          id: 'core',
          label: 'Workspace',
          items: [
            { id: 'overview', label: 'Overview', icon: 'board', badge: 'Live' },
            { id: 'reports', label: 'Reports', href: '/reports', icon: 'folder' },
          ],
        },
      ],
      mainText: 'Ready',
    });
    expect(shellHtml).toContain('pui-shell--collapsed');
    expect(shellHtml).toContain('href="#app-1-main"');
    expect(shellHtml).toContain('aria-current="page"');
    expect(shellHtml).toContain('data-pui-collapse-toggle="true"');
  });
});
