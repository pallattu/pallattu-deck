// Shared HTTP boundary. Product handlers own their MCP tools and transport.
const maxRequest = 256 * 1024;

function reply(status, body = null, headers = {}) {
  return new Response(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function boundedBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxRequest) {
        // Cancelling a Node request here closes its socket before the 413 can be sent.
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export function createRouter(products) {
  const routes = new Map(Object.entries(products));
  return async function route(request, { publicOrigin, localOrigins = [], limiter } = {}) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz' && request.method === 'GET') return reply(200, 'ok');
    const handle = routes.get(url.pathname);
    if (!handle) return reply(404);
    const allowed = publicOrigin ? [...localOrigins, publicOrigin] : localOrigins;
    if (!allowed.includes(url.origin)) return reply(403);
    const origin = request.headers.get('origin');
    if (origin !== null && origin !== 'https://chatgpt.com' && !allowed.includes(origin)) return reply(403);
    if (request.method !== 'POST') return reply(405, null, { Allow: 'POST' });
    if (Number(request.headers.get('content-length')) > maxRequest) return reply(413);
    if (limiter && !(await limiter.limit({ key: url.pathname })).success) {
      return reply(429, 'Retry later', { 'Retry-After': '60' });
    }
    const body = await boundedBody(request);
    if (!body) return reply(413);
    const response = await handle(new Request(url, { method: 'POST', headers: request.headers, body }));
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  };
}
