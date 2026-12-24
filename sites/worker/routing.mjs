/**
 * Pure hostname and path routing logic for the Pallattu multi-subdomain Worker.
 * Maps incoming requests to static site entry points built under dist-demo/.
 */

export const STANDALONE_SITE_IDS = [
  'flow',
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
];

function createSite(id, hostname, assetPath) {
  return {
    id,
    hostname,
    origin: `https://${hostname}`,
    assetPath,
  };
}

export const SITES = {
  hub: createSite('hub', 'pallattu.dev', '/sites/hub/index.html'),
  deck: createSite('deck', 'deck.pallattu.dev', '/index.html'),
  ...Object.fromEntries(
    STANDALONE_SITE_IDS.map((id) => [
      id,
      createSite(id, `${id}.pallattu.dev`, `/sites/${id}/index.html`),
    ])
  ),
};

const PROD_HOST_MAP = new Map(Object.values(SITES).map((site) => [site.hostname, site]));
const LOCAL_HOST_ALIAS = new Map(
  Object.values(SITES).map((site) => [`${site.id}.localhost`, site])
);
const PRODUCTION_HOSTS = new Set([...PROD_HOST_MAP.keys(), 'www.pallattu.dev']);

/**
 * Resolve which site definition matches the given URL.
 * Supports local dev aliases (<id>.localhost) and ?site=<id> on localhost / 127.0.0.1.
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

    const match = pathname.match(/^\/sites\/([a-z0-9-]+)(?:\/|\/index\.html)?$/);
    if (match) {
      const targetId = match[1];
      if (targetId && targetId in SITES && targetId !== 'deck') {
        return {
          action: 'redirect',
          status: 301,
          location: `${SITES[targetId].origin}/${search}`,
        };
      }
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
