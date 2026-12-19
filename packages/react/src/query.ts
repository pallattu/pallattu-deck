import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Query as QueryController, type QueryOptions } from '@pallattu/query';
import { useInstanceRef } from './ref-utils.js';

export interface QueryProps extends QueryOptions {
  className?: string;
  style?: CSSProperties;
}

export const Query = forwardRef<QueryController | null, QueryProps>(
  function Query(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<QueryController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new QueryController(host, options);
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

/** @deprecated Use `QueryProps` instead. */
export type PallattuQueryViewProps = QueryProps;

/** @deprecated Use `Query` instead. */
export const PallattuQueryView = Query;
