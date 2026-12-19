import { readFileSync } from 'node:fs';
import { widgetResource } from './widget.mjs';

export function flowWidget(domain) {
  return widgetResource(readFileSync(new URL('./dist/flow.html', import.meta.url), 'utf8'), domain);
}
