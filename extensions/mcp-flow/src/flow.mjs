import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { registerFlowTools } from '../dist/tools.js';

export function flowServer(widget) {
  const server = new McpServer({ name: 'pallattu-flow', version: '0.1.0' });
  if (widget) {
    const { uri, mimeType } = widget;
    server.registerResource('Pallattu Flow', uri, { mimeType }, () => ({ contents: [widget] }));
  }
  registerFlowTools(server, widget?.uri);
  return server;
}

// Streamable HTTP in both Workers and Node. Each request gets its own server.
export function flowHandler(widget) {
  return async request => {
    const server = flowServer(widget);
    try {
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, enableJsonResponse: true,
      });
      await server.connect(transport);
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
}
