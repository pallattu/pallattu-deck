import type { ChartDatum } from './types.js';

export interface DenseKeyboardPoint {
  x: number;
  y: number;
  index: number;
  category: unknown;
  value: number;
  formattedValue: string;
  row: ChartDatum;
  seriesKey: string;
  seriesLabel: string;
  color: string;
}

/** Samples representative points (endpoints, min, max, and even steps) for dense keyboard exploration. */
export function sampleDenseSeriesPoints(
  points: readonly DenseKeyboardPoint[],
  maxCount = 28
): DenseKeyboardPoint[] {
  if (points.length <= maxCount) return [...points];
  const safeMax = Math.max(4, maxCount);
  const selected = new Set<number>([0, points.length - 1]);
  let minIdx = 0;
  let maxIdx = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i]!.value < points[minIdx]!.value) minIdx = i;
    if (points[i]!.value > points[maxIdx]!.value) maxIdx = i;
  }
  selected.add(minIdx);
  selected.add(maxIdx);

  const step = Math.max(1, (points.length - 1) / Math.max(1, safeMax - 1));
  for (let p = 0; p < points.length && selected.size < safeMax; p += step) {
    selected.add(Math.min(points.length - 1, Math.round(p)));
  }

  return Array.from(selected)
    .sort((a, b) => a - b)
    .map((idx) => points[idx]!);
}
