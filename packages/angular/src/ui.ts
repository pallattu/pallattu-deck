import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  Input,
  NgZone,
  Optional,
  ViewChild,
  type AfterViewInit,
  type ElementRef,
  type OnChanges,
  type OnDestroy,
} from '@angular/core';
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

@Directive()
export abstract class BasePallattuUiComponent<
  TInstance extends UiLifecycleController<TOptions>,
  TOptions extends object,
> implements AfterViewInit, OnChanges, OnDestroy {
  @Input() options?: TOptions;
  @ViewChild('host', { static: true }) hostRef?: ElementRef<HTMLDivElement>;

  protected instance: TInstance | null = null;

  constructor(private readonly ngZone?: NgZone) {}

  protected abstract createController(host: HTMLElement, options: TOptions): TInstance;

  ngAfterViewInit(): void {
    this.mountOrUpdate();
  }

  ngOnChanges(): void {
    if (!this.hostRef?.nativeElement) return;
    if (this.instance && this.options) {
      const next = this.options;
      this.runOutside(() => this.instance?.update(next));
    } else if (!this.instance && this.options) {
      this.mountOrUpdate();
    }
  }

  ngOnDestroy(): void {
    this.instance?.destroy();
    this.instance = null;
  }

  getInstance(): TInstance | null {
    return this.instance;
  }

  private runOutside<T>(fn: () => T): T {
    return this.ngZone ? this.ngZone.runOutsideAngular(fn) : fn();
  }

  private mountOrUpdate(): void {
    if (typeof document === 'undefined' || !this.hostRef?.nativeElement || !this.options) {
      return;
    }
    const host = this.hostRef.nativeElement;
    const opts = this.options;
    this.runOutside(() => {
      if (!this.instance) {
        this.instance = this.createController(host, opts);
      } else {
        this.instance.update(opts);
      }
    });
  }
}

