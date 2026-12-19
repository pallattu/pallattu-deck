import { Flow } from '@pallattu/flow';
import { readDiagram } from '../../mcp-flow/src/diagram.js';
import { connectHost } from './bridge.js';

const element = (id: string) => document.getElementById(id)!;
const draft = document.querySelector('textarea')!;
const canvas = element('canvas');
const theme = matchMedia('(prefers-color-scheme: dark)');
const status = (text: string) => { element('status').textContent = text; };
const report = (error: unknown) => status(error instanceof Error ? error.message : 'Could not display this diagram.');
let flow: Flow | undefined;
let source = '';
let original = '';
let queued = '';
let dirty = false;
let generation = 0;

function editing(active: boolean) {
  canvas.hidden = active;
  element('edit').hidden = !active;
  element('source').setAttribute('aria-expanded', String(active));
  for (const id of ['in', 'out', 'fit', 'download', 'format', 'share']) {
    element(id).toggleAttribute('disabled', active || !flow);
  }
  if (active) draft.focus();
}

function changed(next: string) {
  source = next;
  dirty = true;
  element('share').hidden = host.standalone;
  status('Edited locally.');
}

function open(next: string, local = false) {
  try {
    const { config } = readDiagram(next);
    const version = ++generation;
    flow?.destroy();
    canvas.hidden = false;
    flow = new Flow(canvas, {
      ...config, documentId: config.id, documentTitle: config.title, documentMetadata: config.metadata,
      theme: theme.matches ? 'dark' : 'light', editable: true, showToolbar: false,
      showMinimap: false, showGrid: true,
      onChange() {
        if (version === generation && flow) changed(flow.exportJson());
      },
      onError: report,
    });
    source = next;
    editing(false);
    flow.fitView(24);
    if (local) changed(next);
    else {
      original = next;
      dirty = false;
      queued = '';
      element('incoming').hidden = element('share').hidden = true;
      status('Drag nodes or edit the source.');
    }
    return true;
  } catch (error) {
    report(error);
    return false;
  }
}

const host = connectHost(next => {
  if (next === original || next === source) return;
  if (dirty || !element('edit').hidden) {
    queued = next;
    element('incoming').hidden = false;
    status('New diagram received. Replace to discard local edits.');
  } else open(next);
}, status);

element('incoming').onclick = () => { if (queued && open(queued)) element('source').focus(); };
element('in').onclick = () => flow?.zoomIn();
element('out').onclick = () => flow?.zoomOut();
element('fit').onclick = () => flow?.fitView(24);
element('source').onclick = () => {
  if (element('edit').hidden) draft.value = source;
  editing(true);
};
element('cancel').onclick = () => {
  editing(false);
  element('source').focus();
  status('Draft discarded.');
};
element('apply').onclick = () => {
  if (open(draft.value, true)) element('source').focus();
  else draft.focus();
};
element('share').onclick = () => host.share(source);
element('download').onclick = async () => {
  if (!flow) return;
  const version = generation;
  try {
    const format = document.querySelector('select')!.value;
    if (format === 'svg') flow.downloadSvg('diagram.svg');
    if (format === 'pflow') flow.downloadJson('diagram.pflow');
    if (format === 'png') {
      const link = document.createElement('a');
      link.href = await flow.exportPngDataUrl();
      if (version !== generation) return;
      link.download = 'diagram.png';
      link.click();
    }
  } catch (error) {
    if (version === generation) report(error);
  }
};
theme.onchange = () => flow?.update({ theme: theme.matches ? 'dark' : 'light' });
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  generation++;
  host.destroy();
  theme.onchange = null;
  flow?.destroy();
});
editing(false);
if (host.standalone) open('flow ' + (innerWidth < 520 ? 'TB' : 'LR') + '\nA[Client] --> B[Service] --> C[(Database)]');
