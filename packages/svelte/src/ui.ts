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
import { isBrowserDom, type InstanceCallback, type SvelteActionReturn } from './types.js';

export interface UiLifecycleController<TOptions> {
  update(nextOptions: Partial<TOptions>): void;
  destroy(): void;
}

export type SvelteUiActionParams<TInstance, TOptions> = TOptions & InstanceCallback<TInstance>;

function createSvelteUiAction<
  TInstance extends UiLifecycleController<TOptions>,
  TOptions extends object,
>(
  ControllerCtor: new (container: HTMLElement, options: TOptions) => TInstance,
) {
  return function uiAction(
    node: HTMLElement,
    params: SvelteUiActionParams<TInstance, TOptions>,
  ): SvelteActionReturn<SvelteUiActionParams<TInstance, TOptions>> {
    if (!isBrowserDom()) {
      return {};
    }

    let { onInstance, ...initialOptions } = params;
    const instance = new ControllerCtor(node, initialOptions as TOptions);
    onInstance?.(instance);

    return {
      update(nextParams) {
        const { onInstance: nextOnInstance, ...nextOptions } = nextParams;
        if (nextOnInstance && nextOnInstance !== onInstance) {
          onInstance = nextOnInstance;
          onInstance(instance);
        }
        instance.update(nextOptions as Partial<TOptions>);
      },
      destroy() {
        instance.destroy();
        onInstance?.(null);
      },
    };
  };
}

export type PallattuTabsActionParams = SvelteUiActionParams<PallattuTabs, PallattuTabsOptions>;
export type PallattuAccordionActionParams = SvelteUiActionParams<PallattuAccordion, PallattuAccordionOptions>;
export type PallattuStepperActionParams = SvelteUiActionParams<PallattuStepper, PallattuStepperOptions>;
export type PallattuDialogActionParams = SvelteUiActionParams<PallattuDialog, PallattuDialogOptions>;
export type PallattuMenuActionParams = SvelteUiActionParams<PallattuMenu, PallattuMenuOptions>;
export type PallattuToastActionParams = SvelteUiActionParams<PallattuToastRegion, PallattuToastRegionOptions>;
export type PallattuKanbanActionParams = SvelteUiActionParams<PallattuKanban, PallattuKanbanOptions>;
export type PallattuCalendarActionParams = SvelteUiActionParams<PallattuCalendar, PallattuCalendarOptions>;
export type PallattuTimelineActionParams = SvelteUiActionParams<PallattuTimeline, PallattuTimelineOptions>;
export type PallattuCommandActionParams = SvelteUiActionParams<PallattuCommand, PallattuCommandOptions>;
export type PallattuSplitPaneActionParams = SvelteUiActionParams<PallattuSplitPane, PallattuSplitPaneOptions>;
export type PallattuDatePickerActionParams = SvelteUiActionParams<PallattuDatePicker, PallattuDatePickerOptions>;
export type PallattuComboboxActionParams = SvelteUiActionParams<PallattuCombobox, PallattuComboboxOptions>;
export type PallattuTreeActionParams = SvelteUiActionParams<PallattuTree, PallattuTreeOptions>;
export type PallattuSwitchActionParams = SvelteUiActionParams<PallattuSwitch, PallattuSwitchOptions>;
export type PallattuCodeSnippetActionParams = SvelteUiActionParams<PallattuCodeSnippet, PallattuCodeSnippetOptions>;
export type PallattuPopoverActionParams = SvelteUiActionParams<PallattuPopover, PallattuPopoverOptions>;
export type PallattuTooltipActionParams = SvelteUiActionParams<PallattuTooltip, PallattuTooltipOptions>;
export type PallattuSegmentedActionParams = SvelteUiActionParams<PallattuSegmented, PallattuSegmentedOptions>;
export type PallattuChipGroupActionParams = SvelteUiActionParams<PallattuChipGroup, PallattuChipGroupOptions>;
export type PallattuBreadcrumbsActionParams = SvelteUiActionParams<PallattuBreadcrumbs, PallattuBreadcrumbsOptions>;
export type PallattuPaginationActionParams = SvelteUiActionParams<PallattuPagination, PallattuPaginationOptions>;
export type PallattuSliderActionParams = SvelteUiActionParams<PallattuSlider, PallattuSliderOptions>;
export type PallattuFileUploadActionParams = SvelteUiActionParams<PallattuFileUpload, PallattuFileUploadOptions>;
export type PallattuAppShellActionParams = SvelteUiActionParams<PallattuAppShell, PallattuAppShellOptions>;
export type PallattuBannerActionParams = SvelteUiActionParams<PallattuBanner, PallattuBannerOptions>;
export type PallattuCarouselActionParams = SvelteUiActionParams<PallattuCarousel, PallattuCarouselOptions>;
export type PallattuToolbarActionParams = SvelteUiActionParams<PallattuToolbar, PallattuToolbarOptions>;
export type PallattuContextMenuActionParams = SvelteUiActionParams<PallattuContextMenu, PallattuContextMenuOptions>;
export type PallattuRatingActionParams = SvelteUiActionParams<PallattuRating, PallattuRatingOptions>;
export type PallattuOtpInputActionParams = SvelteUiActionParams<PallattuOtpInput, PallattuOtpInputOptions>;
export type PallattuColorPickerActionParams = SvelteUiActionParams<PallattuColorPicker, PallattuColorPickerOptions>;
export type PallattuTransferActionParams = SvelteUiActionParams<PallattuTransfer, PallattuTransferOptions>;
export type PallattuBadgeActionParams = SvelteUiActionParams<PallattuBadge, PallattuBadgeOptions>;
export type PallattuCalloutActionParams = SvelteUiActionParams<PallattuCallout, PallattuCalloutOptions>;
export type PallattuStatStripActionParams = SvelteUiActionParams<PallattuStatStrip, PallattuStatStripOptions>;
export type PallattuCardActionParams = SvelteUiActionParams<PallattuCard, PallattuCardOptions>;
export type PallattuCardGridActionParams = SvelteUiActionParams<PallattuCardGrid, PallattuCardGridOptions>;
export type PallattuEmptyStateActionParams = SvelteUiActionParams<PallattuEmptyState, PallattuEmptyStateOptions>;
export type PallattuSkeletonActionParams = SvelteUiActionParams<PallattuSkeleton, PallattuSkeletonOptions>;
export type PallattuProgressActionParams = SvelteUiActionParams<PallattuProgress, PallattuProgressOptions>;
export type PallattuAvatarActionParams = SvelteUiActionParams<PallattuAvatar, PallattuAvatarOptions>;
export type PallattuAvatarGroupActionParams = SvelteUiActionParams<PallattuAvatarGroup, PallattuAvatarGroupOptions>;
export type PallattuDescriptionListActionParams = SvelteUiActionParams<PallattuDescriptionList, PallattuDescriptionListOptions>;
export type PallattuKbdActionParams = SvelteUiActionParams<PallattuKbd, PallattuKbdOptions>;
export type PallattuDividerActionParams = SvelteUiActionParams<PallattuDivider, PallattuDividerOptions>;

