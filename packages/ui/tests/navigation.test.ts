import { describe, expect, it } from 'vitest';
import {
  registerPallattuAccordionElement,
  renderAccordionHtml,
  validateAccordionSpec,
} from '../src/accordion.js';
import {
  registerPallattuStepperElement,
  renderStepperHtml,
  validateStepperSpec,
} from '../src/stepper.js';
import {
  registerPallattuTabsElement,
  renderTabsHtml,
  validateTabsSpec,
} from '../src/tabs.js';

describe('@pallattu/ui tabs, accordion, and stepper (SSR + validation)', () => {
  it('validates and renders accessible SSR tabs with hidden="until-found" and no aria-controls', () => {
    const valid = validateTabsSpec({
      items: [
        { id: 'overview', label: 'Overview', content: 'Summary text' },
        { id: 'history', label: 'History', content: 'Audit entries', badge: '4' },
      ],
    });
    expect(valid.valid).toBe(true);

    const invalid = validateTabsSpec({
      activation: 'invalid' as never,
      items: [
        { id: 'dup', label: 'One', content: 'A' },
        { id: 'dup', label: '', content: 'B' },
      ],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.map((i) => i.code)).toContain('DUPLICATE_ID');

    const html = renderTabsHtml({
      id: 'ops-tabs',
      ariaLabel: 'Record sections',
      activeId: 'history',
      items: [
        { id: 'overview', label: 'Overview', content: 'Safe <overview>' },
        { id: 'history', label: 'History', content: 'Audit log', badge: '3' },
      ],
    });
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Record sections"');
    expect(html).toContain('data-pui-tab-id="history" aria-selected="true" tabindex="0"');
    expect(html).toContain('data-pui-tab-id="overview" aria-selected="false" tabindex="-1"');
    expect(html).toContain('data-pui-panel-id="overview" hidden="until-found"');
    expect(html).toContain('<div class="pui-tabpanel-body">Safe &lt;overview&gt;</div>');
    expect(html).not.toContain('aria-controls');
  });

  it('validates and renders native <details>/<summary> accordions', () => {
    expect(
      validateAccordionSpec({
        items: [{ id: 'a', summary: 'Section A', content: 'Body A', open: true }],
      }).valid,
    ).toBe(true);
    expect(validateAccordionSpec({ items: [] }).valid).toBe(false);

    const nonExclusive = renderAccordionHtml({
      id: 'faq',
      heading: 'FAQ',
      showToggleAll: true,
      items: [
        { id: 'q1', summary: 'Question 1', content: 'Answer 1', open: true },
        { id: 'q2', summary: 'Question 2', content: '<script>xss</script>' },
      ],
    });
    expect(nonExclusive).toContain('<h3 id="faq-heading"');
    expect(nonExclusive).toContain('data-pui-toggle-all');
    expect(nonExclusive).toContain('aria-expanded="false"');
    expect(nonExclusive).toContain('<details class="pui-accordion-item" open data-pui-accordion-id="q1">');
    expect(nonExclusive).toContain('&lt;script&gt;xss&lt;/script&gt;');

    const exclusive = renderAccordionHtml({
      id: 'ex',
      exclusive: true,
      groupName: 'policy',
      items: [
        { id: 'p1', summary: 'One', content: 'First', open: true },
        { id: 'p2', summary: 'Two', content: 'Second', open: true },
      ],
    });
    expect(exclusive).toContain('data-pui-exclusive="true"');
    expect(exclusive).toContain('name="policy"');
    // Only the first open item stays open when exclusive is true
    expect(exclusive.match(/ open /g)?.length ?? 0).toBe(1);
    expect(exclusive).not.toContain('data-pui-toggle-all');
  });

  it('validates and renders semantic steppers with aria-current="step" and non-color markers', () => {
    expect(
      validateStepperSpec({
        steps: [
          { id: 'draft', label: 'Draft' },
          { id: 'review', label: 'Review', href: '/steps/review' },
        ],
      }).valid,
    ).toBe(true);

    const bad = validateStepperSpec({
      steps: [{ id: 'x', label: 'Bad', href: 'javascript:alert(1)' }],
    });
    expect(bad.valid).toBe(false);
    expect(bad.issues[0]?.code).toBe('UNSAFE_URL');

    const html = renderStepperHtml({
      ariaLabel: 'Approval stages',
      activeId: 'review',
      orientation: 'vertical',
      interactive: true,
      steps: [
        { id: 'submit', label: 'Submitted', description: 'Dec 1' },
        { id: 'review', label: 'Manager Review', description: 'Pending check' },
        { id: 'done', label: 'Approved', href: '/approved' },
      ],
    });
    expect(html).toContain('pui-stepper--vertical');
    expect(html).toContain('data-step-status="completed"');
    expect(html).toContain('data-step-status="current"');
    expect(html).toContain('data-step-status="upcoming"');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('<span class="pui-sr-only">Completed: </span>');
    expect(html).toContain('<a class="pui-step-trigger" href="/approved"');
    expect(html).toContain('<button type="button" class="pui-step-trigger" data-pui-step-id="submit">');
  });

  it('keeps Custom Element registration SSR-safe in Node', () => {
    expect(() => registerPallattuTabsElement()).not.toThrow();
    expect(() => registerPallattuAccordionElement()).not.toThrow();
    expect(() => registerPallattuStepperElement()).not.toThrow();
  });
});
