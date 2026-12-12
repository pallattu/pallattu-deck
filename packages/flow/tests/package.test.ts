import { describe, expect, it } from 'vitest';
import { buildFlowSvgMarkup, computeGroupBounds, parseFlowConfig } from '../src/index.js';
import { FlowDslError, parseFlowDsl, serializeFlowDsl } from '../src/dsl.js';
import { renderFlowBlockToSvg } from '../src/markdown.js';

const PLATFORM_PACKAGE_DSL = `package LR
title "Billing Platform Package Dependencies"
package(platform, "Platform Modules", +) {
  package(core, "Core Domain", +) {
    package(orders_pkg, "Orders Model", +, "Entities & Rules")
    package(pricing_pkg, "Pricing Rules", ~, "Internal Engine")
  }
  package(adapters, "Adapters", #) {
    element(stripe_adp, "StripeClient", -, "adapter")
    element(tax_adp, "TaxEngine", +)
  }
}
package(checkout_pkg, "Checkout App", +)
import(checkout_pkg, orders_pkg)
access(checkout_pkg, pricing_pkg)
merge(pricing_pkg, orders_pkg)
depends(stripe_adp, orders_pkg)`;

describe('UML Package Diagrams (FL11d)', () => {
  it('parses nested package containers, leaf folder packages, visibility, and dependencies', () => {
    const parsed = parseFlowDsl(PLATFORM_PACKAGE_DSL);
    expect(parsed.kind).toBe('package');
    expect(parsed.config.title).toBe('Billing Platform Package Dependencies');
    expect(parsed.config.groups).toHaveLength(3);
    expect(parsed.config.nodes).toHaveLength(5);
    expect(parsed.config.edges).toHaveLength(4);

    const coreGroup = parsed.config.groups?.find((g) => g.id === 'core');
    expect(coreGroup?.variant).toBe('package');
    expect(coreGroup?.parentGroupId).toBe('platform');
    expect(coreGroup?.label).toBe('+ Core Domain');

    const ordersPkg = parsed.config.nodes.find((n) => n.id === 'orders_pkg');
    expect(ordersPkg?.shape).toBe('package');
    expect(ordersPkg?.groupId).toBe('core');
    expect(ordersPkg?.label).toBe('+ Orders Model');

    const bounds = computeGroupBounds(parsed.config.nodes, parsed.config.groups);
    const platformBounds = bounds.find((b) => b.groupId === 'platform')!;
    const coreBounds = bounds.find((b) => b.groupId === 'core')!;
    expect(platformBounds.x).toBeLessThan(coreBounds.x);
    expect(platformBounds.y).toBeLessThan(coreBounds.y);
    expect(platformBounds.x + platformBounds.width).toBeGreaterThan(coreBounds.x + coreBounds.width);
    expect(platformBounds.y + platformBounds.height).toBeGreaterThan(coreBounds.y + coreBounds.height);

    const importEdge = parsed.config.edges.find((e) => e.data?.['kind'] === 'import');
    const accessEdge = parsed.config.edges.find((e) => e.data?.['kind'] === 'access');
    const mergeEdge = parsed.config.edges.find((e) => e.data?.['kind'] === 'merge');
    expect(importEdge?.label).toBe('<<import>>');
    expect(accessEdge?.label).toBe('<<access>>');
    expect(mergeEdge?.label).toBe('<<merge>>');
  });

  it('round-trips nested packages via serializeFlowDsl and detects parentGroupId cycles', () => {
    const parsed = parseFlowDsl(PLATFORM_PACKAGE_DSL);
    const serialized = serializeFlowDsl(parsed.config);
    expect(serialized).toContain('package LR');
    expect(serialized).toContain('package(platform, "Platform Modules", +) {');
    expect(serialized).toContain('package(core, "Core Domain", +) {');
    expect(serialized).toContain('import(checkout_pkg, orders_pkg)');
    expect(serialized).toContain('access(checkout_pkg, pricing_pkg)');
    expect(serialized).toContain('merge(pricing_pkg, orders_pkg)');

    const reparsed = parseFlowDsl(serialized);
    expect(reparsed.kind).toBe('package');
    expect(reparsed.config.groups).toHaveLength(3);
    expect(reparsed.config.nodes).toHaveLength(5);

    expect(() =>
      parseFlowConfig(
        JSON.stringify({
          schemaVersion: 1,
          groups: [
            { id: 'g1', label: 'G1', variant: 'package', parentGroupId: 'g2' },
            { id: 'g2', label: 'G2', variant: 'package', parentGroupId: 'g1' },
          ],
          nodes: [{ id: 'n1', label: 'Leaf', x: 0, y: 0, groupId: 'g1' }],
          edges: [],
        })
      )
    ).toThrowError(/Circular parentGroupId cycle/i);
  });

  it('reports actionable DSL errors for unclosed packages and invalid visibility', () => {
    expect(() =>
      parseFlowDsl(`package LR
package(bad, "Bad", invalid) {
  package(x, "X")
}`)
    ).toThrowError(FlowDslError);

    expect(() =>
      parseFlowDsl(`packageDiagram LR
package(open_pkg, "Unclosed") {
  package(a, "A")`)
    ).toThrowError(/Unclosed package container/i);
  });

  it('exports light/dark SVG and Markdown SVG with package folder tabs and stereotypes', () => {
    const parsed = parseFlowDsl(PLATFORM_PACKAGE_DSL);
    const lightSvg = buildFlowSvgMarkup(parsed.config, { theme: 'light' });
    const darkSvg = buildFlowSvgMarkup(parsed.config, { theme: 'dark' });

    expect(lightSvg).toContain('data-variant="package"');
    expect(lightSvg).toContain('data-shape="package"');
    expect(lightSvg).toContain('&lt;&lt;import&gt;&gt;');
    expect(lightSvg).toContain('&lt;&lt;access&gt;&gt;');
    expect(lightSvg).toContain('&lt;&lt;merge&gt;&gt;');
    expect(lightSvg).toContain('+ Core Domain');

    expect(darkSvg).toContain('#0f172a');
    expect(darkSvg).toContain('#f8fafc');

    const mdSvg = renderFlowBlockToSvg(PLATFORM_PACKAGE_DSL, { theme: 'light' });
    expect(mdSvg).toContain('data-variant="package"');
  });
});
