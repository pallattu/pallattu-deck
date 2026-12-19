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
import { Flow as FlowController, type FlowOptions } from '@pallattu/flow';

function normalizeFlowUpdateOptions(options: FlowOptions): Partial<FlowOptions> {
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

/** Vue 3 component wrapping standalone `@pallattu/flow`. */
export const Flow = defineComponent({
  name: 'Flow',
  props: {
    options: {
      type: Object as PropType<FlowOptions>,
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
    const instance = shallowRef<FlowController | null>(null);

    onMounted(() => {
      if (typeof document === 'undefined' || !hostRef.value) return;
      instance.value = new FlowController(hostRef.value, props.options);
    });

    watch(
      () => props.options,
      (next) => {
        instance.value?.update(normalizeFlowUpdateOptions(next));
      },
      { deep: true }
    );

    onBeforeUnmount(() => {
      instance.value?.destroy();
      instance.value = null;
    });

    expose({
      getInstance: (): FlowController | null => instance.value,
    });

    return () =>
      h('div', {
        ref: hostRef,
        class: props.className,
        style: { width: '100%', ...(props.style ?? {}) },
      });
  },
});

/** @deprecated Use `Flow` instead. */
export const PallattuFlowView = Flow;
