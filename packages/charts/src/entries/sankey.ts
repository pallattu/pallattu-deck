import { ChartCore, createChart } from '../chart-core.js';
import type { ChartRendererEntry } from '../chart-registry.js';
import { renderSankeyChart } from '../render-sankey.js';
import type { ChartOptions } from '../types.js';

export const sankeyChartRenderers: readonly ChartRendererEntry[] = [
  {
    type: 'sankey',
    render: ({ ctx, data, width, height }) => renderSankeyChart(ctx, data, width, height),
  },
];

export function createSankeyChart(
  container: HTMLElement,
  options: Omit<ChartOptions, 'type'>
): ChartCore {
  return createChart(
    container,
    { ...options, type: 'sankey' },
    { renderers: sankeyChartRenderers }
  );
}

export {
  computeSankeyLayout,
  type SankeyLayoutResult,
  type SankeyLinkLayout,
  type SankeyNodeLayout,
} from '../sankey.js';
export { ChartCore, PallattuChartCore, createChart } from '../chart-core.js';
export type { ChartOptions, ChartSankeyOptions, ChartState } from '../types.js';
