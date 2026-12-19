import {
  createElement,
  forwardRef,
  useEffect,
  useRef,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from 'react';
import {
  ChartCore as ChartCoreController,
  type ChartOptions,
  type ChartRenderInterceptor,
  type ChartRendererEntry,
  type ChartType,
} from '@pallattu/charts/core';
import { useInstanceRef } from '../ref-utils.js';

export interface ChartCoreProps extends ChartOptions {
  className?: string;
  style?: CSSProperties;
  renderers?: readonly ChartRendererEntry[];
  interceptors?: readonly ChartRenderInterceptor[];
}

export type FixedFamilyChartViewProps = Omit<ChartCoreProps, 'type' | 'renderers'>;

export type VariantFamilyChartViewProps<TType extends ChartType> = Omit<
  ChartCoreProps,
  'type' | 'renderers'
> & {
  type?: TType;
};

/** Modular React wrapper around ChartCore with zero root-bundle renderer imports. */
export const ChartCore = forwardRef<
  ChartCoreController | null,
  ChartCoreProps
>(function ChartCore(props, ref) {
  const { className, style, renderers, interceptors, ...options } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<ChartCoreController | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!instanceRef.current) {
      instanceRef.current = new ChartCoreController(host, options, {
        ...(renderers ? { renderers } : {}),
        ...(interceptors ? { interceptors } : {}),
      });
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
});

ChartCore.displayName = 'ChartCore';

/** @deprecated Use `ChartCoreProps` instead. */
export type PallattuChartCoreViewProps = ChartCoreProps;

/** @deprecated Use `ChartCore` instead. */
export const PallattuChartCoreView = ChartCore;

/** Shared factory binding a chart family renderer array to ChartCore. */
export function createFamilyChartView<TType extends ChartType = ChartType>(
  defaultType: TType,
  renderers: readonly ChartRendererEntry[],
  displayName: string
): ForwardRefExoticComponent<
  VariantFamilyChartViewProps<TType> & RefAttributes<ChartCoreController | null>
> {
  const View = forwardRef<ChartCoreController | null, VariantFamilyChartViewProps<TType>>(
    function FamilyChartView(props, ref) {
      const { type, ...rest } = props;
      return createElement(ChartCore, {
        ...rest,
        ref,
        type: type ?? defaultType,
        renderers,
      });
    }
  );
  View.displayName = displayName;
  return View;
}
