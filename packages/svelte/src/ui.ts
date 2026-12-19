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

export type TabsActionParams = SvelteUiActionParams<Tabs, TabsOptions>;
export type AccordionActionParams = SvelteUiActionParams<Accordion, AccordionOptions>;
export type StepperActionParams = SvelteUiActionParams<Stepper, StepperOptions>;
export type DialogActionParams = SvelteUiActionParams<Dialog, DialogOptions>;
export type MenuActionParams = SvelteUiActionParams<Menu, MenuOptions>;
export type ToastActionParams = SvelteUiActionParams<ToastRegion, ToastRegionOptions>;
export type KanbanActionParams = SvelteUiActionParams<Kanban, KanbanOptions>;
export type CalendarActionParams = SvelteUiActionParams<Calendar, CalendarOptions>;
export type TimelineActionParams = SvelteUiActionParams<Timeline, TimelineOptions>;
export type CommandActionParams = SvelteUiActionParams<Command, CommandOptions>;
export type SplitPaneActionParams = SvelteUiActionParams<SplitPane, SplitPaneOptions>;
export type DatePickerActionParams = SvelteUiActionParams<DatePicker, DatePickerOptions>;
export type ComboboxActionParams = SvelteUiActionParams<Combobox, ComboboxOptions>;
export type TreeActionParams = SvelteUiActionParams<Tree, TreeOptions>;
export type SwitchActionParams = SvelteUiActionParams<Switch, SwitchOptions>;
export type CodeSnippetActionParams = SvelteUiActionParams<CodeSnippet, CodeSnippetOptions>;
export type PopoverActionParams = SvelteUiActionParams<Popover, PopoverOptions>;
export type TooltipActionParams = SvelteUiActionParams<Tooltip, TooltipOptions>;
export type SegmentedActionParams = SvelteUiActionParams<Segmented, SegmentedOptions>;
export type ChipGroupActionParams = SvelteUiActionParams<ChipGroup, ChipGroupOptions>;
export type BreadcrumbsActionParams = SvelteUiActionParams<Breadcrumbs, BreadcrumbsOptions>;
export type PaginationActionParams = SvelteUiActionParams<Pagination, PaginationOptions>;
export type SliderActionParams = SvelteUiActionParams<Slider, SliderOptions>;
export type FileUploadActionParams = SvelteUiActionParams<FileUpload, FileUploadOptions>;
export type AppShellActionParams = SvelteUiActionParams<AppShell, AppShellOptions>;
export type BannerActionParams = SvelteUiActionParams<Banner, BannerOptions>;
export type CarouselActionParams = SvelteUiActionParams<Carousel, CarouselOptions>;
export type ToolbarActionParams = SvelteUiActionParams<Toolbar, ToolbarOptions>;
export type ContextMenuActionParams = SvelteUiActionParams<ContextMenu, ContextMenuOptions>;
export type RatingActionParams = SvelteUiActionParams<Rating, RatingOptions>;
export type OtpInputActionParams = SvelteUiActionParams<OtpInput, OtpInputOptions>;
export type ColorPickerActionParams = SvelteUiActionParams<ColorPicker, ColorPickerOptions>;
export type TransferActionParams = SvelteUiActionParams<Transfer, TransferOptions>;
export type BadgeActionParams = SvelteUiActionParams<Badge, BadgeOptions>;
export type CalloutActionParams = SvelteUiActionParams<Callout, CalloutOptions>;
export type StatStripActionParams = SvelteUiActionParams<StatStrip, StatStripOptions>;
export type CardActionParams = SvelteUiActionParams<Card, CardOptions>;
export type CardGridActionParams = SvelteUiActionParams<CardGrid, CardGridOptions>;
export type EmptyStateActionParams = SvelteUiActionParams<EmptyState, EmptyStateOptions>;
export type SkeletonActionParams = SvelteUiActionParams<Skeleton, SkeletonOptions>;
export type ProgressActionParams = SvelteUiActionParams<Progress, ProgressOptions>;
export type AvatarActionParams = SvelteUiActionParams<Avatar, AvatarOptions>;
export type AvatarGroupActionParams = SvelteUiActionParams<AvatarGroup, AvatarGroupOptions>;
export type DescriptionListActionParams = SvelteUiActionParams<DescriptionList, DescriptionListOptions>;
export type KbdActionParams = SvelteUiActionParams<Kbd, KbdOptions>;
export type DividerActionParams = SvelteUiActionParams<Divider, DividerOptions>;

