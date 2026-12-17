import { describe, expect, it } from 'vitest';
import {
  filterTimelineItems,
  groupTimelineByDate,
  registerPallattuTimelineElement,
  renderTimelineHtml,
  validateTimelineSpec,
} from '@pallattu/ui/timeline';
import {
  filterCommandItems,
  registerPallattuCommandElement,
  renderCommandHtml,
  scoreCommandMatch,
  validateCommandSpec,
} from '@pallattu/ui/command';
import {
  clampSplitRatio,
  registerPallattuSplitPaneElement,
  renderSplitPaneHtml,
  stepSplitRatio,
  validateSplitPaneSpec,
} from '@pallattu/ui/split-pane';

describe('@pallattu/ui/timeline', () => {
  it('validates, filters by category, groups by date, escapes XSS, and keeps registration SSR-safe', () => {
    const invalid = validateTimelineSpec({
      items: [{ id: '', title: '', timestamp: '', href: 'javascript:alert(1)' }],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.length).toBeGreaterThanOrEqual(4);

    const spec = {
      id: 'audit-feed',
      groupByDate: true,
      items: [
        {
          id: 't1',
          title: '<script>alert(1)</script>Deploy v1.6',
          timestamp: '2026-05-06 09:15',
          category: 'Deploy',
          actor: 'CI Bot',
          href: 'javascript:alert(1)',
        },
        {
          id: 't2',
          title: 'Key Rotation Audit',
          timestamp: '2026-05-06 11:00',
          category: 'Security',
          tone: 'success' as const,
        },
        {
          id: 't3',
          title: 'Rollback Snapshot',
          timestamp: '2026-05-05 18:40',
          category: 'Deploy',
        },
      ],
    };

    expect(filterTimelineItems(spec.items, 'Security').map((i) => i.id)).toEqual(['t2']);
    expect(groupTimelineByDate(spec.items).map((g) => g.label)).toEqual(['2026-05-06', '2026-05-05']);

    const html = renderTimelineHtml(spec);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('data-pui-timeline-filter="Deploy"');
    expect(html).toContain('pui-timeline-group-heading');
    expect(registerPallattuTimelineElement()).toBe(false);
  });
});

describe('@pallattu/ui/command', () => {
  it('scores fuzzy subsequence & prefix queries cleanly and renders combobox/dialog SSR markup', () => {
    const items = [
      { id: 'c1', label: 'Calibrate Gateway Sensors', group: 'Operations', shortcut: 'G C' },
      { id: 'c2', label: 'Open Calendar View', group: 'Navigation', keywords: ['schedule', 'agenda'] },
      { id: 'c3', label: 'Export Compliance PDF', group: 'Reports', href: 'javascript:alert(1)' },
    ];

    expect(validateCommandSpec({ items }).valid).toBe(false);
    expect(scoreCommandMatch(items[0]!, 'cal')).toBeGreaterThan(scoreCommandMatch(items[1]!, 'cal'));
    expect(filterCommandItems(items, 'cgs').map((i) => i.id)).toEqual(['c1']);
    expect(filterCommandItems(items, 'agenda').map((i) => i.id)).toEqual(['c2']);

    const html = renderCommandHtml({
      id: 'cmd-demo',
      triggerLabel: 'Run Command',
      items: items.slice(0, 2),
    });
    expect(html).toContain('<dialog');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('role="listbox"');
    expect(html).toContain('role="option"');
    expect(html).toContain('<kbd class="pui-command-kbd">G C</kbd>');
    expect(registerPallattuCommandElement()).toBe(false);
  });
});

describe('@pallattu/ui/split-pane', () => {
  it('clamps/steps split ratios, maps ARIA separator orientation, and escapes plain text', () => {
    expect(clampSplitRatio(0.02, 0.2, 0.8)).toBe(0.2);
    expect(clampSplitRatio(0.95, 0.2, 0.8)).toBe(0.8);
    expect(stepSplitRatio(0.5, 0.04, 0.2, 0.8)).toBe(0.54);
    expect(validateSplitPaneSpec({ minRatio: 0.7, maxRatio: 0.3 }).valid).toBe(false);

    const html = renderSplitPaneHtml({
      orientation: 'horizontal',
      initialRatio: 0.35,
      primaryTitle: 'Explorer',
      secondaryTitle: 'Inspector',
      primaryText: '<img src=x onerror=alert(1)>Safe text',
      secondaryText: 'Details pane',
    });
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain('aria-valuenow="35"');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x');

    const vertHtml = renderSplitPaneHtml({ orientation: 'vertical', initialRatio: 0.6 });
    expect(vertHtml).toContain('aria-orientation="horizontal"');
    expect(vertHtml).toContain('aria-valuenow="60"');
    expect(registerPallattuSplitPaneElement()).toBe(false);
  });
});
