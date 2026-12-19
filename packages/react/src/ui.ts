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

export type TabsProps = ReactUiViewProps<TabsOptions>;
export type AccordionProps = ReactUiViewProps<AccordionOptions>;
export type StepperProps = ReactUiViewProps<StepperOptions>;
export type DialogProps = ReactUiViewProps<DialogOptions>;
export type MenuProps = ReactUiViewProps<MenuOptions>;
export type ToastProps = ReactUiViewProps<ToastRegionOptions>;
export type KanbanProps = ReactUiViewProps<KanbanOptions>;
export type CalendarProps = ReactUiViewProps<CalendarOptions>;
export type TimelineProps = ReactUiViewProps<TimelineOptions>;
export type CommandProps = ReactUiViewProps<CommandOptions>;
export type SplitPaneProps = ReactUiViewProps<SplitPaneOptions>;
export type DatePickerProps = ReactUiViewProps<DatePickerOptions>;
export type ComboboxProps = ReactUiViewProps<ComboboxOptions>;
export type TreeProps = ReactUiViewProps<TreeOptions>;
export type SwitchProps = ReactUiViewProps<SwitchOptions>;
export type CodeSnippetProps = ReactUiViewProps<CodeSnippetOptions>;
export type PopoverProps = ReactUiViewProps<PopoverOptions>;
export type TooltipProps = ReactUiViewProps<TooltipOptions>;
export type SegmentedProps = ReactUiViewProps<SegmentedOptions>;
export type ChipGroupProps = ReactUiViewProps<ChipGroupOptions>;
export type BreadcrumbsProps = ReactUiViewProps<BreadcrumbsOptions>;
export type PaginationProps = ReactUiViewProps<PaginationOptions>;
export type SliderProps = ReactUiViewProps<SliderOptions>;
export type FileUploadProps = ReactUiViewProps<FileUploadOptions>;
export type AppShellProps = ReactUiViewProps<AppShellOptions>;
export type BannerProps = ReactUiViewProps<BannerOptions>;
export type CarouselProps = ReactUiViewProps<CarouselOptions>;
export type ToolbarProps = ReactUiViewProps<ToolbarOptions>;
export type ContextMenuProps = ReactUiViewProps<ContextMenuOptions>;
export type RatingProps = ReactUiViewProps<RatingOptions>;
export type OtpInputProps = ReactUiViewProps<OtpInputOptions>;
export type ColorPickerProps = ReactUiViewProps<ColorPickerOptions>;
export type TransferProps = ReactUiViewProps<TransferOptions>;
export type BadgeProps = ReactUiViewProps<BadgeOptions>;
export type CalloutProps = ReactUiViewProps<CalloutOptions>;
export type StatStripProps = ReactUiViewProps<StatStripOptions>;
export type CardProps = ReactUiViewProps<CardOptions>;
export type CardGridProps = ReactUiViewProps<CardGridOptions>;
export type EmptyStateProps = ReactUiViewProps<EmptyStateOptions>;
export type SkeletonProps = ReactUiViewProps<SkeletonOptions>;
export type ProgressProps = ReactUiViewProps<ProgressOptions>;
export type AvatarProps = ReactUiViewProps<AvatarOptions>;
export type AvatarGroupProps = ReactUiViewProps<AvatarGroupOptions>;
export type DescriptionListProps = ReactUiViewProps<DescriptionListOptions>;
export type KbdProps = ReactUiViewProps<KbdOptions>;
export type DividerProps = ReactUiViewProps<DividerOptions>;