export const pallattuTabs = createSvelteUiAction<PallattuTabs, PallattuTabsOptions>(PallattuTabs);
export const pallattuAccordion = createSvelteUiAction<PallattuAccordion, PallattuAccordionOptions>(PallattuAccordion);
export const pallattuStepper = createSvelteUiAction<PallattuStepper, PallattuStepperOptions>(PallattuStepper);
export const pallattuDialog = createSvelteUiAction<PallattuDialog, PallattuDialogOptions>(PallattuDialog);
export const pallattuMenu = createSvelteUiAction<PallattuMenu, PallattuMenuOptions>(PallattuMenu);
export const pallattuToast = createSvelteUiAction<PallattuToastRegion, PallattuToastRegionOptions>(PallattuToastRegion);
export const pallattuKanban = createSvelteUiAction<PallattuKanban, PallattuKanbanOptions>(PallattuKanban);
export const pallattuCalendar = createSvelteUiAction<PallattuCalendar, PallattuCalendarOptions>(PallattuCalendar);
export const pallattuTimeline = createSvelteUiAction<PallattuTimeline, PallattuTimelineOptions>(PallattuTimeline);
export const pallattuCommand = createSvelteUiAction<PallattuCommand, PallattuCommandOptions>(PallattuCommand);
export const pallattuSplitPane = createSvelteUiAction<PallattuSplitPane, PallattuSplitPaneOptions>(PallattuSplitPane);
export const pallattuDatePicker = createSvelteUiAction<PallattuDatePicker, PallattuDatePickerOptions>(PallattuDatePicker);
export const pallattuCombobox = createSvelteUiAction<PallattuCombobox, PallattuComboboxOptions>(PallattuCombobox);
export const pallattuTree = createSvelteUiAction<PallattuTree, PallattuTreeOptions>(PallattuTree);
export const pallattuSwitch = createSvelteUiAction<PallattuSwitch, PallattuSwitchOptions>(PallattuSwitch);
export const pallattuCodeSnippet = createSvelteUiAction<PallattuCodeSnippet, PallattuCodeSnippetOptions>(PallattuCodeSnippet);
export const pallattuPopover = createSvelteUiAction<PallattuPopover, PallattuPopoverOptions>(PallattuPopover);
export const pallattuTooltip = createSvelteUiAction<PallattuTooltip, PallattuTooltipOptions>(PallattuTooltip);
export const pallattuSegmented = createSvelteUiAction<PallattuSegmented, PallattuSegmentedOptions>(PallattuSegmented);
export const pallattuChipGroup = createSvelteUiAction<PallattuChipGroup, PallattuChipGroupOptions>(PallattuChipGroup);
export const pallattuBreadcrumbs = createSvelteUiAction<PallattuBreadcrumbs, PallattuBreadcrumbsOptions>(PallattuBreadcrumbs);
export const pallattuPagination = createSvelteUiAction<PallattuPagination, PallattuPaginationOptions>(PallattuPagination);
export const pallattuSlider = createSvelteUiAction<PallattuSlider, PallattuSliderOptions>(PallattuSlider);
export const pallattuFileUpload = createSvelteUiAction<PallattuFileUpload, PallattuFileUploadOptions>(PallattuFileUpload);
export const pallattuAppShell = createSvelteUiAction<PallattuAppShell, PallattuAppShellOptions>(PallattuAppShell);
export const pallattuBanner = createSvelteUiAction<PallattuBanner, PallattuBannerOptions>(PallattuBanner);
export const pallattuCarousel = createSvelteUiAction<PallattuCarousel, PallattuCarouselOptions>(PallattuCarousel);
export const pallattuToolbar = createSvelteUiAction<PallattuToolbar, PallattuToolbarOptions>(PallattuToolbar);
export const pallattuContextMenu = createSvelteUiAction<PallattuContextMenu, PallattuContextMenuOptions>(PallattuContextMenu);
export const pallattuRating = createSvelteUiAction<PallattuRating, PallattuRatingOptions>(PallattuRating);
export const pallattuOtpInput = createSvelteUiAction<PallattuOtpInput, PallattuOtpInputOptions>(PallattuOtpInput);
export const pallattuColorPicker = createSvelteUiAction<PallattuColorPicker, PallattuColorPickerOptions>(PallattuColorPicker);
export const pallattuTransfer = createSvelteUiAction<PallattuTransfer, PallattuTransferOptions>(PallattuTransfer);
export const pallattuBadge = createSvelteUiAction<PallattuBadge, PallattuBadgeOptions>(PallattuBadge);
export const pallattuCallout = createSvelteUiAction<PallattuCallout, PallattuCalloutOptions>(PallattuCallout);
export const pallattuStatStrip = createSvelteUiAction<PallattuStatStrip, PallattuStatStripOptions>(PallattuStatStrip);
export const pallattuCard = createSvelteUiAction<PallattuCard, PallattuCardOptions>(PallattuCard);
export const pallattuCardGrid = createSvelteUiAction<PallattuCardGrid, PallattuCardGridOptions>(PallattuCardGrid);
export const pallattuEmptyState = createSvelteUiAction<PallattuEmptyState, PallattuEmptyStateOptions>(PallattuEmptyState);
export const pallattuSkeleton = createSvelteUiAction<PallattuSkeleton, PallattuSkeletonOptions>(PallattuSkeleton);
export const pallattuProgress = createSvelteUiAction<PallattuProgress, PallattuProgressOptions>(PallattuProgress);
export const pallattuAvatar = createSvelteUiAction<PallattuAvatar, PallattuAvatarOptions>(PallattuAvatar);
export const pallattuAvatarGroup = createSvelteUiAction<PallattuAvatarGroup, PallattuAvatarGroupOptions>(PallattuAvatarGroup);
export const pallattuDescriptionList = createSvelteUiAction<PallattuDescriptionList, PallattuDescriptionListOptions>(PallattuDescriptionList);
export const pallattuKbd = createSvelteUiAction<PallattuKbd, PallattuKbdOptions>(PallattuKbd);
export const pallattuDivider = createSvelteUiAction<PallattuDivider, PallattuDividerOptions>(PallattuDivider);
