import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Table as TableController, type TableOptions } from '@pallattu/table';
import { useInstanceRef } from './ref-utils.js';

export interface TableProps extends TableOptions {
  className?: string;
  style?: CSSProperties;
}

export const Table = forwardRef<TableController | null, TableProps>(
  function Table(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<TableController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new TableController(host, options);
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

/** @deprecated Use `TableProps` instead. */
export type PallattuTableViewProps = TableProps;

/** @deprecated Use `Table` instead. */
export const PallattuTableView = Table;
