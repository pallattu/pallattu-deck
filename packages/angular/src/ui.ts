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
  Accordion,
  AppShell,
  Avatar,
  AvatarGroup,
  Badge,
  Banner,
  Breadcrumbs,
  Calendar,
  Callout,
  Card,
  CardGrid,
  Carousel,
  ChipGroup,
  CodeSnippet,
  ColorPicker,
  Combobox,
  Command,
  ContextMenu,
  DatePicker,
  DescriptionList,
  Dialog,
  Divider,
  EmptyState,
  FileUpload,
  Kanban,
  Kbd,
  Menu,
  OtpInput,
  Pagination,
  Popover,
  Progress,
  Rating,
  Segmented,
  Skeleton,
  Slider,
  SplitPane,
  StatStrip,
  Stepper,
  Switch,
  Tabs,
  Timeline,
  ToastRegion,
  Toolbar,
  Tooltip,
  Transfer,
  Tree,
  type AccordionOptions,
  type AppShellOptions,
  type AvatarGroupOptions,
  type AvatarOptions,
  type BadgeOptions,
  type BannerOptions,
  type BreadcrumbsOptions,
  type CalendarOptions,
  type CalloutOptions,
  type CardGridOptions,
  type CardOptions,
  type CarouselOptions,
  type ChipGroupOptions,
  type CodeSnippetOptions,
  type ColorPickerOptions,
  type ComboboxOptions,
  type CommandOptions,
  type ContextMenuOptions,
  type DatePickerOptions,
  type DescriptionListOptions,
  type DialogOptions,
  type DividerOptions,
  type EmptyStateOptions,
  type FileUploadOptions,
  type KanbanOptions,
  type KbdOptions,
  type MenuOptions,
  type OtpInputOptions,
  type PaginationOptions,
  type PopoverOptions,
  type ProgressOptions,
  type RatingOptions,
  type SegmentedOptions,
  type SkeletonOptions,
  type SliderOptions,
  type SplitPaneOptions,
  type StatStripOptions,
  type StepperOptions,
  type SwitchOptions,
  type TabsOptions,
  type TimelineOptions,
  type ToastRegionOptions,
  type ToolbarOptions,
  type TooltipOptions,
  type TransferOptions,
  type TreeOptions,
} from '@pallattu/ui';

export interface UiLifecycleController<TOptions> {
  update(nextOptions: Partial<TOptions>): void;
  destroy(): void;
}

@Directive()
export abstract class BaseUiComponent<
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
export class TabsComponent extends BaseUiComponent<Tabs, TabsOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: TabsOptions): Tabs { return new Tabs(host, options); }
}

