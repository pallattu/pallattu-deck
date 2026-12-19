import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Chart as ChartController, type ChartOptions } from '@pallattu/charts';
import { useInstanceRef } from './ref-utils.js';

export interface ChartProps extends ChartOptions {
  className?: string;
  style?: CSSProperties;
}

export const Chart = forwardRef<ChartController | null, ChartProps>(
  function Chart(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<ChartController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new ChartController(host, options);
      } else {
        instanceRef.current.update(options);
      }
    });

    useEffect(() => {
      return () => {
        instanceRef.current?.destroy();
        instanceRef.current = null;
      };
    }, []);

    useInstanceRef(instanceRef, ref);

    return createElement('div', {
      ref: hostRef,
      className,
      style: { width: '100%', height: '100%', ...style },
    });
  }
);

/** @deprecated Use `ChartProps` instead. */
export type PallattuChartViewProps = ChartProps;

/** @deprecated Use `Chart` instead. */
export const PallattuChartView = Chart;
