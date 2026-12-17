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
  PallattuCalendar,
  PallattuCombobox,
  PallattuCommand,
  PallattuDatePicker,
  PallattuDialog,
  PallattuKanban,
  PallattuMenu,
  PallattuSplitPane,
  PallattuStepper,
  PallattuTabs,
  PallattuTimeline,
  PallattuToastRegion,
  PallattuTree,
  type PallattuAccordionOptions,
  type PallattuCalendarOptions,
  type PallattuComboboxOptions,
  type PallattuCommandOptions,
  type PallattuDatePickerOptions,
  type PallattuDialogOptions,
  type PallattuKanbanOptions,
  type PallattuMenuOptions,
  type PallattuSplitPaneOptions,
  type PallattuStepperOptions,
  type PallattuTabsOptions,
  type PallattuTimelineOptions,
  type PallattuToastRegionOptions,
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
