export function widgetResource(text, domain) {
  return {
    uri: 'ui://pallattu/flow-v1.html',
    mimeType: 'text/html;profile=mcp-app',
    text,
    _meta: {
      ui: {
        ...(domain ? { domain } : {}),
        prefersBorder: true,
        csp: { connectDomains: [], resourceDomains: [] },
      },
    },
  };
}
