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
  PallattuAvatar,
  PallattuAvatarGroup,
  PallattuBadge,
  PallattuBanner,
  PallattuBreadcrumbs,
  PallattuCalendar,
  PallattuCallout,
  PallattuCard,
  PallattuCardGrid,
  PallattuCarousel,
  PallattuChipGroup,
  PallattuCodeSnippet,
  PallattuColorPicker,
  PallattuCombobox,
  PallattuCommand,
  PallattuContextMenu,
  PallattuDatePicker,
  PallattuDescriptionList,
  PallattuDialog,
  PallattuDivider,
  PallattuEmptyState,
  PallattuFileUpload,
  PallattuKanban,
  PallattuKbd,
  PallattuMenu,
  PallattuOtpInput,
  PallattuPagination,
  PallattuPopover,
  PallattuProgress,
  PallattuRating,
  PallattuSegmented,
  PallattuSkeleton,
  PallattuSlider,
  PallattuSplitPane,
  PallattuStatStrip,
  PallattuStepper,
  PallattuSwitch,
  PallattuTabs,
  PallattuTimeline,
  PallattuToastRegion,
  PallattuToolbar,
  PallattuTooltip,
  PallattuTransfer,
  PallattuTree,
  type PallattuAccordionOptions,
  type PallattuAppShellOptions,
  type PallattuAvatarGroupOptions,
  type PallattuAvatarOptions,
  type PallattuBadgeOptions,
  type PallattuBannerOptions,
  type PallattuBreadcrumbsOptions,
  type PallattuCalendarOptions,
  type PallattuCalloutOptions,
  type PallattuCardGridOptions,
  type PallattuCardOptions,
  type PallattuCarouselOptions,
  type PallattuChipGroupOptions,
  type PallattuCodeSnippetOptions,
  type PallattuColorPickerOptions,
  type PallattuComboboxOptions,
  type PallattuCommandOptions,
  type PallattuContextMenuOptions,
  type PallattuDatePickerOptions,
  type PallattuDescriptionListOptions,
  type PallattuDialogOptions,
  type PallattuDividerOptions,
  type PallattuEmptyStateOptions,
  type PallattuFileUploadOptions,
  type PallattuKanbanOptions,
  type PallattuKbdOptions,
  type PallattuMenuOptions,
  type PallattuOtpInputOptions,
  type PallattuPaginationOptions,
  type PallattuPopoverOptions,
  type PallattuProgressOptions,
  type PallattuRatingOptions,
  type PallattuSegmentedOptions,
  type PallattuSkeletonOptions,
  type PallattuSliderOptions,
  type PallattuSplitPaneOptions,
  type PallattuStatStripOptions,
  type PallattuStepperOptions,
  type PallattuSwitchOptions,
  type PallattuTabsOptions,
  type PallattuTimelineOptions,
  type PallattuToastRegionOptions,
  type PallattuToolbarOptions,
  type PallattuTooltipOptions,
  type PallattuTransferOptions,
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
export const PallattuBannerView = createVueUiView<PallattuBanner, PallattuBannerOptions>(PallattuBanner, 'PallattuBannerView');
export const PallattuCarouselView = createVueUiView<PallattuCarousel, PallattuCarouselOptions>(PallattuCarousel, 'PallattuCarouselView');
export const PallattuToolbarView = createVueUiView<PallattuToolbar, PallattuToolbarOptions>(PallattuToolbar, 'PallattuToolbarView');
export const PallattuContextMenuView = createVueUiView<PallattuContextMenu, PallattuContextMenuOptions>(PallattuContextMenu, 'PallattuContextMenuView');
export const PallattuRatingView = createVueUiView<PallattuRating, PallattuRatingOptions>(PallattuRating, 'PallattuRatingView');
export const PallattuOtpInputView = createVueUiView<PallattuOtpInput, PallattuOtpInputOptions>(PallattuOtpInput, 'PallattuOtpInputView');
export const PallattuColorPickerView = createVueUiView<PallattuColorPicker, PallattuColorPickerOptions>(PallattuColorPicker, 'PallattuColorPickerView');
export const PallattuTransferView = createVueUiView<PallattuTransfer, PallattuTransferOptions>(PallattuTransfer, 'PallattuTransferView');
export const PallattuBadgeView = createVueUiView<PallattuBadge, PallattuBadgeOptions>(PallattuBadge, 'PallattuBadgeView');
export const PallattuCalloutView = createVueUiView<PallattuCallout, PallattuCalloutOptions>(PallattuCallout, 'PallattuCalloutView');
export const PallattuStatStripView = createVueUiView<PallattuStatStrip, PallattuStatStripOptions>(PallattuStatStrip, 'PallattuStatStripView');
export const PallattuCardView = createVueUiView<PallattuCard, PallattuCardOptions>(PallattuCard, 'PallattuCardView');
export const PallattuCardGridView = createVueUiView<PallattuCardGrid, PallattuCardGridOptions>(PallattuCardGrid, 'PallattuCardGridView');
export const PallattuEmptyStateView = createVueUiView<PallattuEmptyState, PallattuEmptyStateOptions>(PallattuEmptyState, 'PallattuEmptyStateView');
export const PallattuSkeletonView = createVueUiView<PallattuSkeleton, PallattuSkeletonOptions>(PallattuSkeleton, 'PallattuSkeletonView');
export const PallattuProgressView = createVueUiView<PallattuProgress, PallattuProgressOptions>(PallattuProgress, 'PallattuProgressView');
export const PallattuAvatarView = createVueUiView<PallattuAvatar, PallattuAvatarOptions>(PallattuAvatar, 'PallattuAvatarView');
export const PallattuAvatarGroupView = createVueUiView<PallattuAvatarGroup, PallattuAvatarGroupOptions>(PallattuAvatarGroup, 'PallattuAvatarGroupView');
export const PallattuDescriptionListView = createVueUiView<PallattuDescriptionList, PallattuDescriptionListOptions>(PallattuDescriptionList, 'PallattuDescriptionListView');
export const PallattuKbdView = createVueUiView<PallattuKbd, PallattuKbdOptions>(PallattuKbd, 'PallattuKbdView');
export const PallattuDividerView = createVueUiView<PallattuDivider, PallattuDividerOptions>(PallattuDivider, 'PallattuDividerView');