@Component({ selector: 'pallattu-tabs-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuTabsComponent extends BasePallattuUiComponent<PallattuTabs, PallattuTabsOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuTabsOptions): PallattuTabs { return new PallattuTabs(host, options); }
}

@Component({ selector: 'pallattu-accordion-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuAccordionComponent extends BasePallattuUiComponent<PallattuAccordion, PallattuAccordionOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuAccordionOptions): PallattuAccordion { return new PallattuAccordion(host, options); }
}

@Component({ selector: 'pallattu-stepper-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuStepperComponent extends BasePallattuUiComponent<PallattuStepper, PallattuStepperOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuStepperOptions): PallattuStepper { return new PallattuStepper(host, options); }
}

@Component({ selector: 'pallattu-dialog-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuDialogComponent extends BasePallattuUiComponent<PallattuDialog, PallattuDialogOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuDialogOptions): PallattuDialog { return new PallattuDialog(host, options); }
}

@Component({ selector: 'pallattu-menu-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuMenuComponent extends BasePallattuUiComponent<PallattuMenu, PallattuMenuOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuMenuOptions): PallattuMenu { return new PallattuMenu(host, options); }
}

@Component({ selector: 'pallattu-toast-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuToastComponent extends BasePallattuUiComponent<PallattuToastRegion, PallattuToastRegionOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuToastRegionOptions): PallattuToastRegion { return new PallattuToastRegion(host, options); }
}

@Component({ selector: 'pallattu-kanban-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuKanbanComponent extends BasePallattuUiComponent<PallattuKanban, PallattuKanbanOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuKanbanOptions): PallattuKanban { return new PallattuKanban(host, options); }
}

@Component({ selector: 'pallattu-calendar-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuCalendarComponent extends BasePallattuUiComponent<PallattuCalendar, PallattuCalendarOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuCalendarOptions): PallattuCalendar { return new PallattuCalendar(host, options); }
}

@Component({ selector: 'pallattu-timeline-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuTimelineComponent extends BasePallattuUiComponent<PallattuTimeline, PallattuTimelineOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuTimelineOptions): PallattuTimeline { return new PallattuTimeline(host, options); }
}

@Component({ selector: 'pallattu-command-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuCommandComponent extends BasePallattuUiComponent<PallattuCommand, PallattuCommandOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuCommandOptions): PallattuCommand { return new PallattuCommand(host, options); }
}

@Component({ selector: 'pallattu-split-pane-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuSplitPaneComponent extends BasePallattuUiComponent<PallattuSplitPane, PallattuSplitPaneOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuSplitPaneOptions): PallattuSplitPane { return new PallattuSplitPane(host, options); }
}

@Component({ selector: 'pallattu-date-picker-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuDatePickerComponent extends BasePallattuUiComponent<PallattuDatePicker, PallattuDatePickerOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuDatePickerOptions): PallattuDatePicker { return new PallattuDatePicker(host, options); }
}

@Component({ selector: 'pallattu-combobox-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuComboboxComponent extends BasePallattuUiComponent<PallattuCombobox, PallattuComboboxOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuComboboxOptions): PallattuCombobox { return new PallattuCombobox(host, options); }
}

@Component({ selector: 'pallattu-tree-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuTreeComponent extends BasePallattuUiComponent<PallattuTree, PallattuTreeOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuTreeOptions): PallattuTree { return new PallattuTree(host, options); }
}

@Component({ selector: 'pallattu-switch-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuSwitchComponent extends BasePallattuUiComponent<PallattuSwitch, PallattuSwitchOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuSwitchOptions): PallattuSwitch { return new PallattuSwitch(host, options); }
}

@Component({ selector: 'pallattu-code-snippet-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuCodeSnippetComponent extends BasePallattuUiComponent<PallattuCodeSnippet, PallattuCodeSnippetOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuCodeSnippetOptions): PallattuCodeSnippet { return new PallattuCodeSnippet(host, options); }
}

@Component({ selector: 'pallattu-popover-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuPopoverComponent extends BasePallattuUiComponent<PallattuPopover, PallattuPopoverOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuPopoverOptions): PallattuPopover { return new PallattuPopover(host, options); }
}

@Component({ selector: 'pallattu-tooltip-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuTooltipComponent extends BasePallattuUiComponent<PallattuTooltip, PallattuTooltipOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuTooltipOptions): PallattuTooltip { return new PallattuTooltip(host, options); }
}

@Component({ selector: 'pallattu-segmented-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuSegmentedComponent extends BasePallattuUiComponent<PallattuSegmented, PallattuSegmentedOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuSegmentedOptions): PallattuSegmented { return new PallattuSegmented(host, options); }
}

@Component({ selector: 'pallattu-chip-group-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuChipGroupComponent extends BasePallattuUiComponent<PallattuChipGroup, PallattuChipGroupOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuChipGroupOptions): PallattuChipGroup { return new PallattuChipGroup(host, options); }
}

@Component({ selector: 'pallattu-breadcrumbs-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuBreadcrumbsComponent extends BasePallattuUiComponent<PallattuBreadcrumbs, PallattuBreadcrumbsOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuBreadcrumbsOptions): PallattuBreadcrumbs { return new PallattuBreadcrumbs(host, options); }
}

@Component({ selector: 'pallattu-pagination-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuPaginationComponent extends BasePallattuUiComponent<PallattuPagination, PallattuPaginationOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuPaginationOptions): PallattuPagination { return new PallattuPagination(host, options); }
}

@Component({ selector: 'pallattu-slider-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuSliderComponent extends BasePallattuUiComponent<PallattuSlider, PallattuSliderOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuSliderOptions): PallattuSlider { return new PallattuSlider(host, options); }
}

@Component({ selector: 'pallattu-file-upload-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuFileUploadComponent extends BasePallattuUiComponent<PallattuFileUpload, PallattuFileUploadOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuFileUploadOptions): PallattuFileUpload { return new PallattuFileUpload(host, options); }
}

@Component({ selector: 'pallattu-app-shell-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PallattuAppShellComponent extends BasePallattuUiComponent<PallattuAppShell, PallattuAppShellOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PallattuAppShellOptions): PallattuAppShell { return new PallattuAppShell(host, options); }
}