export const tabs = createSvelteUiAction<Tabs, TabsOptions>(Tabs);
export const accordion = createSvelteUiAction<Accordion, AccordionOptions>(Accordion);
export const stepper = createSvelteUiAction<Stepper, StepperOptions>(Stepper);
export const dialog = createSvelteUiAction<Dialog, DialogOptions>(Dialog);
export const menu = createSvelteUiAction<Menu, MenuOptions>(Menu);
export const toast = createSvelteUiAction<ToastRegion, ToastRegionOptions>(ToastRegion);
export const kanban = createSvelteUiAction<Kanban, KanbanOptions>(Kanban);
export const calendar = createSvelteUiAction<Calendar, CalendarOptions>(Calendar);
export const timeline = createSvelteUiAction<Timeline, TimelineOptions>(Timeline);
export const command = createSvelteUiAction<Command, CommandOptions>(Command);
export const splitPane = createSvelteUiAction<SplitPane, SplitPaneOptions>(SplitPane);
export const datePicker = createSvelteUiAction<DatePicker, DatePickerOptions>(DatePicker);
export const combobox = createSvelteUiAction<Combobox, ComboboxOptions>(Combobox);
export const tree = createSvelteUiAction<Tree, TreeOptions>(Tree);
export const switchControl = createSvelteUiAction<Switch, SwitchOptions>(Switch);
export const codeSnippet = createSvelteUiAction<CodeSnippet, CodeSnippetOptions>(CodeSnippet);
export const popover = createSvelteUiAction<Popover, PopoverOptions>(Popover);
export const tooltip = createSvelteUiAction<Tooltip, TooltipOptions>(Tooltip);
export const segmented = createSvelteUiAction<Segmented, SegmentedOptions>(Segmented);
export const chipGroup = createSvelteUiAction<ChipGroup, ChipGroupOptions>(ChipGroup);
export const breadcrumbs = createSvelteUiAction<Breadcrumbs, BreadcrumbsOptions>(Breadcrumbs);
export const pagination = createSvelteUiAction<Pagination, PaginationOptions>(Pagination);
export const slider = createSvelteUiAction<Slider, SliderOptions>(Slider);
export const fileUpload = createSvelteUiAction<FileUpload, FileUploadOptions>(FileUpload);
export const appShell = createSvelteUiAction<AppShell, AppShellOptions>(AppShell);
export const banner = createSvelteUiAction<Banner, BannerOptions>(Banner);
export const carousel = createSvelteUiAction<Carousel, CarouselOptions>(Carousel);
export const toolbar = createSvelteUiAction<Toolbar, ToolbarOptions>(Toolbar);
export const contextMenu = createSvelteUiAction<ContextMenu, ContextMenuOptions>(ContextMenu);
export const rating = createSvelteUiAction<Rating, RatingOptions>(Rating);
export const otpInput = createSvelteUiAction<OtpInput, OtpInputOptions>(OtpInput);
export const colorPicker = createSvelteUiAction<ColorPicker, ColorPickerOptions>(ColorPicker);
export const transfer = createSvelteUiAction<Transfer, TransferOptions>(Transfer);
export const badge = createSvelteUiAction<Badge, BadgeOptions>(Badge);
export const callout = createSvelteUiAction<Callout, CalloutOptions>(Callout);
export const statStrip = createSvelteUiAction<StatStrip, StatStripOptions>(StatStrip);
export const card = createSvelteUiAction<Card, CardOptions>(Card);
export const cardGrid = createSvelteUiAction<CardGrid, CardGridOptions>(CardGrid);
export const emptyState = createSvelteUiAction<EmptyState, EmptyStateOptions>(EmptyState);
export const skeleton = createSvelteUiAction<Skeleton, SkeletonOptions>(Skeleton);
export const progress = createSvelteUiAction<Progress, ProgressOptions>(Progress);
export const avatar = createSvelteUiAction<Avatar, AvatarOptions>(Avatar);
export const avatarGroup = createSvelteUiAction<AvatarGroup, AvatarGroupOptions>(AvatarGroup);
export const descriptionList = createSvelteUiAction<DescriptionList, DescriptionListOptions>(DescriptionList);
export const kbd = createSvelteUiAction<Kbd, KbdOptions>(Kbd);
export const divider = createSvelteUiAction<Divider, DividerOptions>(Divider);

