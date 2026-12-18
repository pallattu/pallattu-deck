import {
  createElement,
  forwardRef,
  useEffect,
  useRef,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type PropsWithoutRef,
  type RefAttributes,
} from 'react';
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
import { useInstanceRef } from './ref-utils.js';

export interface UiLifecycleController<TOptions> {
  update(nextOptions: Partial<TOptions>): void;
  destroy(): void;
}

export type ReactUiViewProps<TOptions> = TOptions & {
  className?: string;
  style?: CSSProperties;
};

export type ReactUiViewComponent<TInstance, TOptions> = ForwardRefExoticComponent<
  PropsWithoutRef<ReactUiViewProps<TOptions>> & RefAttributes<TInstance | null>
>;

function createReactUiView<
  TInstance extends UiLifecycleController<TOptions>,
  TOptions extends object,
>(
  ControllerCtor: new (container: HTMLElement, options: TOptions) => TInstance,
  displayName: string,
): ReactUiViewComponent<TInstance, TOptions> {
  const View = forwardRef<TInstance | null, ReactUiViewProps<TOptions>>(
    function UiControllerView(props, ref) {
      const { className, style, ...options } = props;
      const hostRef = useRef<HTMLDivElement | null>(null);
      const instanceRef = useRef<TInstance | null>(null);

      useEffect(() => {
        const host = hostRef.current;
        if (!host) return;
        const resolved = options as TOptions;
        if (!instanceRef.current) {
          instanceRef.current = new ControllerCtor(host, resolved);
        } else {
          instanceRef.current.update(resolved);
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
    },
  );
  View.displayName = displayName;
  return View;
}

export type PallattuTabsViewProps = ReactUiViewProps<PallattuTabsOptions>;
export type PallattuAccordionViewProps = ReactUiViewProps<PallattuAccordionOptions>;
export type PallattuStepperViewProps = ReactUiViewProps<PallattuStepperOptions>;
export type PallattuDialogViewProps = ReactUiViewProps<PallattuDialogOptions>;
export type PallattuMenuViewProps = ReactUiViewProps<PallattuMenuOptions>;
export type PallattuToastViewProps = ReactUiViewProps<PallattuToastRegionOptions>;
export type PallattuKanbanViewProps = ReactUiViewProps<PallattuKanbanOptions>;
export type PallattuCalendarViewProps = ReactUiViewProps<PallattuCalendarOptions>;
export type PallattuTimelineViewProps = ReactUiViewProps<PallattuTimelineOptions>;
export type PallattuCommandViewProps = ReactUiViewProps<PallattuCommandOptions>;
export type PallattuSplitPaneViewProps = ReactUiViewProps<PallattuSplitPaneOptions>;
export type PallattuDatePickerViewProps = ReactUiViewProps<PallattuDatePickerOptions>;
export type PallattuComboboxViewProps = ReactUiViewProps<PallattuComboboxOptions>;
export type PallattuTreeViewProps = ReactUiViewProps<PallattuTreeOptions>;
export type PallattuSwitchViewProps = ReactUiViewProps<PallattuSwitchOptions>;
export type PallattuCodeSnippetViewProps = ReactUiViewProps<PallattuCodeSnippetOptions>;
export type PallattuPopoverViewProps = ReactUiViewProps<PallattuPopoverOptions>;
export type PallattuTooltipViewProps = ReactUiViewProps<PallattuTooltipOptions>;
export type PallattuSegmentedViewProps = ReactUiViewProps<PallattuSegmentedOptions>;
export type PallattuChipGroupViewProps = ReactUiViewProps<PallattuChipGroupOptions>;
export type PallattuBreadcrumbsViewProps = ReactUiViewProps<PallattuBreadcrumbsOptions>;
export type PallattuPaginationViewProps = ReactUiViewProps<PallattuPaginationOptions>;
export type PallattuSliderViewProps = ReactUiViewProps<PallattuSliderOptions>;
export type PallattuFileUploadViewProps = ReactUiViewProps<PallattuFileUploadOptions>;
export type PallattuAppShellViewProps = ReactUiViewProps<PallattuAppShellOptions>;
export type PallattuBannerViewProps = ReactUiViewProps<PallattuBannerOptions>;
export type PallattuCarouselViewProps = ReactUiViewProps<PallattuCarouselOptions>;
export type PallattuToolbarViewProps = ReactUiViewProps<PallattuToolbarOptions>;
export type PallattuContextMenuViewProps = ReactUiViewProps<PallattuContextMenuOptions>;
export type PallattuRatingViewProps = ReactUiViewProps<PallattuRatingOptions>;
export type PallattuOtpInputViewProps = ReactUiViewProps<PallattuOtpInputOptions>;
export type PallattuColorPickerViewProps = ReactUiViewProps<PallattuColorPickerOptions>;
export type PallattuTransferViewProps = ReactUiViewProps<PallattuTransferOptions>;
export type PallattuBadgeViewProps = ReactUiViewProps<PallattuBadgeOptions>;
export type PallattuCalloutViewProps = ReactUiViewProps<PallattuCalloutOptions>;
export type PallattuStatStripViewProps = ReactUiViewProps<PallattuStatStripOptions>;
export type PallattuCardViewProps = ReactUiViewProps<PallattuCardOptions>;
export type PallattuCardGridViewProps = ReactUiViewProps<PallattuCardGridOptions>;
export type PallattuEmptyStateViewProps = ReactUiViewProps<PallattuEmptyStateOptions>;
export type PallattuSkeletonViewProps = ReactUiViewProps<PallattuSkeletonOptions>;
export type PallattuProgressViewProps = ReactUiViewProps<PallattuProgressOptions>;
export type PallattuAvatarViewProps = ReactUiViewProps<PallattuAvatarOptions>;
export type PallattuAvatarGroupViewProps = ReactUiViewProps<PallattuAvatarGroupOptions>;
export type PallattuDescriptionListViewProps = ReactUiViewProps<PallattuDescriptionListOptions>;
export type PallattuKbdViewProps = ReactUiViewProps<PallattuKbdOptions>;
export type PallattuDividerViewProps = ReactUiViewProps<PallattuDividerOptions>;

export const PallattuTabsView = createReactUiView<PallattuTabs, PallattuTabsOptions>(PallattuTabs, 'PallattuTabsView');
export const PallattuAccordionView = createReactUiView<PallattuAccordion, PallattuAccordionOptions>(PallattuAccordion, 'PallattuAccordionView');
export const PallattuStepperView = createReactUiView<PallattuStepper, PallattuStepperOptions>(PallattuStepper, 'PallattuStepperView');
export const PallattuDialogView = createReactUiView<PallattuDialog, PallattuDialogOptions>(PallattuDialog, 'PallattuDialogView');
export const PallattuMenuView = createReactUiView<PallattuMenu, PallattuMenuOptions>(PallattuMenu, 'PallattuMenuView');
export const PallattuToastView = createReactUiView<PallattuToastRegion, PallattuToastRegionOptions>(PallattuToastRegion, 'PallattuToastView');
export const PallattuKanbanView = createReactUiView<PallattuKanban, PallattuKanbanOptions>(PallattuKanban, 'PallattuKanbanView');
export const PallattuCalendarView = createReactUiView<PallattuCalendar, PallattuCalendarOptions>(PallattuCalendar, 'PallattuCalendarView');
export const PallattuTimelineView = createReactUiView<PallattuTimeline, PallattuTimelineOptions>(PallattuTimeline, 'PallattuTimelineView');
export const PallattuCommandView = createReactUiView<PallattuCommand, PallattuCommandOptions>(PallattuCommand, 'PallattuCommandView');
export const PallattuSplitPaneView = createReactUiView<PallattuSplitPane, PallattuSplitPaneOptions>(PallattuSplitPane, 'PallattuSplitPaneView');
export const PallattuDatePickerView = createReactUiView<PallattuDatePicker, PallattuDatePickerOptions>(PallattuDatePicker, 'PallattuDatePickerView');
export const PallattuComboboxView = createReactUiView<PallattuCombobox, PallattuComboboxOptions>(PallattuCombobox, 'PallattuComboboxView');
export const PallattuTreeView = createReactUiView<PallattuTree, PallattuTreeOptions>(PallattuTree, 'PallattuTreeView');
export const PallattuSwitchView = createReactUiView<PallattuSwitch, PallattuSwitchOptions>(PallattuSwitch, 'PallattuSwitchView');
export const PallattuCodeSnippetView = createReactUiView<PallattuCodeSnippet, PallattuCodeSnippetOptions>(PallattuCodeSnippet, 'PallattuCodeSnippetView');
export const PallattuPopoverView = createReactUiView<PallattuPopover, PallattuPopoverOptions>(PallattuPopover, 'PallattuPopoverView');
export const PallattuTooltipView = createReactUiView<PallattuTooltip, PallattuTooltipOptions>(PallattuTooltip, 'PallattuTooltipView');
export const PallattuSegmentedView = createReactUiView<PallattuSegmented, PallattuSegmentedOptions>(PallattuSegmented, 'PallattuSegmentedView');
export const PallattuChipGroupView = createReactUiView<PallattuChipGroup, PallattuChipGroupOptions>(PallattuChipGroup, 'PallattuChipGroupView');
export const PallattuBreadcrumbsView = createReactUiView<PallattuBreadcrumbs, PallattuBreadcrumbsOptions>(PallattuBreadcrumbs, 'PallattuBreadcrumbsView');
export const PallattuPaginationView = createReactUiView<PallattuPagination, PallattuPaginationOptions>(PallattuPagination, 'PallattuPaginationView');
export const PallattuSliderView = createReactUiView<PallattuSlider, PallattuSliderOptions>(PallattuSlider, 'PallattuSliderView');
export const PallattuFileUploadView = createReactUiView<PallattuFileUpload, PallattuFileUploadOptions>(PallattuFileUpload, 'PallattuFileUploadView');
export const PallattuAppShellView = createReactUiView<PallattuAppShell, PallattuAppShellOptions>(PallattuAppShell, 'PallattuAppShellView');
export const PallattuBannerView = createReactUiView<PallattuBanner, PallattuBannerOptions>(PallattuBanner, 'PallattuBannerView');
export const PallattuCarouselView = createReactUiView<PallattuCarousel, PallattuCarouselOptions>(PallattuCarousel, 'PallattuCarouselView');
export const PallattuToolbarView = createReactUiView<PallattuToolbar, PallattuToolbarOptions>(PallattuToolbar, 'PallattuToolbarView');
export const PallattuContextMenuView = createReactUiView<PallattuContextMenu, PallattuContextMenuOptions>(PallattuContextMenu, 'PallattuContextMenuView');
export const PallattuRatingView = createReactUiView<PallattuRating, PallattuRatingOptions>(PallattuRating, 'PallattuRatingView');
export const PallattuOtpInputView = createReactUiView<PallattuOtpInput, PallattuOtpInputOptions>(PallattuOtpInput, 'PallattuOtpInputView');
export const PallattuColorPickerView = createReactUiView<PallattuColorPicker, PallattuColorPickerOptions>(PallattuColorPicker, 'PallattuColorPickerView');
export const PallattuTransferView = createReactUiView<PallattuTransfer, PallattuTransferOptions>(PallattuTransfer, 'PallattuTransferView');
export const PallattuBadgeView = createReactUiView<PallattuBadge, PallattuBadgeOptions>(PallattuBadge, 'PallattuBadgeView');
export const PallattuCalloutView = createReactUiView<PallattuCallout, PallattuCalloutOptions>(PallattuCallout, 'PallattuCalloutView');
export const PallattuStatStripView = createReactUiView<PallattuStatStrip, PallattuStatStripOptions>(PallattuStatStrip, 'PallattuStatStripView');
export const PallattuCardView = createReactUiView<PallattuCard, PallattuCardOptions>(PallattuCard, 'PallattuCardView');
export const PallattuCardGridView = createReactUiView<PallattuCardGrid, PallattuCardGridOptions>(PallattuCardGrid, 'PallattuCardGridView');
export const PallattuEmptyStateView = createReactUiView<PallattuEmptyState, PallattuEmptyStateOptions>(PallattuEmptyState, 'PallattuEmptyStateView');
export const PallattuSkeletonView = createReactUiView<PallattuSkeleton, PallattuSkeletonOptions>(PallattuSkeleton, 'PallattuSkeletonView');
export const PallattuProgressView = createReactUiView<PallattuProgress, PallattuProgressOptions>(PallattuProgress, 'PallattuProgressView');
export const PallattuAvatarView = createReactUiView<PallattuAvatar, PallattuAvatarOptions>(PallattuAvatar, 'PallattuAvatarView');
export const PallattuAvatarGroupView = createReactUiView<PallattuAvatarGroup, PallattuAvatarGroupOptions>(PallattuAvatarGroup, 'PallattuAvatarGroupView');
export const PallattuDescriptionListView = createReactUiView<PallattuDescriptionList, PallattuDescriptionListOptions>(PallattuDescriptionList, 'PallattuDescriptionListView');
export const PallattuKbdView = createReactUiView<PallattuKbd, PallattuKbdOptions>(PallattuKbd, 'PallattuKbdView');
export const PallattuDividerView = createReactUiView<PallattuDivider, PallattuDividerOptions>(PallattuDivider, 'PallattuDividerView');
