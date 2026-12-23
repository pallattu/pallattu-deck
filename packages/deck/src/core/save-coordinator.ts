import { cloneConfig } from './config.js';
import type { DeckConfig, DeckSaveResult, DeckSaveStatus } from './types.js';

export interface SaveCoordinatorOptions {
  initialRevision: number;
  autosaveDelayMs: number;
  getConfig: () => DeckConfig;
  onSave?: (
    config: DeckConfig,
    meta: { revision: number }
  ) => void | DeckSaveResult | Promise<void | DeckSaveResult>;
  onStatusChange: (status: DeckSaveStatus) => void;
  onSaved: (config: DeckConfig) => void;
  onRevisionAccepted?: (revision: number) => void;
}

/**
 * Coordinates manual saves, debounced autosaves, generation tracking, and
 * out-of-order response reconciliation for PallattuDeck.
 */
export class SaveCoordinator {
  private options: SaveCoordinatorOptions;
  private status: DeckSaveStatus;
  private generation = 0;
  private savedGeneration = 0;
  private nextRequestId = 0;
  private latestAppliedRequestId = 0;
  private latestAppliedOutcome: 'none' | 'saved' | 'error' | 'conflict' = 'none';
  private latestAppliedError: string | undefined = undefined;
  private conflictActive = false;
  private conflictBaseRevision: number | null = null;
  private conflictRevision: number | null = null;
  private inFlightCount = 0;
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private lifecycleEpoch = 0;

  constructor(options: SaveCoordinatorOptions) {
    this.options = options;
    this.status = {
      status: 'clean',
      revision: Math.max(1, options.initialRevision),
    };
  }

  getStatus(): DeckSaveStatus {
    const snapshot: DeckSaveStatus = { ...this.status };
    if (this.conflictActive) {
      snapshot.baseRevision = this.conflictBaseRevision ?? this.status.revision;
      snapshot.conflictRevision = this.conflictRevision ?? this.status.revision;
      snapshot.draftConfig = cloneConfig(this.options.getConfig());
    }
    return snapshot;
  }

  resetForLoad(revision: number): void {
    this.lifecycleEpoch += 1;
    if (this.autosaveTimer !== null) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    this.inFlightCount = 0;
    this.generation = 0;
    this.savedGeneration = 0;
    this.latestAppliedRequestId = 0;
    this.latestAppliedOutcome = 'none';
    this.latestAppliedError = undefined;
    this.conflictActive = false;
    this.conflictBaseRevision = null;
    this.conflictRevision = null;
    this.status = {
      status: 'clean',
      revision: Math.max(1, revision),
    };
    this.options.onStatusChange(this.getStatus());
  }

  resolveConflict(options?: { revision?: number; keepDirty?: boolean }): void {
    if (!this.conflictActive) return;
    this.conflictActive = false;
    this.conflictBaseRevision = null;
    this.conflictRevision = null;
    this.latestAppliedOutcome = 'none';
    this.latestAppliedError = undefined;
    const nextRev =
      typeof options?.revision === 'number'
        ? Math.max(1, options.revision)
        : this.status.revision;
    if (options?.keepDirty === false) {
      this.savedGeneration = this.generation;
      this.status = {
        status: 'clean',
        revision: nextRev,
        lastSavedAt: this.status.lastSavedAt,
      };
    } else {
      this.generation = Math.max(this.generation, this.savedGeneration + 1);
      this.status = {
        status: 'dirty',
        revision: nextRev,
        lastSavedAt: this.status.lastSavedAt,
      };
    }
    this.options.onStatusChange(this.getStatus());
  }

  markDirty(): void {
    if (this.destroyed) return;
    this.generation += 1;
    if (this.conflictActive) {
      return;
    }
    this.latestAppliedOutcome = 'none';
    this.latestAppliedError = undefined;
    if (this.inFlightCount === 0) {
      this.status = {
        ...this.status,
        status: 'dirty',
        error: undefined,
      };
      this.options.onStatusChange(this.getStatus());
    }
    this.scheduleAutosave();
  }

