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
import { Ingest as IngestController, type IngestOptions } from '@pallattu/ingest';

/** Vue 3 component wrapping standalone `@pallattu/ingest`. */
export const Ingest = defineComponent({
  name: 'Ingest',
  props: {
    options: {
      type: Object as PropType<IngestOptions>,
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
    const instance = shallowRef<IngestController | null>(null);

    onMounted(() => {
      if (typeof document === 'undefined' || !hostRef.value) return;
      instance.value = new IngestController(hostRef.value, props.options);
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
      getInstance: (): IngestController | null => instance.value,
    });

    return () =>
      h('div', {
        ref: hostRef,
        class: props.className,
        style: { width: '100%', ...(props.style ?? {}) },
      });
  },
});

/** @deprecated Use `Ingest` instead. */
export const PallattuIngestView = Ingest;
