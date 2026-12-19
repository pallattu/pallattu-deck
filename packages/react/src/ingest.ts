import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Ingest as IngestController, type IngestOptions } from '@pallattu/ingest';
import { useInstanceRef } from './ref-utils.js';

export interface IngestProps extends IngestOptions {
  className?: string;
  style?: CSSProperties;
}

export const Ingest = forwardRef<IngestController | null, IngestProps>(
  function Ingest(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<IngestController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new IngestController(host, options);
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
      style: { width: '100%', ...style },
    });
  }
);

/** @deprecated Use `IngestProps` instead. */
export type PallattuIngestViewProps = IngestProps;

/** @deprecated Use `Ingest` instead. */
export const PallattuIngestView = Ingest;
