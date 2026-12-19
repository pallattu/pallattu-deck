import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Flow as FlowController, type FlowOptions } from '@pallattu/flow';
import { useInstanceRef } from './ref-utils.js';

export interface FlowProps extends FlowOptions {
  className?: string;
  style?: CSSProperties;
}

function normalizeFlowUpdateOptions(options: FlowOptions): Partial<FlowOptions> {
  return {
    ...options,
    sequence: options.sequence,
    gitGraph: options.gitGraph,
    timeline: options.timeline,
    journey: options.journey,
    packet: options.packet,
    quadrant: options.quadrant,
    timing: options.timing,
    layoutMode: options.layoutMode,
    diagramKind: options.diagramKind,
    onChange: options.onChange,
    onSelect: options.onSelect,
    onConnect: options.onConnect,
    onViewportChange: options.onViewportChange,
    onFullscreenChange: options.onFullscreenChange,
    onError: options.onError,
  };
}

export const Flow = forwardRef<FlowController | null, FlowProps>(
  function Flow(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<FlowController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new FlowController(host, options);
      } else {
        instanceRef.current.update(normalizeFlowUpdateOptions(options));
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
      style: { width: '100%', ...style },
    });
  }
);

/** @deprecated Use `FlowProps` instead. */
export type PallattuFlowViewProps = FlowProps;

/** @deprecated Use `Flow` instead. */
export const PallattuFlowView = Flow;
