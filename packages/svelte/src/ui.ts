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
