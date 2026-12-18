import type { FlowSnapshot } from './ui-types.js';
import { cloneFlowSnapshot } from './ui-types.js';

export class FlowHistoryStack {
  private readonly maxEntries: number;
  private past: FlowSnapshot[] = [];
  private future: FlowSnapshot[] = [];
  private savedFuture: FlowSnapshot[] | null = null;

  constructor(maxEntries = 100) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  push(snapshot: FlowSnapshot): void {
    this.savedFuture = null;
    this.past.push(cloneFlowSnapshot(snapshot));
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.future = [];
  }

  pushTentative(snapshot: FlowSnapshot): void {
    this.savedFuture = [...this.future];
    this.past.push(cloneFlowSnapshot(snapshot));
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.future = [];
  }

  commitTentative(): void {
    this.savedFuture = null;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(current: FlowSnapshot): FlowSnapshot | null {
    this.savedFuture = null;
    const previous = this.past.pop();
    if (!previous) return null;
    this.future.push(cloneFlowSnapshot(current));
    return cloneFlowSnapshot(previous);
  }

  redo(current: FlowSnapshot): FlowSnapshot | null {
    this.savedFuture = null;
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneFlowSnapshot(current));
    return cloneFlowSnapshot(next);
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.savedFuture = null;
  }

  discardLast(): void {
    this.past.pop();
    if (this.savedFuture !== null) {
      this.future = this.savedFuture;
      this.savedFuture = null;
    }
  }

  size(): { past: number; future: number } {
    return { past: this.past.length, future: this.future.length };
  }
}
