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
import { Query as QueryController, type QueryOptions } from '@pallattu/query';

/** Vue 3 component wrapping standalone `@pallattu/query`. */
export const Query = defineComponent({
  name: 'Query',
  props: {
    options: {
      type: Object as PropType<QueryOptions>,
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
    const instance = shallowRef<QueryController | null>(null);

    onMounted(() => {
      if (typeof document === 'undefined' || !hostRef.value) return;
      instance.value = new QueryController(hostRef.value, props.options);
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
      getInstance: (): QueryController | null => instance.value,
    });

    return () =>
      h('div', {
        ref: hostRef,
        class: props.className,
        style: { width: '100%', ...(props.style ?? {}) },
      });
  },
});

/** @deprecated Use `Query` instead. */
export const PallattuQueryView = Query;
