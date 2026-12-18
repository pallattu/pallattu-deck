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
import { PallattuFlow, type PallattuFlowOptions } from '@pallattu/flow';

function normalizeFlowUpdateOptions(options: PallattuFlowOptions): Partial<PallattuFlowOptions> {
  return {
    ...options,
    sequence: options.sequence,
    gitGraph: options.gitGraph,
    timeline: options.timeline,
    journey: options.journey,
    packet: options.packet,
    quadrant: options.quadrant,
    timing: options.timing,
    layoutMode: options.layoutMode,
    diagramKind: options.diagramKind,
    onChange: options.onChange,
    onSelect: options.onSelect,
    onConnect: options.onConnect,
    onViewportChange: options.onViewportChange,
    onFullscreenChange: options.onFullscreenChange,
    onError: options.onError,
  };
}

/** Standalone Angular component wrapping `@pallattu/flow`. */
@Component({
  selector: 'pallattu-flow-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div #host style="width:100%"></div>',
})
export class PallattuFlowComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() options?: PallattuFlowOptions;
  @ViewChild('host', { static: true }) hostRef?: ElementRef<HTMLDivElement>;

  private instance: PallattuFlow | null = null;

  constructor(@Optional() private readonly ngZone?: NgZone) {}

  ngAfterViewInit(): void {
    this.mountOrUpdate();
  }

  ngOnChanges(): void {
    if (!this.hostRef?.nativeElement) return;
    if (this.instance && this.options) {
      const next = normalizeFlowUpdateOptions(this.options);
      this.runOutside(() => this.instance?.update(next));
    } else if (!this.instance && this.options) {
      this.mountOrUpdate();
    }
  }

  ngOnDestroy(): void {
    this.instance?.destroy();
    this.instance = null;
  }

  getInstance(): PallattuFlow | null {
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
        this.instance = new PallattuFlow(host, opts);
      } else {
        this.instance.update(opts);
      }
    });
  }
}
