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
  upsert(id: number, patch: Partial<Omit<T, 'id'>>): Promise<void> {
    // El id es la clave del Map y el resto del sistema (serialize por id, connect
    // re-indexa por row.id) asume clave === row.id. Cambiar el id vía el patch
    // dejaría la fila bajo una clave que no coincide con su id y desalinearía
    // memoria y disco en silencio. Por eso el id es inmutable: excluido del tipo
    // y validado en runtime (por si llega desde JS sin tipos o vía un cast).
    const patchId = (patch as { id?: unknown }).id;
    if (patchId !== undefined && patchId !== id) {
      throw new Error(
        `json-portable-db: upsert no puede cambiar el id (${id} → ${String(patchId)}) en la colección "${this.name}"; el id es la clave inmutable de la fila.`,
      );
    }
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
