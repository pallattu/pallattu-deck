/**
 * Pure hostname and path routing logic for the Pallattu multi-subdomain Worker.
 * Maps incoming requests to static site entry points built under dist-demo/.
 */

export const SITES = {
  hub: {
    id: 'hub',
    hostname: 'pallattu.dev',
    origin: 'https://pallattu.dev',
    assetPath: '/sites/hub/index.html',
  },
  deck: {
    id: 'deck',
    hostname: 'deck.pallattu.dev',
    origin: 'https://deck.pallattu.dev',
    assetPath: '/index.html',
  },
  flow: {
    id: 'flow',
    hostname: 'flow.pallattu.dev',
    origin: 'https://flow.pallattu.dev',
    assetPath: '/sites/flow/index.html',
  },
};

const PROD_HOST_MAP = new Map([
  ['pallattu.dev', SITES.hub],
  ['deck.pallattu.dev', SITES.deck],
  ['flow.pallattu.dev', SITES.flow],
]);

const LOCAL_HOST_ALIAS = new Map([
  ['hub.localhost', SITES.hub],
  ['deck.localhost', SITES.deck],
  ['flow.localhost', SITES.flow],
]);

const PRODUCTION_HOSTS = new Set(['pallattu.dev', 'www.pallattu.dev', 'deck.pallattu.dev', 'flow.pallattu.dev']);

/**
 * Resolve which site definition matches the given URL.
 * Supports local dev aliases (hub.localhost, flow.localhost, deck.localhost)
 * and ?site=hub|flow|deck on localhost / 127.0.0.1.
 */
export function resolveSiteForUrl(url) {
  const host = url.hostname.toLowerCase();
  const prod = PROD_HOST_MAP.get(host);
  if (prod) return { site: prod, isProduction: true };

  const alias = LOCAL_HOST_ALIAS.get(host);
  if (alias) return { site: alias, isProduction: false };

  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    const requested = url.searchParams.get('site');
    if (requested && requested in SITES) {
      return { site: SITES[requested], isProduction: false };
    }
  }

  return { site: SITES.deck, isProduction: PRODUCTION_HOSTS.has(host) };
}

/**
 * Return a routing decision for a GET/HEAD request URL.
 */
export function resolveSiteRequest(url) {
  const host = url.hostname.toLowerCase();
  const { pathname, search } = url;

  if (host === 'www.pallattu.dev') {
    return {
      action: 'redirect',
      status: 301,
      location: `https://pallattu.dev${pathname}${search}`,
    };
  }

  const { site, isProduction } = resolveSiteForUrl(url);

  if (isProduction) {
    if (pathname === '/index.html') {
      return {
        action: 'redirect',
        status: 301,
        location: `${site.origin}/${search}`,
      };
    }
    if (pathname === '/sites/flow' || pathname === '/sites/flow/' || pathname === '/sites/flow/index.html') {
      return {
        action: 'redirect',
        status: 301,
        location: `${SITES.flow.origin}/${search}`,
      };
    }
    if (pathname === '/sites/hub' || pathname === '/sites/hub/' || pathname === '/sites/hub/index.html') {
      return {
        action: 'redirect',
        status: 301,
        location: `${SITES.hub.origin}/${search}`,
      };
    }
  }

  if (pathname === '/robots.txt') {
    return {
      action: 'robots',
      body: `User-agent: *\nAllow: /\nSitemap: ${site.origin}/sitemap.xml\n`,
    };
  }

  if (pathname === '/sitemap.xml') {
    return {
      action: 'sitemap',
      body: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${site.origin}/</loc></url>`,
        '</urlset>',
        '',
      ].join('\n'),
    };
  }

  if (pathname === '/' || pathname === '') {
    return {
      action: 'asset',
      site,
      assetPath: site.assetPath,
    };
  }

  return {
    action: 'not_found',
    site,
  };
}
