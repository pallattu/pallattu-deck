export const UI_SCHEMA_VERSION = 1 as const;

export type UiTheme = 'light' | 'dark';

export type UiTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';

export type UiDirection = 'ltr' | 'rtl';

export interface UiValidationIssue {
  path: string;
  code: string;
  message: string;
}

export interface UiValidationResult {
  valid: boolean;
  issues: UiValidationIssue[];
}

export type UiBadgeIconName = 'check' | 'info' | 'warning' | 'error' | 'clock' | 'dot';

export type UiEmptyStateIconName = 'inbox' | 'search' | 'folder' | 'shield' | 'calendar' | 'board';

export type UiIconName =
  | UiBadgeIconName
  | UiEmptyStateIconName
  | 'trendUp'
  | 'trendDown'
  | 'trendFlat'
  | 'chevronDown'
  | 'chevronRight'
  | 'close'
  | 'moreHorizontal'
  | 'grip'
  | 'arrowLeft'
  | 'arrowRight'
  | 'copy'
  | 'upload'
  | 'menu'
  | 'panelLeft'
  | 'help'
  | 'file'
  | 'chevronLeft'
  | 'moreVertical'
  | 'star'
  | 'palette'
  | 'lock';

export interface UiActionSpec {
  id?: string;
  label: string;
  href?: string;
  formAction?: string;
  formMethod?: 'get' | 'post';
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  ariaLabel?: string;
  dataAction?: string;
}

export interface UiBadgeSpec {
  label: string;
  tone?: UiTone;
  variant?: 'subtle' | 'solid' | 'outline';
  dot?: boolean;
  icon?: UiBadgeIconName;
  size?: 'sm' | 'md';
  id?: string;
  ariaLabel?: string;
}

