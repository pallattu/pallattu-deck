import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { renderActionHtml, renderBadgeHtml } from './primitives.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiCarouselSlideSpec,
  UiCarouselSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiCarouselSlideSpec,
  UiCarouselSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiCarouselChangeEvent {
  index: number;
  slide: UiCarouselSlideSpec;
}

export interface CarouselOptions extends UiCarouselSpec {
  onSlideChange?: (event: UiCarouselChangeEvent) => void;
}

export interface CarouselHandle {
  goTo: (index: number) => void;
  next: () => void;
  previous: () => void;
  getActiveIndex: () => number;
  destroy: () => void;
}

export interface CarouselElementAttributes {
  'aria-label'?: string;
  loop?: boolean | string;
  'show-markers'?: boolean | string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let carouselCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a carousel specification before rendering or mounting.
 */
export function validateCarouselSpec(spec: UiCarouselSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'carousel', code: 'INVALID_OBJECT', message: 'Carousel spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'carousel.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'carousel.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.slides)) {
    issues.push({ path: 'carousel.slides', code: 'INVALID_ARRAY', message: 'slides must be an array.' });
    return { valid: false, issues };
  }
  const seen = new Set<string>();
  spec.slides.forEach((slide, idx) => {
    if (!isRecord(slide)) {
      issues.push({ path: `carousel.slides[${idx}]`, code: 'INVALID_OBJECT', message: 'Slide must be an object.' });
      return;
    }
    if (typeof slide.id !== 'string' || !slide.id.trim()) {
      issues.push({ path: `carousel.slides[${idx}].id`, code: 'REQUIRED_STRING', message: 'Slide id is required.' });
    } else if (seen.has(slide.id)) {
      issues.push({ path: `carousel.slides[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate slide id "${slide.id}".` });
    } else {
      seen.add(slide.id);
    }
    if (typeof slide.title !== 'string' || !slide.title.trim()) {
      issues.push({ path: `carousel.slides[${idx}].title`, code: 'REQUIRED_STRING', message: 'Slide title is required.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

/**
 * Pure helper computing the next slide index for sequential navigation.
 */
export function resolveCarouselStepIndex(
  currentIndex: number,
  delta: -1 | 1,
  total: number,
  loop: boolean,
): number {
  if (total <= 0) return 0;
  const clamped = Math.max(0, Math.min(total - 1, currentIndex));
  if (loop && total >= 3) {
    return (clamped + delta + total) % total;
  }
  return Math.max(0, Math.min(total - 1, clamped + delta));
}

/**
 * Renders an accessible scroll-snap carousel with previous/next controls and marker buttons.
 */
export function renderCarouselHtml(spec: UiCarouselSpec): string {
  const baseId = safeId(spec.id) ?? `pui-carousel-${++carouselCounter}`;
  const slides = Array.isArray(spec.slides) ? spec.slides : [];
  const total = slides.length;
  const loop = spec.loop !== false && total >= 3;
  const showMarkers = spec.showMarkers !== false && total > 1;
  const prevLabel = spec.previousLabel ?? 'Previous slide';
  const nextLabel = spec.nextLabel ?? 'Next slide';

  const slidesHtml = slides
    .map((slide, idx) => {
      const badgeHtml = slide.badge ? renderBadgeHtml(slide.badge) : '';
      const subHtml = slide.subtitle ? `<p class="pui-carousel-slide-sub">${escapeHtml(slide.subtitle)}</p>` : '';
      const bodyHtml = slide.body ? `<p class="pui-carousel-slide-body">${escapeHtml(slide.body)}</p>` : '';
      const metaHtml = Array.isArray(slide.meta) && slide.meta.length > 0
        ? `<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:0.82rem;color:var(--pui-text-muted);">${slide.meta
            .map((m) => `<span><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.value)}</span>`)
            .join('')}</div>`
        : '';
      const actionHtml = slide.action ? `<div>${renderActionHtml(slide.action)}</div>` : '';
      return (
        `<article${renderAttrs({
          class: 'pui-carousel-slide',
          role: 'group',
          'aria-roledescription': 'slide',
          'aria-label': `${idx + 1} of ${total}`,
          'data-pui-slide-idx': String(idx),
          'data-pui-slide-id': slide.id,
        })}>` +
        `<div class="pui-carousel-slide-top"><h3 class="pui-carousel-slide-title">${escapeHtml(slide.title)}</h3>${badgeHtml}</div>` +
        `${subHtml}${bodyHtml}${metaHtml}${actionHtml}</article>`
      );
    })
    .join('');

  const markersHtml = showMarkers
    ? `<nav class="pui-carousel-markers" aria-label="Choose a slide">` +
      slides
        .map((slide, idx) =>
          `<button${renderAttrs({
            type: 'button',
            class: 'pui-carousel-marker',
            'aria-label': slide.markerLabel ?? `Go to slide ${idx + 1}: ${slide.title}`,
            'aria-current': idx === 0 ? 'true' : undefined,
            'data-pui-carousel-marker': String(idx),
          })}></button>`,
        )
        .join('') +
      `</nav>`
    : '';

  const prevDisabled = !loop && total > 0 ? true : total <= 1 ? true : undefined;
  const nextDisabled = total <= 1 ? true : undefined;

  return (
    `<section${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-carousel',
      'aria-roledescription': 'carousel',
      'aria-label': spec.ariaLabel ?? 'Carousel',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-carousel': 'true',
      'data-pui-loop': loop ? 'true' : 'false',
    })}>` +
    `<div class="pui-carousel-header">` +
    `<span class="pui-slider-value" data-pui-carousel-counter="true">${total > 0 ? `Slide 1 of ${total}` : '0 slides'}</span>` +
    `<div class="pui-carousel-controls">` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn',
      'aria-label': prevLabel,
      disabled: prevDisabled,
      'data-pui-carousel-prev': 'true',
    })}>${renderUiIconSvg('chevronLeft', 15)}<span>Prev</span></button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn',
      'aria-label': nextLabel,
      disabled: nextDisabled,
      'data-pui-carousel-next': 'true',
    })}><span>Next</span>${renderUiIconSvg('chevronRight', 15)}</button>` +
    `</div></div>` +
    `<div class="pui-carousel-track" tabindex="0" role="group" aria-label="Slides" data-pui-carousel-track="true">${slidesHtml}</div>` +
    `${markersHtml}` +
    `<p class="pui-sr-only" role="status" aria-live="polite" data-pui-carousel-live="true"></p>` +
    `</section>`
  );
}

/**
 * Progressively enhances a rendered carousel with synchronized controls, markers, and live status.
 */
export function enhanceCarousel(
  root: HTMLElement,
  options?: {
    slides?: UiCarouselSlideSpec[];
    loop?: boolean;
    onSlideChange?: (event: UiCarouselChangeEvent) => void;
  },
): CarouselHandle {
  const section = root.matches('[data-pui-carousel]') ? root : root.querySelector<HTMLElement>('[data-pui-carousel]');
  const track = section?.querySelector<HTMLElement>('[data-pui-carousel-track]') ?? null;
  const prevBtn = section?.querySelector<HTMLButtonElement>('[data-pui-carousel-prev]') ?? null;
  const nextBtn = section?.querySelector<HTMLButtonElement>('[data-pui-carousel-next]') ?? null;
  const counterEl = section?.querySelector<HTMLElement>('[data-pui-carousel-counter]') ?? null;
  const liveEl = section?.querySelector<HTMLElement>('[data-pui-carousel-live]') ?? null;
  const slideEls = track ? Array.from(track.querySelectorAll<HTMLElement>('[data-pui-slide-idx]')) : [];
  const markerEls = section ? Array.from(section.querySelectorAll<HTMLButtonElement>('[data-pui-carousel-marker]')) : [];

  const total = slideEls.length;
  const loop = (options?.loop ?? (section?.getAttribute('data-pui-loop') !== 'false')) && total >= 3;
  let activeIndex = 0;
  let scrollTimer: number | null = null;

  const syncUi = (announce: boolean): void => {
    markerEls.forEach((btn, idx) => {
      if (idx === activeIndex) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    if (counterEl && total > 0) {
      counterEl.textContent = `Slide ${activeIndex + 1} of ${total}`;
    }
    if (!loop && prevBtn && nextBtn && total > 1) {
      const wasPrevFocused = document.activeElement === prevBtn;
      const wasNextFocused = document.activeElement === nextBtn;
      prevBtn.disabled = activeIndex <= 0;
      nextBtn.disabled = activeIndex >= total - 1;
      if (prevBtn.disabled && wasPrevFocused) nextBtn.focus();
      else if (nextBtn.disabled && wasNextFocused) prevBtn.focus();
    }
    if (announce && liveEl && total > 0) {
      const title = options?.slides?.[activeIndex]?.title;
      liveEl.textContent = title ? `Slide ${activeIndex + 1} of ${total}: ${title}` : `Slide ${activeIndex + 1} of ${total}`;
    }
  };

  const goTo = (index: number, notify = true): void => {
    if (total === 0) return;
    const bounded = Math.max(0, Math.min(total - 1, index));
    activeIndex = bounded;
    const targetSlide = slideEls[bounded];
    if (track && targetSlide && typeof track.scrollTo === 'function') {
      const left = Math.max(0, targetSlide.offsetLeft - track.offsetLeft);
      track.scrollTo({ left });
    }
    syncUi(notify);
    if (notify) {
      const slide = options?.slides?.[bounded] ?? {
        id: targetSlide?.getAttribute('data-pui-slide-id') ?? `slide-${bounded}`,
        title: targetSlide?.querySelector('.pui-carousel-slide-title')?.textContent ?? `Slide ${bounded + 1}`,
      };
      options?.onSlideChange?.({ index: bounded, slide });
    }
  };

  const onClick = (ev: Event): void => {
    const target = ev.target instanceof Element ? ev.target : null;
    if (target?.closest('[data-pui-carousel-prev]')) {
      goTo(resolveCarouselStepIndex(activeIndex, -1, total, loop));
      return;
    }
    if (target?.closest('[data-pui-carousel-next]')) {
      goTo(resolveCarouselStepIndex(activeIndex, 1, total, loop));
      return;
    }
    const marker = target?.closest<HTMLElement>('[data-pui-carousel-marker]');
    if (marker) {
      const idx = Number(marker.getAttribute('data-pui-carousel-marker'));
      if (Number.isFinite(idx)) goTo(idx);
    }
  };

  const computeNearestSlide = (): number => {
    if (!track || slideEls.length === 0) return activeIndex;
    const viewCenter = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = activeIndex;
    let bestDist = Infinity;
    slideEls.forEach((el, idx) => {
      const center = el.offsetLeft - track.offsetLeft + el.clientWidth / 2;
      const dist = Math.abs(center - viewCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const onSettled = (): void => {
    const nearest = computeNearestSlide();
    if (nearest !== activeIndex) {
      activeIndex = nearest;
      syncUi(true);
      const slide = options?.slides?.[nearest];
      if (slide) options.onSlideChange?.({ index: nearest, slide });
    }
  };

  const hasScrollEnd = typeof window !== 'undefined' && 'onscrollend' in window;
  const onScroll = (): void => {
    if (hasScrollEnd || typeof window === 'undefined') return;
    if (scrollTimer !== null) window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(onSettled, 120);
  };

  section?.addEventListener('click', onClick);
  if (hasScrollEnd) track?.addEventListener('scrollend', onSettled);
  else track?.addEventListener('scroll', onScroll, { passive: true });

  return {
    goTo: (idx) => goTo(idx, true),
    next: () => goTo(resolveCarouselStepIndex(activeIndex, 1, total, loop), true),
    previous: () => goTo(resolveCarouselStepIndex(activeIndex, -1, total, loop), true),
    getActiveIndex: () => activeIndex,
    destroy() {
      section?.removeEventListener('click', onClick);
      if (hasScrollEnd) track?.removeEventListener('scrollend', onSettled);
      else track?.removeEventListener('scroll', onScroll);
      if (scrollTimer !== null && typeof window !== 'undefined') window.clearTimeout(scrollTimer);
    },
  };
}

/**
 * Interactive controller wrapping SSR rendering and scroll/keyboard synchronization for Carousel.
 */
export class Carousel {
  private container: HTMLElement;
  private options: CarouselOptions;
  private handle: CarouselHandle | null = null;

  constructor(container: HTMLElement | string, options: CarouselOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('Carousel: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderCarouselHtml(this.options);
    this.handle = enhanceCarousel(this.container, {
      slides: this.options.slides,
      loop: this.options.loop,
      onSlideChange: this.options.onSlideChange,
    });
  }

  goTo(index: number): void {
    this.handle?.goTo(index);
  }

  next(): void {
    this.handle?.next();
  }

  previous(): void {
    this.handle?.previous();
  }

  getActiveIndex(): number {
    return this.handle ? this.handle.getActiveIndex() : 0;
  }

  update(nextOptions: Partial<CarouselOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class CarouselElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['aria-label', 'loop', 'show-markers', 'theme', 'dir', 'config'];
  }
  private _ctrl: Carousel | null = null;
  private _opts: CarouselOptions | null = null;
  set options(next: CarouselOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): CarouselOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiCarouselSpec>>(rawCfg) : null;
    const opts: CarouselOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      slides: this._opts?.slides ?? cfg?.slides ?? [],
      ...(this.getAttribute('aria-label') ? { ariaLabel: this.getAttribute('aria-label')! } : {}),
      ...(this.hasAttribute('loop') ? { loop: this.getAttribute('loop') !== 'false' } : {}),
      ...(this.hasAttribute('show-markers') ? { showMarkers: this.getAttribute('show-markers') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Carousel(this, opts);
  }
}

export function registerCarouselElement(tagName = 'pallattu-carousel'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, CarouselElement);
}

/** @deprecated Use `Carousel` instead. */
export { Carousel as PallattuCarousel };
/** @deprecated Use `CarouselElement` instead. */
export { CarouselElement as PallattuCarouselElement };
/** @deprecated Use `registerCarouselElement` instead. */
export { registerCarouselElement as registerPallattuCarouselElement };
/** @deprecated Use `CarouselOptions` instead. */
export type PallattuCarouselOptions = CarouselOptions;
/** @deprecated Use `CarouselHandle` instead. */
export type PallattuCarouselHandle = CarouselHandle;
/** @deprecated Use `CarouselElementAttributes` instead. */
export type PallattuCarouselElementAttributes = CarouselElementAttributes;
