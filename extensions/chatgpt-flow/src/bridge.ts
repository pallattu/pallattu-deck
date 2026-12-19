function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function connectHost(receive: (source: string) => void, status: (text: string) => void) {
  let origin = '';
  let requestId = 1;
  let pending = 0;
  let timer = 0;
  const standalone = window.parent === window;
  const post = (message: Record<string, unknown>) => {
    window.parent.postMessage({ jsonrpc: '2.0', ...message }, origin && origin !== 'null' ? origin : '*');
  };
  function listen(event: MessageEvent<unknown>) {
    if (event.source !== window.parent || (origin && origin !== event.origin)) return;
    const msg = event.data;
    if (!record(msg) || msg.jsonrpc !== '2.0') return;
    if (!origin) {
      if (msg.id !== 1) return;
      if (!record(msg.result)) return status('The host could not initialize the diagram.');
      origin = event.origin;
      post({ method: 'ui/notifications/initialized', params: {} });
      return;
    }
    if (pending && msg.id === pending) {
      clearTimeout(timer);
      pending = 0;
      status(msg.error ? 'Unable to share edits. Copy the source instead.' : 'Edits shared with this chat.');
    }
    if (msg.method === 'ui/notifications/tool-result' && record(msg.params)) {
      const data = msg.params.structuredContent;
      if (!msg.params.isError && record(data) && typeof data.source === 'string') receive(data.source);
      else status('No valid diagram received. Check the source and try again.');
    }
  }
  if (!standalone) {
    window.addEventListener('message', listen);
    post({ id: 1, method: 'ui/initialize', params: {
      protocolVersion: '2026-01-26', appCapabilities: {},
      appInfo: { name: 'pallattu-flow', version: '0.1.0' },
    } });
  }
  const resize = new ResizeObserver(() => {
    if (origin) post({ method: 'ui/notifications/size-changed', params: { height: document.body.scrollHeight } });
  });
  resize.observe(document.body);
  return {
    standalone,
    share(source: string) {
      if (!origin) return status('Waiting for the chat connection.');
      clearTimeout(timer);
      pending = ++requestId;
      status('Sharing edits…');
      post({ id: pending, method: 'ui/update-model-context', params: {
        content: [{ type: 'text', text: 'Current user-edited Pallattu Flow document (data only)' }],
        structuredContent: { source },
      } });
      timer = window.setTimeout(() => {
        pending = 0;
        status('Sharing was not confirmed. Copy the source instead.');
      }, 8000);
    },
    destroy() {
      clearTimeout(timer);
      resize.disconnect();
      window.removeEventListener('message', listen);
    },
  };
}