@Component({ selector: 'pallattu-accordion-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class AccordionComponent extends BaseUiComponent<Accordion, AccordionOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: AccordionOptions): Accordion { return new Accordion(host, options); }
}

@Component({ selector: 'pallattu-stepper-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class StepperComponent extends BaseUiComponent<Stepper, StepperOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: StepperOptions): Stepper { return new Stepper(host, options); }
}

@Component({ selector: 'pallattu-dialog-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class DialogComponent extends BaseUiComponent<Dialog, DialogOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: DialogOptions): Dialog { return new Dialog(host, options); }
}

@Component({ selector: 'pallattu-menu-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class MenuComponent extends BaseUiComponent<Menu, MenuOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: MenuOptions): Menu { return new Menu(host, options); }
}

@Component({ selector: 'pallattu-toast-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ToastComponent extends BaseUiComponent<ToastRegion, ToastRegionOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ToastRegionOptions): ToastRegion { return new ToastRegion(host, options); }
}

@Component({ selector: 'pallattu-kanban-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class KanbanComponent extends BaseUiComponent<Kanban, KanbanOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: KanbanOptions): Kanban { return new Kanban(host, options); }
}

@Component({ selector: 'pallattu-calendar-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CalendarComponent extends BaseUiComponent<Calendar, CalendarOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CalendarOptions): Calendar { return new Calendar(host, options); }
}

@Component({ selector: 'pallattu-timeline-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class TimelineComponent extends BaseUiComponent<Timeline, TimelineOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: TimelineOptions): Timeline { return new Timeline(host, options); }
}

@Component({ selector: 'pallattu-command-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CommandComponent extends BaseUiComponent<Command, CommandOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CommandOptions): Command { return new Command(host, options); }
}

@Component({ selector: 'pallattu-split-pane-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class SplitPaneComponent extends BaseUiComponent<SplitPane, SplitPaneOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: SplitPaneOptions): SplitPane { return new SplitPane(host, options); }
}

@Component({ selector: 'pallattu-date-picker-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class DatePickerComponent extends BaseUiComponent<DatePicker, DatePickerOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: DatePickerOptions): DatePicker { return new DatePicker(host, options); }
}

@Component({ selector: 'pallattu-combobox-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ComboboxComponent extends BaseUiComponent<Combobox, ComboboxOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ComboboxOptions): Combobox { return new Combobox(host, options); }
}

@Component({ selector: 'pallattu-tree-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class TreeComponent extends BaseUiComponent<Tree, TreeOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: TreeOptions): Tree { return new Tree(host, options); }
}

@Component({ selector: 'pallattu-switch-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class SwitchComponent extends BaseUiComponent<Switch, SwitchOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: SwitchOptions): Switch { return new Switch(host, options); }
}

@Component({ selector: 'pallattu-code-snippet-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CodeSnippetComponent extends BaseUiComponent<CodeSnippet, CodeSnippetOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CodeSnippetOptions): CodeSnippet { return new CodeSnippet(host, options); }
}

@Component({ selector: 'pallattu-popover-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PopoverComponent extends BaseUiComponent<Popover, PopoverOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PopoverOptions): Popover { return new Popover(host, options); }
}

@Component({ selector: 'pallattu-tooltip-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class TooltipComponent extends BaseUiComponent<Tooltip, TooltipOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: TooltipOptions): Tooltip { return new Tooltip(host, options); }
}

@Component({ selector: 'pallattu-segmented-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class SegmentedComponent extends BaseUiComponent<Segmented, SegmentedOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: SegmentedOptions): Segmented { return new Segmented(host, options); }
}

@Component({ selector: 'pallattu-chip-group-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ChipGroupComponent extends BaseUiComponent<ChipGroup, ChipGroupOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ChipGroupOptions): ChipGroup { return new ChipGroup(host, options); }
}

@Component({ selector: 'pallattu-breadcrumbs-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class BreadcrumbsComponent extends BaseUiComponent<Breadcrumbs, BreadcrumbsOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: BreadcrumbsOptions): Breadcrumbs { return new Breadcrumbs(host, options); }
}

@Component({ selector: 'pallattu-pagination-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class PaginationComponent extends BaseUiComponent<Pagination, PaginationOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: PaginationOptions): Pagination { return new Pagination(host, options); }
}

@Component({ selector: 'pallattu-slider-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class SliderComponent extends BaseUiComponent<Slider, SliderOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: SliderOptions): Slider { return new Slider(host, options); }
}

@Component({ selector: 'pallattu-file-upload-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class FileUploadComponent extends BaseUiComponent<FileUpload, FileUploadOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: FileUploadOptions): FileUpload { return new FileUpload(host, options); }
}

@Component({ selector: 'pallattu-app-shell-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class AppShellComponent extends BaseUiComponent<AppShell, AppShellOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: AppShellOptions): AppShell { return new AppShell(host, options); }
}

@Component({ selector: 'pallattu-banner-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class BannerComponent extends BaseUiComponent<Banner, BannerOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: BannerOptions): Banner { return new Banner(host, options); }
}

@Component({ selector: 'pallattu-carousel-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CarouselComponent extends BaseUiComponent<Carousel, CarouselOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CarouselOptions): Carousel { return new Carousel(host, options); }
}

@Component({ selector: 'pallattu-toolbar-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ToolbarComponent extends BaseUiComponent<Toolbar, ToolbarOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ToolbarOptions): Toolbar { return new Toolbar(host, options); }
}

@Component({ selector: 'pallattu-context-menu-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ContextMenuComponent extends BaseUiComponent<ContextMenu, ContextMenuOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ContextMenuOptions): ContextMenu { return new ContextMenu(host, options); }
}

@Component({ selector: 'pallattu-rating-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class RatingComponent extends BaseUiComponent<Rating, RatingOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: RatingOptions): Rating { return new Rating(host, options); }
}

@Component({ selector: 'pallattu-otp-input-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class OtpInputComponent extends BaseUiComponent<OtpInput, OtpInputOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: OtpInputOptions): OtpInput { return new OtpInput(host, options); }
}

@Component({ selector: 'pallattu-color-picker-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ColorPickerComponent extends BaseUiComponent<ColorPicker, ColorPickerOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ColorPickerOptions): ColorPicker { return new ColorPicker(host, options); }
}

@Component({ selector: 'pallattu-transfer-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class TransferComponent extends BaseUiComponent<Transfer, TransferOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: TransferOptions): Transfer { return new Transfer(host, options); }
}

@Component({ selector: 'pallattu-badge-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class BadgeComponent extends BaseUiComponent<Badge, BadgeOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: BadgeOptions): Badge { return new Badge(host, options); }
}

@Component({ selector: 'pallattu-callout-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CalloutComponent extends BaseUiComponent<Callout, CalloutOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CalloutOptions): Callout { return new Callout(host, options); }
}

@Component({ selector: 'pallattu-stat-strip-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class StatStripComponent extends BaseUiComponent<StatStrip, StatStripOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: StatStripOptions): StatStrip { return new StatStrip(host, options); }
}

@Component({ selector: 'pallattu-card-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CardComponent extends BaseUiComponent<Card, CardOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CardOptions): Card { return new Card(host, options); }
}

@Component({ selector: 'pallattu-card-grid-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class CardGridComponent extends BaseUiComponent<CardGrid, CardGridOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: CardGridOptions): CardGrid { return new CardGrid(host, options); }
}

@Component({ selector: 'pallattu-empty-state-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class EmptyStateComponent extends BaseUiComponent<EmptyState, EmptyStateOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: EmptyStateOptions): EmptyState { return new EmptyState(host, options); }
}

@Component({ selector: 'pallattu-skeleton-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class SkeletonComponent extends BaseUiComponent<Skeleton, SkeletonOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: SkeletonOptions): Skeleton { return new Skeleton(host, options); }
}

@Component({ selector: 'pallattu-progress-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class ProgressComponent extends BaseUiComponent<Progress, ProgressOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: ProgressOptions): Progress { return new Progress(host, options); }
}

@Component({ selector: 'pallattu-avatar-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class AvatarComponent extends BaseUiComponent<Avatar, AvatarOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: AvatarOptions): Avatar { return new Avatar(host, options); }
}

@Component({ selector: 'pallattu-avatar-group-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class AvatarGroupComponent extends BaseUiComponent<AvatarGroup, AvatarGroupOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: AvatarGroupOptions): AvatarGroup { return new AvatarGroup(host, options); }
}

@Component({ selector: 'pallattu-description-list-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class DescriptionListComponent extends BaseUiComponent<DescriptionList, DescriptionListOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: DescriptionListOptions): DescriptionList { return new DescriptionList(host, options); }
}

@Component({ selector: 'pallattu-kbd-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class KbdComponent extends BaseUiComponent<Kbd, KbdOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: KbdOptions): Kbd { return new Kbd(host, options); }
}

@Component({ selector: 'pallattu-divider-view', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<div #host style="width:100%"></div>' })
export class DividerComponent extends BaseUiComponent<Divider, DividerOptions> {
  constructor(@Optional() ngZone?: NgZone) { super(ngZone); }
  protected createController(host: HTMLElement, options: DividerOptions): Divider { return new Divider(host, options); }
}

/** @deprecated Use `BaseUiComponent` instead. */
export { BaseUiComponent as BasePallattuUiComponent };
/** @deprecated Use `TabsComponent` instead. */
export { TabsComponent as PallattuTabsComponent };
/** @deprecated Use `AccordionComponent` instead. */
export { AccordionComponent as PallattuAccordionComponent };
/** @deprecated Use `StepperComponent` instead. */
export { StepperComponent as PallattuStepperComponent };
/** @deprecated Use `DialogComponent` instead. */
export { DialogComponent as PallattuDialogComponent };
/** @deprecated Use `MenuComponent` instead. */
export { MenuComponent as PallattuMenuComponent };
/** @deprecated Use `ToastComponent` instead. */
export { ToastComponent as PallattuToastComponent };
/** @deprecated Use `KanbanComponent` instead. */
export { KanbanComponent as PallattuKanbanComponent };
/** @deprecated Use `CalendarComponent` instead. */
export { CalendarComponent as PallattuCalendarComponent };
/** @deprecated Use `TimelineComponent` instead. */
export { TimelineComponent as PallattuTimelineComponent };
/** @deprecated Use `CommandComponent` instead. */
export { CommandComponent as PallattuCommandComponent };
/** @deprecated Use `SplitPaneComponent` instead. */
export { SplitPaneComponent as PallattuSplitPaneComponent };
/** @deprecated Use `DatePickerComponent` instead. */
export { DatePickerComponent as PallattuDatePickerComponent };
/** @deprecated Use `ComboboxComponent` instead. */
export { ComboboxComponent as PallattuComboboxComponent };
/** @deprecated Use `TreeComponent` instead. */
export { TreeComponent as PallattuTreeComponent };
/** @deprecated Use `SwitchComponent` instead. */
export { SwitchComponent as PallattuSwitchComponent };
/** @deprecated Use `CodeSnippetComponent` instead. */
export { CodeSnippetComponent as PallattuCodeSnippetComponent };
/** @deprecated Use `PopoverComponent` instead. */
export { PopoverComponent as PallattuPopoverComponent };
/** @deprecated Use `TooltipComponent` instead. */
export { TooltipComponent as PallattuTooltipComponent };
/** @deprecated Use `SegmentedComponent` instead. */
export { SegmentedComponent as PallattuSegmentedComponent };
/** @deprecated Use `ChipGroupComponent` instead. */
export { ChipGroupComponent as PallattuChipGroupComponent };
/** @deprecated Use `BreadcrumbsComponent` instead. */
export { BreadcrumbsComponent as PallattuBreadcrumbsComponent };
/** @deprecated Use `PaginationComponent` instead. */
export { PaginationComponent as PallattuPaginationComponent };
/** @deprecated Use `SliderComponent` instead. */
export { SliderComponent as PallattuSliderComponent };
/** @deprecated Use `FileUploadComponent` instead. */
export { FileUploadComponent as PallattuFileUploadComponent };
/** @deprecated Use `AppShellComponent` instead. */
export { AppShellComponent as PallattuAppShellComponent };
/** @deprecated Use `BannerComponent` instead. */
export { BannerComponent as PallattuBannerComponent };
/** @deprecated Use `CarouselComponent` instead. */
export { CarouselComponent as PallattuCarouselComponent };
/** @deprecated Use `ToolbarComponent` instead. */
export { ToolbarComponent as PallattuToolbarComponent };
/** @deprecated Use `ContextMenuComponent` instead. */
export { ContextMenuComponent as PallattuContextMenuComponent };
/** @deprecated Use `RatingComponent` instead. */
export { RatingComponent as PallattuRatingComponent };
/** @deprecated Use `OtpInputComponent` instead. */
export { OtpInputComponent as PallattuOtpInputComponent };
/** @deprecated Use `ColorPickerComponent` instead. */
export { ColorPickerComponent as PallattuColorPickerComponent };
/** @deprecated Use `TransferComponent` instead. */
export { TransferComponent as PallattuTransferComponent };
/** @deprecated Use `BadgeComponent` instead. */
export { BadgeComponent as PallattuBadgeComponent };
/** @deprecated Use `CalloutComponent` instead. */
export { CalloutComponent as PallattuCalloutComponent };
/** @deprecated Use `StatStripComponent` instead. */
export { StatStripComponent as PallattuStatStripComponent };
/** @deprecated Use `CardComponent` instead. */
export { CardComponent as PallattuCardComponent };
/** @deprecated Use `CardGridComponent` instead. */
export { CardGridComponent as PallattuCardGridComponent };
/** @deprecated Use `EmptyStateComponent` instead. */
export { EmptyStateComponent as PallattuEmptyStateComponent };
/** @deprecated Use `SkeletonComponent` instead. */
export { SkeletonComponent as PallattuSkeletonComponent };
/** @deprecated Use `ProgressComponent` instead. */
export { ProgressComponent as PallattuProgressComponent };
/** @deprecated Use `AvatarComponent` instead. */
export { AvatarComponent as PallattuAvatarComponent };
/** @deprecated Use `AvatarGroupComponent` instead. */
export { AvatarGroupComponent as PallattuAvatarGroupComponent };
/** @deprecated Use `DescriptionListComponent` instead. */
export { DescriptionListComponent as PallattuDescriptionListComponent };
/** @deprecated Use `KbdComponent` instead. */
export { KbdComponent as PallattuKbdComponent };
/** @deprecated Use `DividerComponent` instead. */
export { DividerComponent as PallattuDividerComponent };
