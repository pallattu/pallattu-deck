import type { DataEngine } from '@pallattu/data';
import { cloneConfig } from './config.js';
import { resolveQueryWithParameters } from './parameters.js';
import type {
  AsyncDatasetDefinition,
  DatasetDefinition,
  DatasetRow,
  DeckConfig,
  DeckParameterValue,
  FieldSchema,
  FilterRule,
  QueryResult,
  QuerySpec,
  RegisteredDataset,
} from './types.js';

export interface DeckDataFacadeDeps {
  dataEngine: DataEngine;
  getConfig: () => DeckConfig;
  getParameterValues: () => Record<string, DeckParameterValue>;
  isMounted: () => boolean;
  onAsyncDistinctLoaded: () => void;
}

/** Coordinates sync/async datasets, distinct-value loading, TTL query caching, and filter scoping. */
export class DeckDataFacade {
  private asyncSourcesMeta = new Map<string, AsyncDatasetDefinition>();
  private asyncDistinctCache = new Map<string, unknown[]>();
  private asyncDistinctInFlight = new Set<string>();
  private asyncQueryCache = new Map<string, { expiresAt: number; result: QueryResult }>();
  private sourceGenerations = new Map<string, number>();
  private cacheEpochs = new Map<string, number>();
  private globalCacheEpoch = 0;
  private deps: DeckDataFacadeDeps;

  constructor(deps: DeckDataFacadeDeps) {
    this.deps = deps;
  }

  private bumpSourceGeneration(datasetId: string): number {
    const next = (this.sourceGenerations.get(datasetId) ?? 0) + 1;
    this.sourceGenerations.set(datasetId, next);
    return next;
  }

  private bumpCacheEpoch(datasetId?: string): void {
    if (!datasetId) {
      this.globalCacheEpoch += 1;
      return;
    }
    const next = (this.cacheEpochs.get(datasetId) ?? 0) + 1;
    this.cacheEpochs.set(datasetId, next);
  }

  private getSourceToken(datasetId: string): {
    sourceGen: number;
    cacheEpoch: number;
    globalEpoch: number;
  } {
    return {
      sourceGen: this.sourceGenerations.get(datasetId) ?? 0,
      cacheEpoch: this.cacheEpochs.get(datasetId) ?? 0,
      globalEpoch: this.globalCacheEpoch,
    };
  }

  hasAsyncMeta(datasetId: string): boolean {
    return this.asyncSourcesMeta.has(datasetId);
  }

  listAsyncIds(): string[] {
    return Array.from(this.asyncSourcesMeta.keys());
  }

  getDatasetSchemas(): Record<string, FieldSchema[]> {
    const datasetSchemas: Record<string, FieldSchema[]> = {};
    for (const ds of this.deps.dataEngine.listDatasets()) {
      datasetSchemas[ds.id] = ds.schema;
    }
    for (const [id, meta] of this.asyncSourcesMeta.entries()) {
      if (meta.schema && meta.schema.length > 0) {
        datasetSchemas[id] = meta.schema;
      }
    }
    return datasetSchemas;
  }

  registerDataset(dataset: DatasetDefinition): RegisteredDataset {
    this.asyncSourcesMeta.delete(dataset.id);
    this.bumpSourceGeneration(dataset.id);
    this.invalidateAsyncCache(dataset.id);
    return this.deps.dataEngine.registerDataset(dataset);
  }

  registerAsyncSource(source: AsyncDatasetDefinition): void {
    if (!source.id || source.id.trim() === '') {
      throw new Error('Async source must have a non-empty "id".');
    }
    this.bumpSourceGeneration(source.id);
    this.invalidateAsyncCache(source.id);
    this.asyncSourcesMeta.set(source.id, {
      ...source,
      name: source.name ?? source.id,
      schema: source.schema ? [...source.schema] : [],
    });
    this.deps.dataEngine.registerAsyncSource(source.id, source.query);
  }

  removeDataset(id: string): boolean {
    const hadMeta = this.asyncSourcesMeta.delete(id);
    this.bumpSourceGeneration(id);
    this.invalidateAsyncCache(id);
    const removedEngine = this.deps.dataEngine.removeDataset(id);
    return removedEngine || hadMeta;
  }

