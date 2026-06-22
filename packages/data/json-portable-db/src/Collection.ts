import type { PersistenceHost, WithId } from './types.js';

/**
 * Typed view over an internal `Map` by `id`.
 * Hot mutations use shallow assignment or `Object.assign` — without deep cloning the dataset.
 */
export class Collection<T extends WithId> {
  constructor(
    readonly name: string,
    private readonly byId: Map<number, T>,
    private readonly host: PersistenceHost,
  ) {}

  /**
   * Insertion: a shallow copy of the document to prevent aliasing the caller's object with the internal store.
   */
  insert(doc: T): void {
    const id = doc.id;
    if (this.byId.has(id)) {
      const err = new Error(`json-portable-db: duplicate id ${id} in collection "${this.name}"`);
      this.host.notifyError(err);
      throw err;
    }
    this.byId.set(id, { ...doc });
    this.host.markDirty();
    this.host.markOrderChanged();
    this.host.scheduleSave();
  }

  /**
   * O(1) lookup by id, or O(n) with a predicate (avoid for massive filters in large collections).
   */
  findOne(id: number): T | undefined;
  findOne(predicate: (row: T) => boolean): T | undefined;
  findOne(idOrPredicate: number | ((row: T) => boolean)): T | undefined {
    if (typeof idOrPredicate === 'number') {
      return this.byId.get(idOrPredicate);
    }
    for (const row of this.byId.values()) {
      if (idOrPredicate(row)) {
        return row;
      }
    }
    return undefined;
  }

  /**
   * Explicit O(1) read by primary key.
   */
  get(id: number): T | undefined {
    return this.byId.get(id);
  }

  /**
   * Logical atomic update: if it exists, `Object.assign` in-place (without cloning the collection).
   * If it does not exist, creates `{ id, ...patch }` with a single new object (shallow).
   */
  upsert(id: number, patch: Partial<T>): Promise<void> {
    const current = this.byId.get(id);
    if (current !== undefined) {
      // In-place merge: keeps the existing id, doesn't change collection ordering.
      Object.assign(current, patch);
    } else {
      // New row: `patch` plus the provided `id`. If `patch` doesn't carry the
      // remaining required fields of T, the row is partial by the caller's choice
      // (the same Partial<T> contract the signature advertises).
      const created = { id, ...patch } as T;
      this.byId.set(id, created);
      this.host.markOrderChanged();
    }
    this.host.markDirty();
    this.host.scheduleSave();
    return Promise.resolve();
  }

  /**
   * Removes a document from the collection by id.
   * Returns true if deleted, false if it did not exist.
   */
  delete(id: number): boolean {
    const deleted = this.byId.delete(id);
    if (deleted) {
      this.host.markDirty();
      this.host.markOrderChanged();
      this.host.scheduleSave();
    }
    return deleted;
  }

  /** Only for tests or internal serialization; does not clone values. */
  entries(): IterableIterator<T> {
    return this.byId.values();
  }

  /** Number of rows in memory. */
  get size(): number {
    return this.byId.size;
  }
}
