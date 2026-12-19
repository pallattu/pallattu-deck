import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Schedule as ScheduleController, type ScheduleOptions } from '@pallattu/schedule';
import { useInstanceRef } from './ref-utils.js';

export interface ScheduleProps extends ScheduleOptions {
  className?: string;
  style?: CSSProperties;
}

export const Schedule = forwardRef<ScheduleController | null, ScheduleProps>(
  function Schedule(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<ScheduleController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new ScheduleController(host, options);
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

/** @deprecated Use `ScheduleProps` instead. */
export type PallattuScheduleViewProps = ScheduleProps;

/** @deprecated Use `Schedule` instead. */
export const PallattuScheduleView = Schedule;
