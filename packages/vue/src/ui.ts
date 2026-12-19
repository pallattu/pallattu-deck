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
  Accordion as AccordionController,
  AppShell as AppShellController,
  Avatar as AvatarController,
  AvatarGroup as AvatarGroupController,
  Badge as BadgeController,
  Banner as BannerController,
  Breadcrumbs as BreadcrumbsController,
  Calendar as CalendarController,
  Callout as CalloutController,
  Card as CardController,
  CardGrid as CardGridController,
  Carousel as CarouselController,
  ChipGroup as ChipGroupController,
  CodeSnippet as CodeSnippetController,
  ColorPicker as ColorPickerController,
  Combobox as ComboboxController,
  Command as CommandController,
  ContextMenu as ContextMenuController,
  DatePicker as DatePickerController,
  DescriptionList as DescriptionListController,
  Dialog as DialogController,
  Divider as DividerController,
  EmptyState as EmptyStateController,
  FileUpload as FileUploadController,
  Kanban as KanbanController,
  Kbd as KbdController,
  Menu as MenuController,
  OtpInput as OtpInputController,
  Pagination as PaginationController,
  Popover as PopoverController,
  Progress as ProgressController,
  Rating as RatingController,
  Segmented as SegmentedController,
  Skeleton as SkeletonController,
  Slider as SliderController,
  SplitPane as SplitPaneController,
  StatStrip as StatStripController,
  Stepper as StepperController,
  Switch as SwitchController,
  Tabs as TabsController,
  Timeline as TimelineController,
  ToastRegion as ToastRegionController,
  Toolbar as ToolbarController,
  Tooltip as TooltipController,
  Transfer as TransferController,
  Tree as TreeController,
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

export const Tabs = createVueUiView<TabsController, TabsOptions>(TabsController, 'Tabs');
export const Accordion = createVueUiView<AccordionController, AccordionOptions>(AccordionController, 'Accordion');
export const Stepper = createVueUiView<StepperController, StepperOptions>(StepperController, 'Stepper');
export const Dialog = createVueUiView<DialogController, DialogOptions>(DialogController, 'Dialog');
export const Menu = createVueUiView<MenuController, MenuOptions>(MenuController, 'Menu');
export const Toast = createVueUiView<ToastRegionController, ToastRegionOptions>(ToastRegionController, 'Toast');
export const Kanban = createVueUiView<KanbanController, KanbanOptions>(KanbanController, 'Kanban');
export const Calendar = createVueUiView<CalendarController, CalendarOptions>(CalendarController, 'Calendar');
export const Timeline = createVueUiView<TimelineController, TimelineOptions>(TimelineController, 'Timeline');
export const Command = createVueUiView<CommandController, CommandOptions>(CommandController, 'Command');
export const SplitPane = createVueUiView<SplitPaneController, SplitPaneOptions>(SplitPaneController, 'SplitPane');
export const DatePicker = createVueUiView<DatePickerController, DatePickerOptions>(DatePickerController, 'DatePicker');
export const Combobox = createVueUiView<ComboboxController, ComboboxOptions>(ComboboxController, 'Combobox');
export const Tree = createVueUiView<TreeController, TreeOptions>(TreeController, 'Tree');
export const Switch = createVueUiView<SwitchController, SwitchOptions>(SwitchController, 'Switch');
export const CodeSnippet = createVueUiView<CodeSnippetController, CodeSnippetOptions>(CodeSnippetController, 'CodeSnippet');
export const Popover = createVueUiView<PopoverController, PopoverOptions>(PopoverController, 'Popover');
export const Tooltip = createVueUiView<TooltipController, TooltipOptions>(TooltipController, 'Tooltip');
export const Segmented = createVueUiView<SegmentedController, SegmentedOptions>(SegmentedController, 'Segmented');
export const ChipGroup = createVueUiView<ChipGroupController, ChipGroupOptions>(ChipGroupController, 'ChipGroup');
export const Breadcrumbs = createVueUiView<BreadcrumbsController, BreadcrumbsOptions>(BreadcrumbsController, 'Breadcrumbs');
export const Pagination = createVueUiView<PaginationController, PaginationOptions>(PaginationController, 'Pagination');
export const Slider = createVueUiView<SliderController, SliderOptions>(SliderController, 'Slider');
export const FileUpload = createVueUiView<FileUploadController, FileUploadOptions>(FileUploadController, 'FileUpload');
export const AppShell = createVueUiView<AppShellController, AppShellOptions>(AppShellController, 'AppShell');
export const Banner = createVueUiView<BannerController, BannerOptions>(BannerController, 'Banner');
export const Carousel = createVueUiView<CarouselController, CarouselOptions>(CarouselController, 'Carousel');
export const Toolbar = createVueUiView<ToolbarController, ToolbarOptions>(ToolbarController, 'Toolbar');
export const ContextMenu = createVueUiView<ContextMenuController, ContextMenuOptions>(ContextMenuController, 'ContextMenu');
export const Rating = createVueUiView<RatingController, RatingOptions>(RatingController, 'Rating');
export const OtpInput = createVueUiView<OtpInputController, OtpInputOptions>(OtpInputController, 'OtpInput');
export const ColorPicker = createVueUiView<ColorPickerController, ColorPickerOptions>(ColorPickerController, 'ColorPicker');
export const Transfer = createVueUiView<TransferController, TransferOptions>(TransferController, 'Transfer');
export const Badge = createVueUiView<BadgeController, BadgeOptions>(BadgeController, 'Badge');
export const Callout = createVueUiView<CalloutController, CalloutOptions>(CalloutController, 'Callout');
export const StatStrip = createVueUiView<StatStripController, StatStripOptions>(StatStripController, 'StatStrip');
export const Card = createVueUiView<CardController, CardOptions>(CardController, 'Card');
export const CardGrid = createVueUiView<CardGridController, CardGridOptions>(CardGridController, 'CardGrid');
export const EmptyState = createVueUiView<EmptyStateController, EmptyStateOptions>(EmptyStateController, 'EmptyState');
export const Skeleton = createVueUiView<SkeletonController, SkeletonOptions>(SkeletonController, 'Skeleton');
export const Progress = createVueUiView<ProgressController, ProgressOptions>(ProgressController, 'Progress');
export const Avatar = createVueUiView<AvatarController, AvatarOptions>(AvatarController, 'Avatar');
export const AvatarGroup = createVueUiView<AvatarGroupController, AvatarGroupOptions>(AvatarGroupController, 'AvatarGroup');
export const DescriptionList = createVueUiView<DescriptionListController, DescriptionListOptions>(DescriptionListController, 'DescriptionList');
export const Kbd = createVueUiView<KbdController, KbdOptions>(KbdController, 'Kbd');
export const Divider = createVueUiView<DividerController, DividerOptions>(DividerController, 'Divider');

