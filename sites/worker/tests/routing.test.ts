import { describe, expect, it } from 'vitest';
import { resolveSiteUrls } from '../../../examples/site-theme.js';
import { resolveSiteForUrl, resolveSiteRequest } from '../routing.mjs';

describe('Cloudflare multi-subdomain routing', () => {
  it('resolves production hosts to their dedicated site entry points', () => {
    expect(resolveSiteForUrl(new URL('https://pallattu.dev/'))).toEqual({
      site: expect.objectContaining({ id: 'hub', assetPath: '/sites/hub/index.html' }),
      isProduction: true,
    });
    expect(resolveSiteForUrl(new URL('https://deck.pallattu.dev/'))).toEqual({
      site: expect.objectContaining({ id: 'deck', assetPath: '/index.html' }),
      isProduction: true,
    });
    expect(resolveSiteForUrl(new URL('https://flow.pallattu.dev/'))).toEqual({
      site: expect.objectContaining({ id: 'flow', assetPath: '/sites/flow/index.html' }),
      isProduction: true,
    });
  });

  it('supports local dev hostname aliases and ?site= override', () => {
    expect(resolveSiteForUrl(new URL('http://hub.localhost:8788/')).site.id).toBe('hub');
    expect(resolveSiteForUrl(new URL('http://flow.localhost:8788/')).site.id).toBe('flow');
    expect(resolveSiteForUrl(new URL('http://deck.localhost:8788/')).site.id).toBe('deck');
    expect(resolveSiteForUrl(new URL('http://127.0.0.1:8788/?site=flow')).site.id).toBe('flow');
    expect(resolveSiteForUrl(new URL('http://127.0.0.1:8788/?site=hub')).site.id).toBe('hub');
    expect(resolveSiteForUrl(new URL('http://127.0.0.1:8788/')).site.id).toBe('deck');
  });

  it('redirects www.pallattu.dev and canonical /sites/* paths on production hosts', () => {
    expect(resolveSiteRequest(new URL('https://www.pallattu.dev/about?ref=1'))).toEqual({
      action: 'redirect',
      status: 301,
      location: 'https://pallattu.dev/about?ref=1',
    });
    expect(resolveSiteRequest(new URL('https://deck.pallattu.dev/sites/flow/'))).toEqual({
      action: 'redirect',
      status: 301,
      location: 'https://flow.pallattu.dev/',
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
  });

  it('serves host-specific robots.txt, sitemap.xml, and 404 decisions', () => {
    const robots = resolveSiteRequest(new URL('https://flow.pallattu.dev/robots.txt'));
    expect(robots.action).toBe('robots');
    if (robots.action === 'robots') {
      expect(robots.body).toContain('Sitemap: https://flow.pallattu.dev/sitemap.xml');
    }

    const sitemap = resolveSiteRequest(new URL('https://pallattu.dev/sitemap.xml'));
    expect(sitemap.action).toBe('sitemap');
    if (sitemap.action === 'sitemap') {
      expect(sitemap.body).toContain('<loc>https://pallattu.dev/</loc>');
    }

    expect(resolveSiteRequest(new URL('https://deck.pallattu.dev/missing')).action).toBe('not_found');
  });

  it('resolves cross-site URLs for production vs local development', () => {
    const prod = resolveSiteUrls({ hostname: 'flow.pallattu.dev', origin: 'https://flow.pallattu.dev' });
    expect(prod.hub).toBe('https://pallattu.dev/');
    expect(prod.deck).toBe('https://deck.pallattu.dev/');
    expect(prod.flow).toBe('https://flow.pallattu.dev/');
    expect(prod.productUrl('flow')).toBe('https://flow.pallattu.dev/');
    expect(prod.productUrl('studio')).toBe('https://deck.pallattu.dev/');
    expect(prod.productUrl('table')).toBe('https://deck.pallattu.dev/#table');

    const local = resolveSiteUrls({ hostname: '127.0.0.1', origin: 'http://127.0.0.1:4173' });
    expect(local.hub).toBe('/sites/hub/');
    expect(local.deck).toBe('/');
    expect(local.flow).toBe('/sites/flow/');
    expect(local.productUrl('flow')).toBe('/sites/flow/');
    expect(local.productUrl('table')).toBe('/#table');
  });
});