/** @deprecated Use `TabsActionParams` instead. */
export type PallattuTabsActionParams = TabsActionParams;
/** @deprecated Use `AccordionActionParams` instead. */
export type PallattuAccordionActionParams = AccordionActionParams;
/** @deprecated Use `StepperActionParams` instead. */
export type PallattuStepperActionParams = StepperActionParams;
/** @deprecated Use `DialogActionParams` instead. */
export type PallattuDialogActionParams = DialogActionParams;
/** @deprecated Use `MenuActionParams` instead. */
export type PallattuMenuActionParams = MenuActionParams;
/** @deprecated Use `ToastActionParams` instead. */
export type PallattuToastActionParams = ToastActionParams;
/** @deprecated Use `KanbanActionParams` instead. */
export type PallattuKanbanActionParams = KanbanActionParams;
/** @deprecated Use `CalendarActionParams` instead. */
export type PallattuCalendarActionParams = CalendarActionParams;
/** @deprecated Use `TimelineActionParams` instead. */
export type PallattuTimelineActionParams = TimelineActionParams;
/** @deprecated Use `CommandActionParams` instead. */
export type PallattuCommandActionParams = CommandActionParams;
/** @deprecated Use `SplitPaneActionParams` instead. */
export type PallattuSplitPaneActionParams = SplitPaneActionParams;
/** @deprecated Use `DatePickerActionParams` instead. */
export type PallattuDatePickerActionParams = DatePickerActionParams;
/** @deprecated Use `ComboboxActionParams` instead. */
export type PallattuComboboxActionParams = ComboboxActionParams;
/** @deprecated Use `TreeActionParams` instead. */
export type PallattuTreeActionParams = TreeActionParams;
/** @deprecated Use `SwitchActionParams` instead. */
export type PallattuSwitchActionParams = SwitchActionParams;
/** @deprecated Use `CodeSnippetActionParams` instead. */
export type PallattuCodeSnippetActionParams = CodeSnippetActionParams;
/** @deprecated Use `PopoverActionParams` instead. */
export type PallattuPopoverActionParams = PopoverActionParams;
/** @deprecated Use `TooltipActionParams` instead. */
export type PallattuTooltipActionParams = TooltipActionParams;
/** @deprecated Use `SegmentedActionParams` instead. */
export type PallattuSegmentedActionParams = SegmentedActionParams;
/** @deprecated Use `ChipGroupActionParams` instead. */
export type PallattuChipGroupActionParams = ChipGroupActionParams;
/** @deprecated Use `BreadcrumbsActionParams` instead. */
export type PallattuBreadcrumbsActionParams = BreadcrumbsActionParams;
/** @deprecated Use `PaginationActionParams` instead. */
export type PallattuPaginationActionParams = PaginationActionParams;
/** @deprecated Use `SliderActionParams` instead. */
export type PallattuSliderActionParams = SliderActionParams;
/** @deprecated Use `FileUploadActionParams` instead. */
export type PallattuFileUploadActionParams = FileUploadActionParams;
/** @deprecated Use `AppShellActionParams` instead. */
export type PallattuAppShellActionParams = AppShellActionParams;
/** @deprecated Use `BannerActionParams` instead. */
export type PallattuBannerActionParams = BannerActionParams;
/** @deprecated Use `CarouselActionParams` instead. */
export type PallattuCarouselActionParams = CarouselActionParams;
/** @deprecated Use `ToolbarActionParams` instead. */
export type PallattuToolbarActionParams = ToolbarActionParams;
/** @deprecated Use `ContextMenuActionParams` instead. */
export type PallattuContextMenuActionParams = ContextMenuActionParams;
/** @deprecated Use `RatingActionParams` instead. */
export type PallattuRatingActionParams = RatingActionParams;
/** @deprecated Use `OtpInputActionParams` instead. */
export type PallattuOtpInputActionParams = OtpInputActionParams;
/** @deprecated Use `ColorPickerActionParams` instead. */
export type PallattuColorPickerActionParams = ColorPickerActionParams;
/** @deprecated Use `TransferActionParams` instead. */
export type PallattuTransferActionParams = TransferActionParams;
/** @deprecated Use `BadgeActionParams` instead. */
export type PallattuBadgeActionParams = BadgeActionParams;
/** @deprecated Use `CalloutActionParams` instead. */
export type PallattuCalloutActionParams = CalloutActionParams;
/** @deprecated Use `StatStripActionParams` instead. */
export type PallattuStatStripActionParams = StatStripActionParams;
/** @deprecated Use `CardActionParams` instead. */
export type PallattuCardActionParams = CardActionParams;
/** @deprecated Use `CardGridActionParams` instead. */
export type PallattuCardGridActionParams = CardGridActionParams;
/** @deprecated Use `EmptyStateActionParams` instead. */
export type PallattuEmptyStateActionParams = EmptyStateActionParams;
/** @deprecated Use `SkeletonActionParams` instead. */
export type PallattuSkeletonActionParams = SkeletonActionParams;
/** @deprecated Use `ProgressActionParams` instead. */
export type PallattuProgressActionParams = ProgressActionParams;
/** @deprecated Use `AvatarActionParams` instead. */
export type PallattuAvatarActionParams = AvatarActionParams;
/** @deprecated Use `AvatarGroupActionParams` instead. */
export type PallattuAvatarGroupActionParams = AvatarGroupActionParams;
/** @deprecated Use `DescriptionListActionParams` instead. */
export type PallattuDescriptionListActionParams = DescriptionListActionParams;
/** @deprecated Use `KbdActionParams` instead. */
export type PallattuKbdActionParams = KbdActionParams;
/** @deprecated Use `DividerActionParams` instead. */
export type PallattuDividerActionParams = DividerActionParams;

