import {
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
} from 'vue';
import { Form as FormController, type FormOptions } from '@pallattu/forms';

/** Vue 3 component wrapping standalone `@pallattu/forms`. */
export const Form = defineComponent({
  name: 'Form',
  props: {
    options: {
      type: Object as PropType<FormOptions>,
      required: true,
    },
    className: {
      type: String,
      required: false,
    },
    style: {
      type: Object as PropType<CSSProperties>,
      required: false,
    },
  },
  setup(props, { expose }) {
    const hostRef = ref<HTMLDivElement | null>(null);
    const instance = shallowRef<FormController | null>(null);

    onMounted(() => {
      if (typeof document === 'undefined' || !hostRef.value) return;
      instance.value = new FormController(hostRef.value, props.options);
    });

    watch(
      () => props.options,
      (next) => {
        instance.value?.update(next);
      },
      { deep: true }
    );

    onBeforeUnmount(() => {
      instance.value?.destroy();
      instance.value = null;
    });

    expose({
      getInstance: (): FormController | null => instance.value,
    });

    return () =>
      h('div', {
        ref: hostRef,
        class: props.className,
        style: { width: '100%', ...(props.style ?? {}) },
      });
  },
});

/** @deprecated Use `Form` instead. */
export const PallattuFormView = Form;
