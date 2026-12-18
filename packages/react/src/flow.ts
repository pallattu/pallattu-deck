import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { PallattuFlow, type PallattuFlowOptions } from '@pallattu/flow';
import { useInstanceRef } from './ref-utils.js';

export interface PallattuFlowViewProps extends PallattuFlowOptions {
  className?: string;
  style?: CSSProperties;
}

function normalizeFlowUpdateOptions(options: PallattuFlowOptions): Partial<PallattuFlowOptions> {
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

export const PallattuFlowView = forwardRef<PallattuFlow | null, PallattuFlowViewProps>(
  function PallattuFlowView(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<PallattuFlow | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new PallattuFlow(host, options);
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
