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
import {
  PallattuAccordion,
  PallattuAppShell,
  PallattuBreadcrumbs,
  PallattuCalendar,
  PallattuChipGroup,
  PallattuCodeSnippet,
  PallattuCombobox,
  PallattuCommand,
  PallattuDatePicker,
  PallattuDialog,
  PallattuFileUpload,
  PallattuKanban,
  PallattuMenu,
  PallattuPagination,
  PallattuPopover,
  PallattuSegmented,
  PallattuSlider,
  PallattuSplitPane,
  PallattuStepper,
  PallattuSwitch,
  PallattuTabs,
  PallattuTimeline,
  PallattuToastRegion,
  PallattuTooltip,
  PallattuTree,
  type PallattuAccordionOptions,
  type PallattuAppShellOptions,
  type PallattuBreadcrumbsOptions,
  type PallattuCalendarOptions,
  type PallattuChipGroupOptions,
  type PallattuCodeSnippetOptions,
  type PallattuComboboxOptions,
  type PallattuCommandOptions,
  type PallattuDatePickerOptions,
  type PallattuDialogOptions,
  type PallattuFileUploadOptions,
  type PallattuKanbanOptions,
  type PallattuMenuOptions,
  type PallattuPaginationOptions,
  type PallattuPopoverOptions,
  type PallattuSegmentedOptions,
  type PallattuSliderOptions,
  type PallattuSplitPaneOptions,
  type PallattuStepperOptions,
  type PallattuSwitchOptions,
  type PallattuTabsOptions,
  type PallattuTimelineOptions,
  type PallattuToastRegionOptions,
  type PallattuTooltipOptions,
  type PallattuTreeOptions,
} from '@pallattu/ui';

export interface UiLifecycleController<TOptions> {
  update(nextOptions: Partial<TOptions>): void;
  destroy(): void;
}

function createVueUiView<
  TInstance extends UiLifecycleController<TOptions>,
  TOptions extends object,
>(
  ControllerCtor: new (container: HTMLElement, options: TOptions) => TInstance,
  name: string,
) {
  return defineComponent({
    name,
    props: {
      options: {
        type: Object as PropType<TOptions>,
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
      const instance = shallowRef<TInstance | null>(null);

      onMounted(() => {
        if (typeof document === 'undefined' || !hostRef.value) return;
        instance.value = new ControllerCtor(hostRef.value, props.options as TOptions);
      });

      watch(
        () => props.options,
        (next) => {
          instance.value?.update(next as Partial<TOptions>);
        },
        { deep: true },
      );

      onBeforeUnmount(() => {
        instance.value?.destroy();
        instance.value = null;
      });

      expose({
        getInstance: (): TInstance | null => instance.value,
      });

      return () =>
        h('div', {
          ref: hostRef,
          class: props.className,
          style: { width: '100%', ...(props.style ?? {}) },
        });
    },
  });
}

export const PallattuTabsView = createVueUiView<PallattuTabs, PallattuTabsOptions>(PallattuTabs, 'PallattuTabsView');
export const PallattuAccordionView = createVueUiView<PallattuAccordion, PallattuAccordionOptions>(PallattuAccordion, 'PallattuAccordionView');
export const PallattuStepperView = createVueUiView<PallattuStepper, PallattuStepperOptions>(PallattuStepper, 'PallattuStepperView');
export const PallattuDialogView = createVueUiView<PallattuDialog, PallattuDialogOptions>(PallattuDialog, 'PallattuDialogView');
export const PallattuMenuView = createVueUiView<PallattuMenu, PallattuMenuOptions>(PallattuMenu, 'PallattuMenuView');
export const PallattuToastView = createVueUiView<PallattuToastRegion, PallattuToastRegionOptions>(PallattuToastRegion, 'PallattuToastView');
export const PallattuKanbanView = createVueUiView<PallattuKanban, PallattuKanbanOptions>(PallattuKanban, 'PallattuKanbanView');
export const PallattuCalendarView = createVueUiView<PallattuCalendar, PallattuCalendarOptions>(PallattuCalendar, 'PallattuCalendarView');
export const PallattuTimelineView = createVueUiView<PallattuTimeline, PallattuTimelineOptions>(PallattuTimeline, 'PallattuTimelineView');
export const PallattuCommandView = createVueUiView<PallattuCommand, PallattuCommandOptions>(PallattuCommand, 'PallattuCommandView');
export const PallattuSplitPaneView = createVueUiView<PallattuSplitPane, PallattuSplitPaneOptions>(PallattuSplitPane, 'PallattuSplitPaneView');
export const PallattuDatePickerView = createVueUiView<PallattuDatePicker, PallattuDatePickerOptions>(PallattuDatePicker, 'PallattuDatePickerView');
export const PallattuComboboxView = createVueUiView<PallattuCombobox, PallattuComboboxOptions>(PallattuCombobox, 'PallattuComboboxView');
export const PallattuTreeView = createVueUiView<PallattuTree, PallattuTreeOptions>(PallattuTree, 'PallattuTreeView');
export const PallattuSwitchView = createVueUiView<PallattuSwitch, PallattuSwitchOptions>(PallattuSwitch, 'PallattuSwitchView');
export const PallattuCodeSnippetView = createVueUiView<PallattuCodeSnippet, PallattuCodeSnippetOptions>(PallattuCodeSnippet, 'PallattuCodeSnippetView');
export const PallattuPopoverView = createVueUiView<PallattuPopover, PallattuPopoverOptions>(PallattuPopover, 'PallattuPopoverView');
export const PallattuTooltipView = createVueUiView<PallattuTooltip, PallattuTooltipOptions>(PallattuTooltip, 'PallattuTooltipView');
export const PallattuSegmentedView = createVueUiView<PallattuSegmented, PallattuSegmentedOptions>(PallattuSegmented, 'PallattuSegmentedView');
export const PallattuChipGroupView = createVueUiView<PallattuChipGroup, PallattuChipGroupOptions>(PallattuChipGroup, 'PallattuChipGroupView');
export const PallattuBreadcrumbsView = createVueUiView<PallattuBreadcrumbs, PallattuBreadcrumbsOptions>(PallattuBreadcrumbs, 'PallattuBreadcrumbsView');
export const PallattuPaginationView = createVueUiView<PallattuPagination, PallattuPaginationOptions>(PallattuPagination, 'PallattuPaginationView');
export const PallattuSliderView = createVueUiView<PallattuSlider, PallattuSliderOptions>(PallattuSlider, 'PallattuSliderView');
export const PallattuFileUploadView = createVueUiView<PallattuFileUpload, PallattuFileUploadOptions>(PallattuFileUpload, 'PallattuFileUploadView');
export const PallattuAppShellView = createVueUiView<PallattuAppShell, PallattuAppShellOptions>(PallattuAppShell, 'PallattuAppShellView');
