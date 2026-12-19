import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Diff as DiffController, type DiffOptions } from '@pallattu/diff';
import { useInstanceRef } from './ref-utils.js';

export interface DiffProps extends DiffOptions {
  className?: string;
  style?: CSSProperties;
}

export const Diff = forwardRef<DiffController | null, DiffProps>(
  function Diff(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<DiffController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new DiffController(host, options);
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

/** @deprecated Use `DiffProps` instead. */
export type PallattuDiffViewProps = DiffProps;

/** @deprecated Use `Diff` instead. */
export const PallattuDiffView = Diff;
