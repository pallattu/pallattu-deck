import html from '../chatgpt-flow/dist/flow.html';
import { widgetResource } from '../chatgpt-flow/widget.mjs';
import { createRouter } from '../mcp-core/router.mjs';
import { flowHandler } from '../mcp-flow/src/flow.mjs';

const publicOrigin = 'https://mcp.pallattu.dev';
const route = createRouter({
  '/flow': flowHandler(widgetResource(html, publicOrigin)),
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const localOrigins = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? [url.origin] : [];
    try {
      return await route(request, { publicOrigin, localOrigins, limiter: env.MCP_LIMIT });
    } catch (error) {
      console.error('MCP request failed', error.name);
      return new Response('MCP request failed', { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