  isAsyncDataset(datasetId: string): boolean {
    return this.deps.dataEngine.hasAsyncSource(datasetId);
  }

  invalidateAsyncCache(datasetId?: string): void {
    this.bumpCacheEpoch(datasetId);
    this.clearAsyncDistinctCache(datasetId);
    if (!datasetId) {
      this.asyncQueryCache.clear();
      return;
    }
    const prefix = `${datasetId}::`;
    for (const key of [...this.asyncQueryCache.keys()]) {
      if (key.startsWith(prefix)) {
        this.asyncQueryCache.delete(key);
      }
    }
  }

  invalidateDatasetQueryCacheForWidget(datasetId: string): void {
    if (!this.asyncSourcesMeta.has(datasetId)) return;
    this.bumpCacheEpoch(datasetId);
    const prefix = `${datasetId}::`;
    for (const key of Array.from(this.asyncQueryCache.keys())) {
      if (key.startsWith(prefix)) {
        this.asyncQueryCache.delete(key);
      }
    }
  }

  updateDatasetRows(
    id: string,
    rows: DatasetRow[],
    schema?: FieldSchema[]
  ): RegisteredDataset {
    return this.deps.dataEngine.updateDatasetRows(id, rows, schema);
  }

  getDataset(datasetId: string): RegisteredDataset | undefined {
    const syncDs = this.deps.dataEngine.getDataset(datasetId);
    if (syncDs) return syncDs;
    const asyncMeta = this.asyncSourcesMeta.get(datasetId);
    if (!asyncMeta) return undefined;
    return {
      id: asyncMeta.id,
      name: asyncMeta.name ?? asyncMeta.id,
      rows: [],
      schema: asyncMeta.schema ?? [],
    };
  }

  listAllDatasets(): RegisteredDataset[] {
    const byId = new Map<string, RegisteredDataset>();
    for (const ds of this.deps.dataEngine.listDatasets()) {
      byId.set(ds.id, ds);
    }
    for (const meta of this.asyncSourcesMeta.values()) {
      if (!byId.has(meta.id)) {
        byId.set(meta.id, {
          id: meta.id,
          name: meta.name ?? meta.id,
          rows: [],
          schema: meta.schema ?? [],
        });
      }
    }
    return [...byId.values()];
  }

  clearAsyncDistinctCache(datasetId?: string): void {
    if (!datasetId) {
      this.asyncDistinctCache.clear();
      this.asyncDistinctInFlight.clear();
      return;
    }
    const prefix = `${datasetId}::`;
    for (const key of [...this.asyncDistinctCache.keys()]) {
      if (key.startsWith(prefix)) this.asyncDistinctCache.delete(key);
    }
    for (const key of [...this.asyncDistinctInFlight.keys()]) {
      if (key.startsWith(prefix)) this.asyncDistinctInFlight.delete(key);
    }
  }

  filterRulesForWidget(datasetId: string, widgetId?: string): FilterRule[] {
    return this.deps.getConfig().filters.filter((rule) => {
      if (
        widgetId &&
        rule.provenance?.source === 'cross-filter' &&
        rule.provenance.sourceWidgetId === widgetId
      ) {
        return false;
      }
      if (rule.scope === 'widget') {
        if (!widgetId) return false;
        return Array.isArray(rule.targetWidgetIds) && rule.targetWidgetIds.includes(widgetId);
      }
      if (rule.scope === 'dataset') {
        const targetDs = rule.targetDatasetId ?? rule.datasetId;
        return !targetDs || targetDs === datasetId;
      }
      if (rule.scope === 'global') return true;
      return !rule.datasetId || rule.datasetId === datasetId;
    });
  }

  private getApplicableDistinctFilters(datasetId: string, field: string): FilterRule[] {
    return this.filterRulesForWidget(datasetId).filter((rule) => rule.field !== field);
  }

  private buildDistinctCacheKey(
    datasetId: string,
    sourceGen: number,
    field: string,
    filters: FilterRule[]
  ): string {
    return `${datasetId}::${sourceGen}::${field}::${JSON.stringify(filters)}`;
  }

