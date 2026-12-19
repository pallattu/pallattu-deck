import { createElement, forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import { Form as FormController, type FormOptions } from '@pallattu/forms';
import { useInstanceRef } from './ref-utils.js';

export interface FormProps extends FormOptions {
  className?: string;
  style?: CSSProperties;
}

export const Form = forwardRef<FormController | null, FormProps>(
  function Form(props, ref) {
    const { className, style, ...options } = props;
    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<FormController | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (!instanceRef.current) {
        instanceRef.current = new FormController(host, options);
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

/** @deprecated Use `FormProps` instead. */
export type PallattuFormViewProps = FormProps;

/** @deprecated Use `Form` instead. */
export const PallattuFormView = Form;
