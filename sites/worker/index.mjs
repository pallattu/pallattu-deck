import { resolveSiteRequest } from './routing.mjs';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

function withHeaders(response, extra) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function renderNotFound(site) {
  const body = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Page Not Found | ${site.hostname}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f8fafc; color: #0f172a; }
      main { text-align: center; padding: 32px; max-width: 480px; }
      h1 { font-size: 28px; margin: 0 0 8px; }
      p { color: #475569; margin: 0 0 20px; }
      a { display: inline-block; padding: 9px 16px; border-radius: 8px; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 600; }
    </style>
  </head>
  <body>
    <main>
      <h1>404: Page not found</h1>
      <p>That path does not exist on ${site.hostname}.</p>
      <a href="/">Return to ${site.hostname}</a>
    </main>
  </body>
</html>`;
  return new Response(body, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: {
          Allow: 'GET, HEAD',
          ...SECURITY_HEADERS,
        },
      });
    }

    const url = new URL(request.url);
    const decision = resolveSiteRequest(url);

    if (decision.action === 'redirect') {
      return Response.redirect(decision.location, decision.status);
    }

    if (decision.action === 'robots') {
      return new Response(request.method === 'HEAD' ? null : decision.body, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    if (decision.action === 'sitemap') {
      return new Response(request.method === 'HEAD' ? null : decision.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          ...SECURITY_HEADERS,
        },
      });
    }

    if (decision.action === 'asset') {
      const assetUrl = new URL(decision.assetPath, url);
      const assetReq = new Request(assetUrl.toString(), {
        method: request.method,
        headers: request.headers,
      });
      const assetRes = await env.ASSETS.fetch(assetReq);
      if (assetRes.status === 404) {
        return renderNotFound(decision.site);
      }
      return withHeaders(assetRes, {
        'Cache-Control': 'public, max-age=0, must-revalidate',
        ...SECURITY_HEADERS,
      });
    }

    return renderNotFound(decision.site);
  },
};