/** @deprecated Use `tabs` instead. */
export const pallattuTabs = tabs;
/** @deprecated Use `accordion` instead. */
export const pallattuAccordion = accordion;
/** @deprecated Use `stepper` instead. */
export const pallattuStepper = stepper;
/** @deprecated Use `dialog` instead. */
export const pallattuDialog = dialog;
/** @deprecated Use `menu` instead. */
export const pallattuMenu = menu;
/** @deprecated Use `toast` instead. */
export const pallattuToast = toast;
/** @deprecated Use `kanban` instead. */
export const pallattuKanban = kanban;
/** @deprecated Use `calendar` instead. */
export const pallattuCalendar = calendar;
/** @deprecated Use `timeline` instead. */
export const pallattuTimeline = timeline;
/** @deprecated Use `command` instead. */
export const pallattuCommand = command;
/** @deprecated Use `splitPane` instead. */
export const pallattuSplitPane = splitPane;
/** @deprecated Use `datePicker` instead. */
export const pallattuDatePicker = datePicker;
/** @deprecated Use `combobox` instead. */
export const pallattuCombobox = combobox;
/** @deprecated Use `tree` instead. */
export const pallattuTree = tree;
/** @deprecated Use `switchControl` instead. */
export const pallattuSwitch = switchControl;
/** @deprecated Use `codeSnippet` instead. */
export const pallattuCodeSnippet = codeSnippet;
/** @deprecated Use `popover` instead. */
export const pallattuPopover = popover;
/** @deprecated Use `tooltip` instead. */
export const pallattuTooltip = tooltip;
/** @deprecated Use `segmented` instead. */
export const pallattuSegmented = segmented;
/** @deprecated Use `chipGroup` instead. */
export const pallattuChipGroup = chipGroup;
/** @deprecated Use `breadcrumbs` instead. */
export const pallattuBreadcrumbs = breadcrumbs;
/** @deprecated Use `pagination` instead. */
export const pallattuPagination = pagination;
/** @deprecated Use `slider` instead. */
export const pallattuSlider = slider;
/** @deprecated Use `fileUpload` instead. */
export const pallattuFileUpload = fileUpload;
/** @deprecated Use `appShell` instead. */
export const pallattuAppShell = appShell;
/** @deprecated Use `banner` instead. */
export const pallattuBanner = banner;
/** @deprecated Use `carousel` instead. */
export const pallattuCarousel = carousel;
/** @deprecated Use `toolbar` instead. */
export const pallattuToolbar = toolbar;
/** @deprecated Use `contextMenu` instead. */
export const pallattuContextMenu = contextMenu;
/** @deprecated Use `rating` instead. */
export const pallattuRating = rating;
/** @deprecated Use `otpInput` instead. */
export const pallattuOtpInput = otpInput;
/** @deprecated Use `colorPicker` instead. */
export const pallattuColorPicker = colorPicker;
/** @deprecated Use `transfer` instead. */
export const pallattuTransfer = transfer;
/** @deprecated Use `badge` instead. */
export const pallattuBadge = badge;
/** @deprecated Use `callout` instead. */
export const pallattuCallout = callout;
/** @deprecated Use `statStrip` instead. */
export const pallattuStatStrip = statStrip;
/** @deprecated Use `card` instead. */
export const pallattuCard = card;
/** @deprecated Use `cardGrid` instead. */
export const pallattuCardGrid = cardGrid;
/** @deprecated Use `emptyState` instead. */
export const pallattuEmptyState = emptyState;
/** @deprecated Use `skeleton` instead. */
export const pallattuSkeleton = skeleton;
/** @deprecated Use `progress` instead. */
export const pallattuProgress = progress;
/** @deprecated Use `avatar` instead. */
export const pallattuAvatar = avatar;
/** @deprecated Use `avatarGroup` instead. */
export const pallattuAvatarGroup = avatarGroup;
/** @deprecated Use `descriptionList` instead. */
export const pallattuDescriptionList = descriptionList;
/** @deprecated Use `kbd` instead. */
export const pallattuKbd = kbd;
/** @deprecated Use `divider` instead. */
export const pallattuDivider = divider;
