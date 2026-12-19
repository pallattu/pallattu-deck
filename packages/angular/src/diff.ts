import {
  ChangeDetectionStrategy,
  Component,
  Input,
  NgZone,
  Optional,
  ViewChild,
  type AfterViewInit,
  type ElementRef,
  type OnChanges,
  type OnDestroy,
} from '@angular/core';
import { Diff, type DiffOptions } from '@pallattu/diff';

/** Standalone Angular component wrapping `@pallattu/diff`. */
@Component({
  selector: 'pallattu-diff-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div #host style="width:100%"></div>',
})
export class DiffComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() options?: DiffOptions;
  @ViewChild('host', { static: true }) hostRef?: ElementRef<HTMLDivElement>;

  private instance: Diff | null = null;

  constructor(@Optional() private readonly ngZone?: NgZone) {}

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

  getInstance(): Diff | null {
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
        this.instance = new Diff(host, opts);
      } else {
        this.instance.update(opts);
      }
    });
  }
}

/** @deprecated Use `DiffComponent` instead. */
export { DiffComponent as PallattuDiffComponent };
