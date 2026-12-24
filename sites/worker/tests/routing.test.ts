import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDedicatedProductDomainUrl, resolveSiteUrls } from '../../../examples/site-theme.js';
import { extractProductSections } from '../../extract-product-html.js';
import { STANDALONE_SITE_IDS, resolveSiteForUrl, resolveSiteRequest } from '../routing.mjs';

const EXTRACTED_PRODUCTS = [
  'table',
  'charts',
  'ui',
  'schedule',
  'forms',
  'query',
  'diff',
  'ingest',
  'export',
  'transport',
  'layout',
] as const;

describe('Cloudflare multi-subdomain routing', () => {
  it('resolves all 14 production hosts to their dedicated site entry points', () => {
    expect(resolveSiteForUrl(new URL('https://pallattu.dev/'))).toEqual({
      site: expect.objectContaining({ id: 'hub', assetPath: '/sites/hub/index.html' }),
      isProduction: true,
    });
    expect(resolveSiteForUrl(new URL('https://deck.pallattu.dev/'))).toEqual({
      site: expect.objectContaining({ id: 'deck', assetPath: '/index.html' }),
      isProduction: true,
    });

    for (const id of STANDALONE_SITE_IDS) {
      expect(resolveSiteForUrl(new URL(`https://${id}.pallattu.dev/`))).toEqual({
        site: expect.objectContaining({
          id,
          hostname: `${id}.pallattu.dev`,
          assetPath: `/sites/${id}/index.html`,
        }),
        isProduction: true,
      });
    }
  });

  it('supports local dev hostname aliases and ?site= override for every product', () => {
    expect(resolveSiteForUrl(new URL('http://hub.localhost:8788/')).site.id).toBe('hub');
    expect(resolveSiteForUrl(new URL('http://deck.localhost:8788/')).site.id).toBe('deck');
    expect(resolveSiteForUrl(new URL('http://127.0.0.1:8788/')).site.id).toBe('deck');

    for (const id of STANDALONE_SITE_IDS) {
      expect(resolveSiteForUrl(new URL(`http://${id}.localhost:8788/`)).site.id).toBe(id);
      expect(resolveSiteForUrl(new URL(`http://127.0.0.1:8788/?site=${id}`)).site.id).toBe(id);
    }
  });

  it('redirects www.pallattu.dev and canonical /sites/* paths on production hosts', () => {
    expect(resolveSiteRequest(new URL('https://www.pallattu.dev/about?ref=1'))).toEqual({
      action: 'redirect',
      status: 301,
      location: 'https://pallattu.dev/about?ref=1',
    });
    expect(resolveSiteRequest(new URL('https://flow.pallattu.dev/sites/hub/index.html'))).toEqual({
      action: 'redirect',
      status: 301,
      location: 'https://pallattu.dev/',
    });
    expect(resolveSiteRequest(new URL('https://flow.pallattu.dev/index.html?x=1'))).toEqual({
      action: 'redirect',
      status: 301,
      location: 'https://flow.pallattu.dev/?x=1',
    });

    for (const id of STANDALONE_SITE_IDS) {
      expect(resolveSiteRequest(new URL(`https://deck.pallattu.dev/sites/${id}/`))).toEqual({
        action: 'redirect',
        status: 301,
        location: `https://${id}.pallattu.dev/`,
      });
    }
  });

  it('serves host-specific robots.txt, sitemap.xml, and 404 decisions', () => {
    const robots = resolveSiteRequest(new URL('https://table.pallattu.dev/robots.txt'));
    expect(robots.action).toBe('robots');
    if (robots.action === 'robots') {
      expect(robots.body).toContain('Sitemap: https://table.pallattu.dev/sitemap.xml');
    }

    const sitemap = resolveSiteRequest(new URL('https://charts.pallattu.dev/sitemap.xml'));
    expect(sitemap.action).toBe('sitemap');
    if (sitemap.action === 'sitemap') {
      expect(sitemap.body).toContain('<loc>https://charts.pallattu.dev/</loc>');
    }

    expect(resolveSiteRequest(new URL('https://deck.pallattu.dev/missing')).action).toBe('not_found');
  });

  it('resolves cross-site URLs for production vs local development', () => {
    const prod = resolveSiteUrls({ hostname: 'flow.pallattu.dev', origin: 'https://flow.pallattu.dev' });
    expect(prod.hub).toBe('https://pallattu.dev/');
    expect(prod.deck).toBe('https://deck.pallattu.dev/');
    expect(prod.productUrl('studio')).toBe('https://deck.pallattu.dev/');
    for (const id of STANDALONE_SITE_IDS) {
      expect(prod.productUrl(id)).toBe(`https://${id}.pallattu.dev/`);
    }
    expect(prod.productUrl('docs/getting-started')).toBe('https://deck.pallattu.dev/#docs/getting-started');

    const local = resolveSiteUrls({ hostname: '127.0.0.1', origin: 'http://127.0.0.1:4173' });
    expect(local.hub).toBe('/sites/hub/');
    expect(local.deck).toBe('/');
    for (const id of STANDALONE_SITE_IDS) {
      expect(local.productUrl(id)).toBe(`/sites/${id}/`);
    }
    expect(local.productUrl('docs/getting-started')).toBe('/#docs/getting-started');
  });

  it('returns dedicated subdomain URLs only on production hosts and falls back to null otherwise', () => {
    const deckLoc = { hostname: 'deck.pallattu.dev', origin: 'https://deck.pallattu.dev' };
    for (const id of STANDALONE_SITE_IDS) {
      expect(getDedicatedProductDomainUrl(id, deckLoc)).toBe(`https://${id}.pallattu.dev/`);
    }
    expect(getDedicatedProductDomainUrl('studio', deckLoc)).toBeNull();
    expect(getDedicatedProductDomainUrl('unknown-product', deckLoc)).toBeNull();

    const flowLoc = { hostname: 'flow.pallattu.dev', origin: 'https://flow.pallattu.dev' };
    expect(getDedicatedProductDomainUrl('flow', flowLoc)).toBeNull();
    expect(getDedicatedProductDomainUrl('table', flowLoc)).toBe('https://table.pallattu.dev/');

    const localLoc = { hostname: '127.0.0.1', origin: 'http://127.0.0.1:4173' };
    expect(getDedicatedProductDomainUrl('flow', localLoc)).toBeNull();
    expect(getDedicatedProductDomainUrl('table', localLoc)).toBeNull();
    expect(getDedicatedProductDomainUrl('studio', { hostname: 'localhost', origin: 'http://localhost:5173' })).toBeNull();
  });

  it('extracts balanced sidebar, hero, and panel sections for all 11 products from index.html', () => {
    const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    for (const product of EXTRACTED_PRODUCTS) {
      const { sidebarHtml, heroHtml, panelHtml } = extractProductSections(indexHtml, product);
      expect(sidebarHtml).toContain(`data-sidebar-product="${product}"`);
      expect(heroHtml).toContain(`data-hero-product="${product}"`);
      expect(panelHtml).toContain(`id="tab-${product}" class="tab-panel active"`);
      expect(panelHtml.endsWith('</section>')).toBe(true);
    }
  });
});