  private scheduleAutosave(): void {
    if (this.destroyed || this.conflictActive) return;
    if (this.options.autosaveDelayMs <= 0 || !this.options.onSave) return;
    if (this.autosaveTimer !== null) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => {
      this.autosaveTimer = null;
      if (this.destroyed || this.conflictActive) return;
      if (this.generation > this.savedGeneration && this.inFlightCount === 0) {
        void this.save().catch(() => {});
      }
    }, this.options.autosaveDelayMs);
  }

  private settleWhenIdle(): void {
    if (this.destroyed || this.inFlightCount > 0) return;
    if (this.conflictActive) return;
    if (this.latestAppliedOutcome === 'error') {
      this.status = {
        status: 'error',
        revision: this.status.revision,
        error: this.latestAppliedError ?? 'Save failed.',
        lastSavedAt: this.status.lastSavedAt,
      };
      this.options.onStatusChange(this.getStatus());
      return;
    }
    const hasNewerEdits = this.generation > this.savedGeneration;
    this.status = {
      status: hasNewerEdits ? 'dirty' : 'saved',
      revision: this.status.revision,
      error: undefined,
      lastSavedAt: this.status.lastSavedAt,
    };
    this.options.onStatusChange(this.getStatus());
    if (hasNewerEdits) {
      this.scheduleAutosave();
    }
  }

  async save(): Promise<DeckConfig> {
    if (this.destroyed) throw new Error('Cannot save a destroyed deck. Mount it before saving.');
    if (this.conflictActive) {
      if (this.autosaveTimer !== null) {
        clearTimeout(this.autosaveTimer);
        this.autosaveTimer = null;
      }
      return { ...this.options.getConfig(), revision: this.status.revision };
    }

    const epoch = this.lifecycleEpoch;
    if (this.autosaveTimer !== null) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }

    const baseConfig = this.options.getConfig();
    const targetGeneration = this.generation;
    const requestId = ++this.nextRequestId;
    const baseRevision = this.status.revision;
    const configToSave: DeckConfig = { ...baseConfig, revision: baseRevision };

    this.inFlightCount += 1;
    this.status = {
      ...this.status,
      status: 'saving',
      error: undefined,
    };
    this.options.onStatusChange(this.getStatus());

    if (!this.options.onSave) {
      this.inFlightCount = Math.max(0, this.inFlightCount - 1);
      if (this.destroyed || epoch !== this.lifecycleEpoch) return configToSave;
      const nextRevision = Math.max(this.status.revision, baseRevision + 1);
      this.latestAppliedRequestId = Math.max(this.latestAppliedRequestId, requestId);
      this.latestAppliedOutcome = 'saved';
      this.latestAppliedError = undefined;
      this.savedGeneration = Math.max(this.savedGeneration, targetGeneration);
      const hasNewerEdits = this.generation > this.savedGeneration;
      this.status = {
        status: hasNewerEdits ? 'dirty' : 'saved',
        revision: nextRevision,
        lastSavedAt: Date.now(),
      };
      this.options.onRevisionAccepted?.(nextRevision);
      this.options.onStatusChange(this.getStatus());
      const savedSnapshot = { ...configToSave, revision: nextRevision };
      this.options.onSaved(savedSnapshot);
      return savedSnapshot;
    }

    try {
      const res = await this.options.onSave(configToSave, { revision: baseRevision });
      if (this.destroyed || epoch !== this.lifecycleEpoch) return configToSave;
      this.inFlightCount = Math.max(0, this.inFlightCount - 1);

      // Ignore stale out-of-order responses from earlier save requests, but settle once all finish
      if (requestId < this.latestAppliedRequestId) {
        if (this.inFlightCount === 0) {
          this.settleWhenIdle();
        }
        return { ...configToSave, revision: this.status.revision };
      }
      this.latestAppliedRequestId = requestId;

      if (res && typeof res === 'object' && res.conflict) {
        if (this.autosaveTimer !== null) {
          clearTimeout(this.autosaveTimer);
          this.autosaveTimer = null;
        }
        this.conflictActive = true;
        this.conflictBaseRevision = baseRevision;
        this.conflictRevision =
          typeof res.revision === 'number' ? res.revision : baseRevision;
        this.latestAppliedOutcome = 'conflict';
        this.latestAppliedError = 'Save conflict detected.';
        this.status = {
          status: 'conflict',
          revision: baseRevision,
          error: 'Save conflict detected.',
          lastSavedAt: this.status.lastSavedAt,
        };
        this.options.onStatusChange(this.getStatus());
        return { ...configToSave, revision: baseRevision };
      }

      const rawNext =
        res && typeof res === 'object' && typeof res.revision === 'number'
          ? res.revision
          : baseRevision + 1;
      const nextRevision = Math.max(this.status.revision, rawNext);
      this.savedGeneration = Math.max(this.savedGeneration, targetGeneration);
      this.latestAppliedOutcome = 'saved';
      this.latestAppliedError = undefined;

      const hasNewerEdits = this.generation > this.savedGeneration;
      const nextStatus: DeckSaveStatus['status'] =
        this.inFlightCount > 0 ? 'saving' : hasNewerEdits ? 'dirty' : 'saved';

      this.status = {
        status: nextStatus,
        revision: nextRevision,
        lastSavedAt: Date.now(),
      };
      this.options.onRevisionAccepted?.(nextRevision);
      this.options.onStatusChange(this.getStatus());
      const savedSnapshot = { ...configToSave, revision: nextRevision };
      this.options.onSaved(savedSnapshot);

      if (hasNewerEdits && this.inFlightCount === 0 && !this.conflictActive) {
        this.scheduleAutosave();
      }
      return savedSnapshot;
    } catch (err) {
      if (this.destroyed || epoch !== this.lifecycleEpoch) throw err;
      this.inFlightCount = Math.max(0, this.inFlightCount - 1);
      if (requestId >= this.latestAppliedRequestId) {
        this.latestAppliedRequestId = requestId;
        this.latestAppliedOutcome = 'error';
        this.latestAppliedError = err instanceof Error ? err.message : String(err);
        if (this.inFlightCount === 0) {
          this.settleWhenIdle();
        }
      } else if (this.inFlightCount === 0) {
        this.settleWhenIdle();
      }
      throw err;
    }
  }

  resume(): void {
    if (!this.destroyed) return;
    this.destroyed = false;
    if (this.generation > this.savedGeneration && !this.conflictActive) {
      this.scheduleAutosave();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.lifecycleEpoch += 1;
    this.inFlightCount = 0;
    if (this.status.status === 'saving') {
      this.status = {
        ...this.status,
        status: this.generation > this.savedGeneration ? 'dirty' : 'clean',
      };
    }
    if (this.autosaveTimer !== null) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
  }
}
