/** Connection options for the JSON store. */
export interface JsonPortableDBOptions {
  /** Absolute or relative path to the main JSON file. */
  path: string;
  /** If true, maintains up to 5 rotating copies `*.bak.N` before each atomic replacement. */
  backup?: boolean;
  /** Debounce interval for writes (ms). Defaults to 200. */
  debounceMs?: number;
  /** Whether to sort keys by id during serialization. Defaults to true. */
  sortOnSerialize?: boolean;
  /**
   * Sink for non-fatal warnings (scale thresholds, etc.). Defaults to `console.warn`.
   * Inject a custom sink to decouple the store from `console` for tests or structured logging.
   */
  onWarn?: (message: string) => void;
}

/** Payload emitted after successful persistence. */
export interface SavedPayload {
  path: string;
}

/** Minimal contract received by `Collection` to mark dirtiness and schedule saves. */
export interface PersistenceHost {
  notifyError(error: Error): void;
  markDirty(): void;
  scheduleSave(): void;
  /**
   * Signals that a mutation may have changed the id ordering of a collection
   * (insert/delete). In-place upserts that don't add or remove ids should NOT
   * call this, so `serialize()` can skip the sort when order is unchanged.
   */
  markOrderChanged(): void;
}

/** Storable document: must include a numeric `id` as primary key in memory. */
export type WithId = { id: number };