export const Tabs = createReactUiView<TabsController, TabsOptions>(TabsController, 'Tabs');
export const Accordion = createReactUiView<AccordionController, AccordionOptions>(AccordionController, 'Accordion');
export const Stepper = createReactUiView<StepperController, StepperOptions>(StepperController, 'Stepper');
export const Dialog = createReactUiView<DialogController, DialogOptions>(DialogController, 'Dialog');
export const Menu = createReactUiView<MenuController, MenuOptions>(MenuController, 'Menu');
export const Toast = createReactUiView<ToastRegionController, ToastRegionOptions>(ToastRegionController, 'Toast');
export const Kanban = createReactUiView<KanbanController, KanbanOptions>(KanbanController, 'Kanban');
export const Calendar = createReactUiView<CalendarController, CalendarOptions>(CalendarController, 'Calendar');
export const Timeline = createReactUiView<TimelineController, TimelineOptions>(TimelineController, 'Timeline');
export const Command = createReactUiView<CommandController, CommandOptions>(CommandController, 'Command');
export const SplitPane = createReactUiView<SplitPaneController, SplitPaneOptions>(SplitPaneController, 'SplitPane');
export const DatePicker = createReactUiView<DatePickerController, DatePickerOptions>(DatePickerController, 'DatePicker');
export const Combobox = createReactUiView<ComboboxController, ComboboxOptions>(ComboboxController, 'Combobox');
export const Tree = createReactUiView<TreeController, TreeOptions>(TreeController, 'Tree');
export const Switch = createReactUiView<SwitchController, SwitchOptions>(SwitchController, 'Switch');
export const CodeSnippet = createReactUiView<CodeSnippetController, CodeSnippetOptions>(CodeSnippetController, 'CodeSnippet');
export const Popover = createReactUiView<PopoverController, PopoverOptions>(PopoverController, 'Popover');
export const Tooltip = createReactUiView<TooltipController, TooltipOptions>(TooltipController, 'Tooltip');
export const Segmented = createReactUiView<SegmentedController, SegmentedOptions>(SegmentedController, 'Segmented');
export const ChipGroup = createReactUiView<ChipGroupController, ChipGroupOptions>(ChipGroupController, 'ChipGroup');
export const Breadcrumbs = createReactUiView<BreadcrumbsController, BreadcrumbsOptions>(BreadcrumbsController, 'Breadcrumbs');
export const Pagination = createReactUiView<PaginationController, PaginationOptions>(PaginationController, 'Pagination');
export const Slider = createReactUiView<SliderController, SliderOptions>(SliderController, 'Slider');
export const FileUpload = createReactUiView<FileUploadController, FileUploadOptions>(FileUploadController, 'FileUpload');
export const AppShell = createReactUiView<AppShellController, AppShellOptions>(AppShellController, 'AppShell');
export const Banner = createReactUiView<BannerController, BannerOptions>(BannerController, 'Banner');
export const Carousel = createReactUiView<CarouselController, CarouselOptions>(CarouselController, 'Carousel');
export const Toolbar = createReactUiView<ToolbarController, ToolbarOptions>(ToolbarController, 'Toolbar');
export const ContextMenu = createReactUiView<ContextMenuController, ContextMenuOptions>(ContextMenuController, 'ContextMenu');
export const Rating = createReactUiView<RatingController, RatingOptions>(RatingController, 'Rating');
export const OtpInput = createReactUiView<OtpInputController, OtpInputOptions>(OtpInputController, 'OtpInput');
export const ColorPicker = createReactUiView<ColorPickerController, ColorPickerOptions>(ColorPickerController, 'ColorPicker');
export const Transfer = createReactUiView<TransferController, TransferOptions>(TransferController, 'Transfer');
export const Badge = createReactUiView<BadgeController, BadgeOptions>(BadgeController, 'Badge');
export const Callout = createReactUiView<CalloutController, CalloutOptions>(CalloutController, 'Callout');
export const StatStrip = createReactUiView<StatStripController, StatStripOptions>(StatStripController, 'StatStrip');
export const Card = createReactUiView<CardController, CardOptions>(CardController, 'Card');
export const CardGrid = createReactUiView<CardGridController, CardGridOptions>(CardGridController, 'CardGrid');
export const EmptyState = createReactUiView<EmptyStateController, EmptyStateOptions>(EmptyStateController, 'EmptyState');
export const Skeleton = createReactUiView<SkeletonController, SkeletonOptions>(SkeletonController, 'Skeleton');
export const Progress = createReactUiView<ProgressController, ProgressOptions>(ProgressController, 'Progress');
export const Avatar = createReactUiView<AvatarController, AvatarOptions>(AvatarController, 'Avatar');
export const AvatarGroup = createReactUiView<AvatarGroupController, AvatarGroupOptions>(AvatarGroupController, 'AvatarGroup');
export const DescriptionList = createReactUiView<DescriptionListController, DescriptionListOptions>(DescriptionListController, 'DescriptionList');
export const Kbd = createReactUiView<KbdController, KbdOptions>(KbdController, 'Kbd');
export const Divider = createReactUiView<DividerController, DividerOptions>(DividerController, 'Divider');