  async queryAsync(
    spec: QuerySpec,
    widgetId?: string,
    signal?: AbortSignal
  ): Promise<QueryResult> {
    const resolvedSpec = resolveQueryWithParameters(spec, this.deps.getParameterValues());
    const globalFilters = this.filterRulesForWidget(resolvedSpec.datasetId, widgetId);
    const startToken = this.getSourceToken(resolvedSpec.datasetId);
    const startMeta = this.asyncSourcesMeta.get(resolvedSpec.datasetId);
    const ttl = startMeta?.cacheTtlMs ?? 0;
    const cacheKey =
      ttl > 0
        ? `${resolvedSpec.datasetId}::${startToken.sourceGen}::${JSON.stringify(resolvedSpec)}::${JSON.stringify(globalFilters)}`
        : null;

    if (cacheKey) {
      const cached = this.asyncQueryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cloneConfig(cached.result);
      }
    }

    const result = await this.deps.dataEngine.queryAsync(resolvedSpec, globalFilters, { signal });
    const cur = this.getSourceToken(resolvedSpec.datasetId);
    const isFreshSource =
      cur.sourceGen === startToken.sourceGen &&
      this.asyncSourcesMeta.get(resolvedSpec.datasetId) === startMeta;
    const isFreshCache =
      isFreshSource &&
      cur.cacheEpoch === startToken.cacheEpoch &&
      cur.globalEpoch === startToken.globalEpoch &&
      !signal?.aborted;

    if (cacheKey && isFreshCache) {
      this.asyncQueryCache.set(cacheKey, {
        expiresAt: Date.now() + ttl,
        result: cloneConfig(result),
      });
    }
    if (
      isFreshSource &&
      startMeta &&
      (!startMeta.schema || startMeta.schema.length === 0) &&
      result.schema.length > 0
    ) {
      startMeta.schema = cloneConfig(result.schema);
    }
    return cloneConfig(result);
  }

  query(spec: QuerySpec, widgetId?: string): QueryResult {
    const resolvedSpec = resolveQueryWithParameters(spec, this.deps.getParameterValues());
    const activeFilters = this.filterRulesForWidget(resolvedSpec.datasetId, widgetId);
    return this.deps.dataEngine.query(resolvedSpec, activeFilters);
  }

  getDistinctValues(datasetId: string, field: string, widgetId?: string): unknown[] {
    const activeFilters = this.filterRulesForWidget(datasetId, widgetId);
    return this.deps.dataEngine.getDistinctValues(datasetId, field, activeFilters);
  }

  getFilterBarDistinctValues(datasetId: string, field: string): unknown[] {
    if (!this.isAsyncDataset(datasetId)) {
      return this.deps.dataEngine.getDistinctValues(datasetId, field);
    }
    const applicableFilters = this.getApplicableDistinctFilters(datasetId, field);
    const startToken = this.getSourceToken(datasetId);
    const startMeta = this.asyncSourcesMeta.get(datasetId);
    const cacheKey = this.buildDistinctCacheKey(
      datasetId,
      startToken.sourceGen,
      field,
      applicableFilters
    );
    const cached = this.asyncDistinctCache.get(cacheKey);
    if (cached) return cached;
    if (startMeta?.getDistinctValues && !this.asyncDistinctInFlight.has(cacheKey)) {
      this.asyncDistinctInFlight.add(cacheKey);
      void Promise.resolve(startMeta.getDistinctValues(field, applicableFilters))
        .then((values) => {
          this.asyncDistinctInFlight.delete(cacheKey);
          const cur = this.getSourceToken(datasetId);
          if (
            !this.deps.isMounted() ||
            cur.sourceGen !== startToken.sourceGen ||
            cur.cacheEpoch !== startToken.cacheEpoch ||
            cur.globalEpoch !== startToken.globalEpoch ||
            this.asyncSourcesMeta.get(datasetId) !== startMeta
          ) {
            return;
          }
          this.asyncDistinctCache.set(cacheKey, values);
          const currentKey = this.buildDistinctCacheKey(
            datasetId,
            cur.sourceGen,
            field,
            this.getApplicableDistinctFilters(datasetId, field)
          );
          if (currentKey === cacheKey) {
            this.deps.onAsyncDistinctLoaded();
          }
        })
        .catch(() => {
          this.asyncDistinctInFlight.delete(cacheKey);
        });
    }
    return [];
  }
}
