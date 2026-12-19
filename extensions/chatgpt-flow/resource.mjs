import { readFileSync } from 'node:fs';

export function flowWidget(domain) {
  return {
    uri: 'ui://pallattu/flow-v1.html',
    mimeType: 'text/html;profile=mcp-app',
    text: readFileSync(new URL('./dist/flow.html', import.meta.url), 'utf8'),
    _meta: {
      ui: {
        ...(domain ? { domain } : {}),
        prefersBorder: true,
        csp: { connectDomains: [], resourceDomains: [] },
      },
    },
  };
}