/** @deprecated Use `TabsProps` instead. */
export type PallattuTabsViewProps = TabsProps;
/** @deprecated Use `AccordionProps` instead. */
export type PallattuAccordionViewProps = AccordionProps;
/** @deprecated Use `StepperProps` instead. */
export type PallattuStepperViewProps = StepperProps;
/** @deprecated Use `DialogProps` instead. */
export type PallattuDialogViewProps = DialogProps;
/** @deprecated Use `MenuProps` instead. */
export type PallattuMenuViewProps = MenuProps;
/** @deprecated Use `ToastProps` instead. */
export type PallattuToastViewProps = ToastProps;
/** @deprecated Use `KanbanProps` instead. */
export type PallattuKanbanViewProps = KanbanProps;
/** @deprecated Use `CalendarProps` instead. */
export type PallattuCalendarViewProps = CalendarProps;
/** @deprecated Use `TimelineProps` instead. */
export type PallattuTimelineViewProps = TimelineProps;
/** @deprecated Use `CommandProps` instead. */
export type PallattuCommandViewProps = CommandProps;
/** @deprecated Use `SplitPaneProps` instead. */
export type PallattuSplitPaneViewProps = SplitPaneProps;
/** @deprecated Use `DatePickerProps` instead. */
export type PallattuDatePickerViewProps = DatePickerProps;
/** @deprecated Use `ComboboxProps` instead. */
export type PallattuComboboxViewProps = ComboboxProps;
/** @deprecated Use `TreeProps` instead. */
export type PallattuTreeViewProps = TreeProps;
/** @deprecated Use `SwitchProps` instead. */
export type PallattuSwitchViewProps = SwitchProps;
/** @deprecated Use `CodeSnippetProps` instead. */
export type PallattuCodeSnippetViewProps = CodeSnippetProps;
/** @deprecated Use `PopoverProps` instead. */
export type PallattuPopoverViewProps = PopoverProps;
/** @deprecated Use `TooltipProps` instead. */
export type PallattuTooltipViewProps = TooltipProps;
/** @deprecated Use `SegmentedProps` instead. */
export type PallattuSegmentedViewProps = SegmentedProps;
/** @deprecated Use `ChipGroupProps` instead. */
export type PallattuChipGroupViewProps = ChipGroupProps;
/** @deprecated Use `BreadcrumbsProps` instead. */
export type PallattuBreadcrumbsViewProps = BreadcrumbsProps;
/** @deprecated Use `PaginationProps` instead. */
export type PallattuPaginationViewProps = PaginationProps;
/** @deprecated Use `SliderProps` instead. */
export type PallattuSliderViewProps = SliderProps;
/** @deprecated Use `FileUploadProps` instead. */
export type PallattuFileUploadViewProps = FileUploadProps;
/** @deprecated Use `AppShellProps` instead. */
export type PallattuAppShellViewProps = AppShellProps;
/** @deprecated Use `BannerProps` instead. */
export type PallattuBannerViewProps = BannerProps;
/** @deprecated Use `CarouselProps` instead. */
export type PallattuCarouselViewProps = CarouselProps;
/** @deprecated Use `ToolbarProps` instead. */
export type PallattuToolbarViewProps = ToolbarProps;
/** @deprecated Use `ContextMenuProps` instead. */
export type PallattuContextMenuViewProps = ContextMenuProps;
/** @deprecated Use `RatingProps` instead. */
export type PallattuRatingViewProps = RatingProps;
/** @deprecated Use `OtpInputProps` instead. */
export type PallattuOtpInputViewProps = OtpInputProps;
/** @deprecated Use `ColorPickerProps` instead. */
export type PallattuColorPickerViewProps = ColorPickerProps;
/** @deprecated Use `TransferProps` instead. */
export type PallattuTransferViewProps = TransferProps;
/** @deprecated Use `BadgeProps` instead. */
export type PallattuBadgeViewProps = BadgeProps;
/** @deprecated Use `CalloutProps` instead. */
export type PallattuCalloutViewProps = CalloutProps;
/** @deprecated Use `StatStripProps` instead. */
export type PallattuStatStripViewProps = StatStripProps;
/** @deprecated Use `CardProps` instead. */
export type PallattuCardViewProps = CardProps;
/** @deprecated Use `CardGridProps` instead. */
export type PallattuCardGridViewProps = CardGridProps;
/** @deprecated Use `EmptyStateProps` instead. */
export type PallattuEmptyStateViewProps = EmptyStateProps;
/** @deprecated Use `SkeletonProps` instead. */
export type PallattuSkeletonViewProps = SkeletonProps;
/** @deprecated Use `ProgressProps` instead. */
export type PallattuProgressViewProps = ProgressProps;
/** @deprecated Use `AvatarProps` instead. */
export type PallattuAvatarViewProps = AvatarProps;
/** @deprecated Use `AvatarGroupProps` instead. */
export type PallattuAvatarGroupViewProps = AvatarGroupProps;
/** @deprecated Use `DescriptionListProps` instead. */
export type PallattuDescriptionListViewProps = DescriptionListProps;
/** @deprecated Use `KbdProps` instead. */
export type PallattuKbdViewProps = KbdProps;
/** @deprecated Use `DividerProps` instead. */
export type PallattuDividerViewProps = DividerProps;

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
