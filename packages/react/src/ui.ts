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
