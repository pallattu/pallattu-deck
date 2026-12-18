import { ChartCore, createChart } from '../chart-core.js';
import { cartesianChartRenderers } from '../render-cartesian-entry.js';
import type { ChartOptions } from '../types.js';

export type CartesianChartOptions = Omit<ChartOptions, 'type'> & {
  type?:
    | 'bar'
    | 'stackedBar'
    | 'normalizedStackedBar'
    | 'line'
    | 'area'
    | 'stackedArea'
    | 'normalizedStackedArea'
    | 'combo';
};

export { cartesianChartRenderers } from '../render-cartesian-entry.js';

export function createBarChart(
  container: HTMLElement,
  options: Omit<ChartOptions, 'type'> & {
    type?: 'bar' | 'stackedBar' | 'normalizedStackedBar';
  }
): ChartCore {
  return createChart(
    container,
    { ...options, type: options.type ?? 'bar' },
    { renderers: cartesianChartRenderers }
  );
}

export function createLineChart(
  container: HTMLElement,
  options: Omit<ChartOptions, 'type'>
): ChartCore {
  return createChart(
    container,
    { ...options, type: 'line' },
    { renderers: cartesianChartRenderers }
  );
}

export function createAreaChart(
  container: HTMLElement,
  options: Omit<ChartOptions, 'type'> & {
    type?: 'area' | 'stackedArea' | 'normalizedStackedArea';
  }
): ChartCore {
  return createChart(
    container,
    { ...options, type: options.type ?? 'area' },
    { renderers: cartesianChartRenderers }
  );
}

export function createComboChart(
  container: HTMLElement,
  options: Omit<ChartOptions, 'type'>
): ChartCore {
  return createChart(
    container,
    { ...options, type: 'combo' },
    { renderers: cartesianChartRenderers }
  );
}

export {
  buildCurveAreaPath,
  buildCurveBandPath,
  buildCurveLinePath,
  resolveSeriesCurve,
  traceCanvasCurvePath,
  type CurvePoint,
} from '../curves.js';
export {
  computeStackedAreaSeries,
  type StackedAreaBandPoint,
  type StackedAreaResult,
  type StackedAreaSeriesBand,
} from '../stacked-area.js';
export {
  downsampleChartData,
  downsampleLttb,
  downsampleMinMax,
  type DownsampleResult,
} from '../downsample.js';
export { ChartCore, PallattuChartCore, createChart } from '../chart-core.js';
export type { ChartOptions, ChartState, SeriesCurveType } from '../types.js';