export interface UiCalloutSpec {
  title?: string;
  body: string;
  tone?: UiTone;
  role?: 'status' | 'alert' | 'note';
  action?: UiActionSpec;
  id?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiStatItemSpec {
  id?: string;
  label: string;
  value: string;
  delta?: string;
  deltaDirection?: 'up' | 'down' | 'flat';
  tone?: UiTone;
  caption?: string;
  href?: string;
}

export interface UiStatStripSpec {
  items: UiStatItemSpec[];
  columns?: number;
  ariaLabel?: string;
  id?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiEmptyStateSpec {
  title: string;
  description?: string;
  icon?: UiEmptyStateIconName;
  primaryAction?: UiActionSpec;
  secondaryAction?: UiActionSpec;
  id?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiCardMetaItem {
  label: string;
  value: string;
  tone?: UiTone;
}

export interface UiCardSpec {
  id?: string;
  title: string;
  subtitle?: string;
  body?: string;
  href?: string;
  badge?: UiBadgeSpec;
  meta?: UiCardMetaItem[];
  actions?: UiActionSpec[];
  tone?: UiTone;
}

export interface UiCardGridSpec {
  cards: UiCardSpec[];
  columns?: number;
  minColumnWidth?: number;
  ariaLabel?: string;
  emptyState?: UiEmptyStateSpec;
  id?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiThemeTokens {
  bg: string;
  surface: string;
  surfaceSubtle: string;
  surfaceRaised: string;
  surfaceOverlay: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSurface: string;
  accentText: string;
  accentContrast: string;
  focus: string;
  successSurface: string;
  successText: string;
  successBorder: string;
  warningSurface: string;
  warningText: string;
  warningBorder: string;
  dangerSurface: string;
  dangerText: string;
  dangerBorder: string;
  infoSurface: string;
  infoText: string;
  infoBorder: string;
  radius: string;
  radiusSm: string;
  radiusLg: string;
  fontSans: string;
  fontMono: string;
  shadowSm: string;
  shadowMd: string;
  durationFast: string;
  durationNormal: string;
  easeStandard: string;
}

export interface UiHostPaletteInput {
  canvas?: string;
  surface?: string;
  surfaceSubtle?: string;
  surfaceRaised?: string;
  surfaceOverlay?: string;
  text?: string;
  muted?: string;
  border?: string;
  inputBorder?: string;
  accent?: string;
  accentSurface?: string;
  accentText?: string;
  accentContrast?: string;
  focus?: string;
  successSurface?: string;
  successText?: string;
  warningSurface?: string;
  warningText?: string;
  dangerSurface?: string;
  dangerText?: string;
  infoSurface?: string;
  infoText?: string;
  radius?: number | string;
  font?: string;
}

export interface UiTabItemSpec {
  id: string;
  label: string;
  content: string;
  badge?: string;
  disabled?: boolean;
  href?: string;
}

export interface UiTabsSpec {
  id?: string;
  ariaLabel?: string;
  items: UiTabItemSpec[];
  activeId?: string;
  activation?: 'automatic' | 'manual';
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiAccordionItemSpec {
  id: string;
  summary: string;
  content: string;
  open?: boolean;
  disabled?: boolean;
}

export interface UiAccordionSpec {
  id?: string;
  heading?: string;
  ariaLabel?: string;
  items: UiAccordionItemSpec[];
  exclusive?: boolean;
  groupName?: string;
  showToggleAll?: boolean;
  expandAllLabel?: string;
  collapseAllLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiStepStatus = 'completed' | 'current' | 'upcoming' | 'error';

export interface UiStepItemSpec {
  id: string;
  label: string;
  description?: string;
  status?: UiStepStatus;
  href?: string;
  disabled?: boolean;
}

export interface UiStepperSpec {
  id?: string;
  ariaLabel?: string;
  steps: UiStepItemSpec[];
  activeId?: string;
  orientation?: 'horizontal' | 'vertical';
  interactive?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiDialogVariant = 'modal' | 'drawer-end' | 'drawer-start';

export type UiDialogClosedBy = 'any' | 'closerequest' | 'none';

export interface UiDialogSpec {
  id?: string;
  title: string;
  body: string;
  variant?: UiDialogVariant;
  closedBy?: UiDialogClosedBy;
  triggerLabel?: string;
  triggerVariant?: UiActionSpec['variant'];
  closeLabel?: string;
  primaryAction?: UiActionSpec & { returnValue?: string; autofocus?: boolean };
  secondaryAction?: UiActionSpec & { returnValue?: string; autofocus?: boolean };
  open?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiMenuItemKind = 'action' | 'link' | 'checkbox' | 'radio' | 'separator';

export interface UiMenuItemSpec {
  id: string;
  kind?: UiMenuItemKind;
  label?: string;
  icon?: UiIconName;
  href?: string;
  formAction?: string;
  formMethod?: 'get' | 'post';
  shortcut?: string;
  checked?: boolean;
  group?: string;
  danger?: boolean;
  disabled?: boolean;
}

export interface UiMenuSpec {
  id?: string;
  triggerLabel: string;
  triggerVariant?: UiActionSpec['variant'];
  ariaLabel?: string;
  items: UiMenuItemSpec[];
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiToastPosition = 'top-end' | 'bottom-end' | 'bottom-center';

export interface UiToastSpec {
  id?: string;
  title?: string;
  message: string;
  tone?: UiTone;
  durationMs?: number;
  persistent?: boolean;
  action?: UiActionSpec;
  closeLabel?: string;
}

export interface UiToastRegionSpec {
  id?: string;
  ariaLabel?: string;
  position?: UiToastPosition;
  maxVisible?: number;
  initialToasts?: UiToastSpec[];
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiKanbanMoveReason =
  | 'OK'
  | 'NOT_FOUND'
  | 'INVALID_COLUMN'
  | 'SAME_POSITION'
  | 'WIP_LIMIT_REACHED'
  | 'TRANSITION_BLOCKED';

export interface UiKanbanColumnSpec {
  id: string;
  title: string;
  tone?: UiTone;
  wipLimit?: number;
  collapsed?: boolean;
  allowedTransitions?: string[];
}

export interface UiKanbanCardSpec {
  id: string;
  columnId: string;
  title: string;
  subtitle?: string;
  description?: string;
  tone?: UiTone;
  badge?: string;
  assignee?: string;
  tags?: string[];
  href?: string;
  moveFormAction?: string;
}

export interface UiKanbanSpec {
  id?: string;
  ariaLabel?: string;
  columns: UiKanbanColumnSpec[];
  cards: UiKanbanCardSpec[];
  enforceWipLimit?: boolean;
  allowDrag?: boolean;
  allowColumnCollapse?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiCalendarView = 'month' | 'week' | 'day' | 'agenda';

export interface UiCalendarEventSpec {
  id: string;
  title: string;
  start: string;
  end?: string;
  startTime?: string;
  endTime?: string;
  allDay?: boolean;
  tone?: UiTone;
  location?: string;
  description?: string;
  badge?: string;
  href?: string;
}

export interface UiCalendarSpec {
  id?: string;
  ariaLabel?: string;
  view?: UiCalendarView;
  focusDate?: string;
  selectedDate?: string;
  today?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  locale?: string;
  dir?: UiDirection;
  theme?: UiTheme;
  events: UiCalendarEventSpec[];
  maxEventsPerDay?: number;
  allowReschedule?: boolean;
}

export interface UiTimelineItemSpec {
  id: string;
  title: string;
  timestamp: string;
  dateGroup?: string;
  description?: string;
  actor?: string;
  category?: string;
  tone?: UiTone;
  icon?: UiIconName;
  href?: string;
  metadata?: Array<{ label: string; value: string }>;
}

export interface UiTimelineSpec {
  id?: string;
  ariaLabel?: string;
  items: UiTimelineItemSpec[];
  activeCategory?: string | null;
  groupByDate?: boolean;
  emptyTitle?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiCommandItemSpec {
  id: string;
  label: string;
  subtitle?: string;
  group?: string;
  keywords?: string[];
  shortcut?: string;
  icon?: UiIconName;
  href?: string;
  disabled?: boolean;
}

export interface UiCommandSpec {
  id?: string;
  title?: string;
  placeholder?: string;
  triggerLabel?: string;
  triggerVariant?: UiActionSpec['variant'];
  emptyMessage?: string;
  items: UiCommandItemSpec[];
  open?: boolean;
  globalShortcut?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiSplitOrientation = 'horizontal' | 'vertical';

export interface UiSplitPaneSpec {
  id?: string;
  ariaLabel?: string;
  orientation?: UiSplitOrientation;
  initialRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  step?: number;
  largeStep?: number;
  collapsible?: boolean;
  storageKey?: string;
  primaryTitle?: string;
  secondaryTitle?: string;
  primaryText?: string;
  secondaryText?: string;
  primaryHtml?: string;
  secondaryHtml?: string;
  minHeight?: number;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiDatePickerMode = 'single' | 'range';

export interface UiDateRangeValue {
  start: string | null;
  end: string | null;
}

export interface UiDatePresetSpec {
  id: string;
  label: string;
  start?: string;
  end?: string;
  relativeDays?: number;
  direction?: 'past' | 'future';
}

export interface UiDatePickerSpec {
  id?: string;
  label?: string;
  name?: string;
  mode?: UiDatePickerMode;
  value?: string | null;
  range?: UiDateRangeValue;
  minDate?: string;
  maxDate?: string;
  today?: string;
  focusDate?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  locale?: string;
  presets?: UiDatePresetSpec[];
  placeholder?: string;
  clearable?: boolean;
  open?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiComboboxOptionSpec {
  value: string;
  label: string;
  description?: string;
  group?: string;
  keywords?: string[];
  disabled?: boolean;
}

export interface UiComboboxSpec {
  id?: string;
  label?: string;
  name?: string;
  placeholder?: string;
  emptyMessage?: string;
  multiple?: boolean;
  values?: string[];
  value?: string | null;
  options: UiComboboxOptionSpec[];
  itemHeight?: number;
  viewportHeight?: number;
  open?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiTreeNodeSpec {
  id: string;
  label: string;
  icon?: UiIconName;
  badge?: string;
  disabled?: boolean;
  children?: UiTreeNodeSpec[];
}

export interface UiTreeSpec {
  id?: string;
  ariaLabel?: string;
  nodes: UiTreeNodeSpec[];
  expandedIds?: string[];
  selectedIds?: string[];
  selectionMode?: 'single' | 'multiple';
  itemHeight?: number;
  viewportHeight?: number;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiSkeletonVariant = 'text' | 'card' | 'chart' | 'table-row';

export interface UiSkeletonSpec {
  id?: string;
  variant?: UiSkeletonVariant;
  lines?: number;
  rows?: number;
  columns?: number;
  ariaLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiProgressSpec {
  id?: string;
  label?: string;
  value?: number;
  max?: number;
  indeterminate?: boolean;
  variant?: 'linear' | 'circular';
  tone?: UiTone;
  showValue?: boolean;
  ariaLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiAvatarSize = 'sm' | 'md' | 'lg';
export type UiAvatarStatus = 'online' | 'away' | 'busy' | 'offline';

export interface UiAvatarSpec {
  id?: string;
  name: string;
  src?: string;
  alt?: string;
  size?: UiAvatarSize;
  status?: UiAvatarStatus;
  tone?: UiTone;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiAvatarGroupSpec {
  id?: string;
  avatars: UiAvatarSpec[];
  max?: number;
  size?: UiAvatarSize;
  ariaLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiSwitchSpec {
  id?: string;
  name?: string;
  label: string;
  description?: string;
  checked?: boolean;
  disabled?: boolean;
  value?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiDescriptionListItemSpec {
  term: string;
  description: string;
  tone?: UiTone;
  mono?: boolean;
}

export interface UiDescriptionListSpec {
  id?: string;
  items: UiDescriptionListItemSpec[];
  columns?: 1 | 2 | 3;
  striped?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiCodeSnippetSpec {
  id?: string;
  code: string;
  language?: string;
  label?: string;
  copyLabel?: string;
  copiedLabel?: string;
  inline?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiPopoverPlacement = 'top' | 'bottom' | 'start' | 'end';

export interface UiPopoverSpec {
  id?: string;
  triggerLabel: string;
  triggerVariant?: UiActionSpec['variant'];
  title?: string;
  body: string;
  placement?: UiPopoverPlacement;
  open?: boolean;
  ariaLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiTooltipSpec {
  id?: string;
  triggerLabel: string;
  triggerAriaLabel?: string;
  triggerVariant?: UiActionSpec['variant'];
  content: string;
  placement?: UiPopoverPlacement;
  toggletip?: boolean;
  delayMs?: number;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiSegmentedOptionSpec {
  id: string;
  label: string;
  icon?: UiIconName;
  badge?: string;
  disabled?: boolean;
}

export interface UiSegmentedSpec {
  id?: string;
  ariaLabel?: string;
  options: UiSegmentedOptionSpec[];
  value?: string | string[];
  multiple?: boolean;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiChipItemSpec {
  id: string;
  label: string;
  selected?: boolean;
  removable?: boolean;
  tone?: UiTone;
  disabled?: boolean;
}

export interface UiChipGroupSpec {
  id?: string;
  ariaLabel?: string;
  items: UiChipItemSpec[];
  selectable?: boolean;
  clearAllLabel?: string;
  showClearAll?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiBreadcrumbItemSpec {
  id?: string;
  label: string;
  href?: string;
  current?: boolean;
}

export interface UiBreadcrumbsSpec {
  id?: string;
  ariaLabel?: string;
  items: UiBreadcrumbItemSpec[];
  maxItems?: number;
  expandLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiPaginationSpec {
  id?: string;
  ariaLabel?: string;
  page: number;
  totalPages?: number;
  totalItems?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  siblingCount?: number;
  showFirstLast?: boolean;
  hrefTemplate?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiSliderTickSpec {
  value: number;
  label?: string;
}

export interface UiSliderSpec {
  id?: string;
  label: string;
  name?: string;
  mode?: 'single' | 'range';
  min?: number;
  max?: number;
  step?: number;
  value?: number;
  range?: [number, number];
  unit?: string;
  showValue?: boolean;
  ticks?: UiSliderTickSpec[];
  disabled?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export type UiFileUploadStatus = 'queued' | 'uploading' | 'done' | 'error';

export interface UiFileUploadItemSpec {
  id: string;
  name: string;
  size: number;
  type?: string;
  status: UiFileUploadStatus;
  progress?: number;
  error?: string;
}

export interface UiFileUploadSpec {
  id?: string;
  label?: string;
  description?: string;
  buttonLabel?: string;
  accept?: string[];
  multiple?: boolean;
  maxFileSize?: number;
  maxFiles?: number;
  disabled?: boolean;
  files?: UiFileUploadItemSpec[];
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiNavItemSpec {
  id: string;
  label: string;
  href?: string;
  icon?: UiIconName;
  badge?: string;
  active?: boolean;
  disabled?: boolean;
}

export interface UiNavGroupSpec {
  id: string;
  label: string;
  collapsible?: boolean;
  collapsed?: boolean;
  items: UiNavItemSpec[];
}

export interface UiAppShellSpec {
  id?: string;
  brandTitle: string;
  brandHref?: string;
  headerSubtitle?: string;
  skipToContentLabel?: string;
  navAriaLabel?: string;
  navGroups: UiNavGroupSpec[];
  activeNavId?: string;
  collapsed?: boolean;
  mobileOpen?: boolean;
  mainHtml?: string;
  mainText?: string;
  minHeight?: number;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiKbdSpec {
  id?: string;
  keys: string[];
  separator?: string;
  size?: 'sm' | 'md';
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiDividerSpec {
  id?: string;
  label?: string;
  orientation?: 'horizontal' | 'vertical';
  align?: 'start' | 'center' | 'end';
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiBannerSpec {
  id?: string;
  title?: string;
  message: string;
  tone?: UiTone;
  icon?: UiIconName;
  action?: UiActionSpec;
  dismissible?: boolean;
  dismissLabel?: string;
  sticky?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiCarouselSlideSpec {
  id: string;
  title: string;
  subtitle?: string;
  body?: string;
  badge?: UiBadgeSpec;
  meta?: { label: string; value: string }[];
  action?: UiActionSpec;
  markerLabel?: string;
}

export interface UiCarouselSpec {
  id?: string;
  ariaLabel?: string;
  slides: UiCarouselSlideSpec[];
  loop?: boolean;
  showMarkers?: boolean;
  previousLabel?: string;
  nextLabel?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiToolbarItemSpec {
  id: string;
  label: string;
  icon?: UiIconName;
  iconOnly?: boolean;
  kind?: 'action' | 'toggle';
  pressed?: boolean;
  disabled?: boolean;
  shortcut?: string;
}

export interface UiToolbarGroupSpec {
  id: string;
  ariaLabel: string;
  exclusive?: boolean;
  items: UiToolbarItemSpec[];
}

export interface UiToolbarSpec {
  id?: string;
  ariaLabel?: string;
  ariaControls?: string;
  orientation?: 'horizontal' | 'vertical';
  groups: UiToolbarGroupSpec[];
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiContextMenuSpec {
  id?: string;
  targetTitle: string;
  targetDescription?: string;
  triggerAriaLabel?: string;
  menuAriaLabel?: string;
  items: UiMenuItemSpec[];
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiRatingSpec {
  id?: string;
  name?: string;
  label: string;
  value?: number;
  max?: number;
  step?: 0.5 | 1;
  readOnly?: boolean;
  average?: number;
  showValue?: boolean;
  disabled?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiOtpInputSpec {
  id?: string;
  name?: string;
  label: string;
  hint?: string;
  length?: number;
  value?: string;
  alphanumeric?: boolean;
  submitLabel?: string;
  formAction?: string;
  webOtp?: boolean;
  disabled?: boolean;
  required?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiColorSwatchSpec {
  value: string;
  label: string;
}

export interface UiColorPickerSpec {
  id?: string;
  name?: string;
  label: string;
  value?: string;
  swatches?: UiColorSwatchSpec[];
  showHexInput?: boolean;
  showNativePicker?: boolean;
  showContrast?: boolean;
  disabled?: boolean;
  theme?: UiTheme;
  dir?: UiDirection;
}

export interface UiTransferItemSpec {
  id: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface UiTransferSpec {
  id?: string;
  ariaLabel?: string;
  availableTitle?: string;
  selectedTitle?: string;
  items: UiTransferItemSpec[];
  selectedIds?: string[];
  searchable?: boolean;
  searchPlaceholder?: string;
  theme?: UiTheme;
  dir?: UiDirection;
}