/** @deprecated Use `Tabs` instead. */
export const PallattuTabsView = Tabs;
/** @deprecated Use `Accordion` instead. */
export const PallattuAccordionView = Accordion;
/** @deprecated Use `Stepper` instead. */
export const PallattuStepperView = Stepper;
/** @deprecated Use `Dialog` instead. */
export const PallattuDialogView = Dialog;
/** @deprecated Use `Menu` instead. */
export const PallattuMenuView = Menu;
/** @deprecated Use `Toast` instead. */
export const PallattuToastView = Toast;
/** @deprecated Use `Kanban` instead. */
export const PallattuKanbanView = Kanban;
/** @deprecated Use `Calendar` instead. */
export const PallattuCalendarView = Calendar;
/** @deprecated Use `Timeline` instead. */
export const PallattuTimelineView = Timeline;
/** @deprecated Use `Command` instead. */
export const PallattuCommandView = Command;
/** @deprecated Use `SplitPane` instead. */
export const PallattuSplitPaneView = SplitPane;
/** @deprecated Use `DatePicker` instead. */
export const PallattuDatePickerView = DatePicker;
/** @deprecated Use `Combobox` instead. */
export const PallattuComboboxView = Combobox;
/** @deprecated Use `Tree` instead. */
export const PallattuTreeView = Tree;
/** @deprecated Use `Switch` instead. */
export const PallattuSwitchView = Switch;
/** @deprecated Use `CodeSnippet` instead. */
export const PallattuCodeSnippetView = CodeSnippet;
/** @deprecated Use `Popover` instead. */
export const PallattuPopoverView = Popover;
/** @deprecated Use `Tooltip` instead. */
export const PallattuTooltipView = Tooltip;
/** @deprecated Use `Segmented` instead. */
export const PallattuSegmentedView = Segmented;
/** @deprecated Use `ChipGroup` instead. */
export const PallattuChipGroupView = ChipGroup;
/** @deprecated Use `Breadcrumbs` instead. */
export const PallattuBreadcrumbsView = Breadcrumbs;
/** @deprecated Use `Pagination` instead. */
export const PallattuPaginationView = Pagination;
/** @deprecated Use `Slider` instead. */
export const PallattuSliderView = Slider;
/** @deprecated Use `FileUpload` instead. */
export const PallattuFileUploadView = FileUpload;
/** @deprecated Use `AppShell` instead. */
export const PallattuAppShellView = AppShell;
/** @deprecated Use `Banner` instead. */
export const PallattuBannerView = Banner;
/** @deprecated Use `Carousel` instead. */
export const PallattuCarouselView = Carousel;
/** @deprecated Use `Toolbar` instead. */
export const PallattuToolbarView = Toolbar;
/** @deprecated Use `ContextMenu` instead. */
export const PallattuContextMenuView = ContextMenu;
/** @deprecated Use `Rating` instead. */
export const PallattuRatingView = Rating;
/** @deprecated Use `OtpInput` instead. */
export const PallattuOtpInputView = OtpInput;
/** @deprecated Use `ColorPicker` instead. */
export const PallattuColorPickerView = ColorPicker;
/** @deprecated Use `Transfer` instead. */
export const PallattuTransferView = Transfer;
/** @deprecated Use `Badge` instead. */
export const PallattuBadgeView = Badge;
/** @deprecated Use `Callout` instead. */
export const PallattuCalloutView = Callout;
/** @deprecated Use `StatStrip` instead. */
export const PallattuStatStripView = StatStrip;
/** @deprecated Use `Card` instead. */
export const PallattuCardView = Card;
/** @deprecated Use `CardGrid` instead. */
export const PallattuCardGridView = CardGrid;
/** @deprecated Use `EmptyState` instead. */
export const PallattuEmptyStateView = EmptyState;
/** @deprecated Use `Skeleton` instead. */
export const PallattuSkeletonView = Skeleton;
/** @deprecated Use `Progress` instead. */
export const PallattuProgressView = Progress;
/** @deprecated Use `Avatar` instead. */
export const PallattuAvatarView = Avatar;
/** @deprecated Use `AvatarGroup` instead. */
export const PallattuAvatarGroupView = AvatarGroup;
/** @deprecated Use `DescriptionList` instead. */
export const PallattuDescriptionListView = DescriptionList;
/** @deprecated Use `Kbd` instead. */
export const PallattuKbdView = Kbd;
/** @deprecated Use `Divider` instead. */
export const PallattuDividerView = Divider;
