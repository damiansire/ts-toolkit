import type { PersistenceHost, WithId } from "./types.js";

/**
 * Vista tipada sobre un `Map` interno por `id`.
 * Mutaciones calientes usan asignación superficial o `Object.assign` — sin clonado profundo del dataset.
 */
export class Collection<T extends WithId> {
  constructor(
    readonly name: string,
    private readonly byId: Map<number, T>,
    private readonly host: PersistenceHost,
  ) {}

  /**
   * Inserción: una copia superficial del documento para no aliasar el objeto del caller con el almacén interno.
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
    this.host.scheduleSave();
  }

  /**
   * Búsqueda O(1) por id, u O(n) con predicado (evitar para filtros masivos en colecciones grandes).
   */
  findOne(id: number): T | undefined;
  findOne(predicate: (row: T) => boolean): T | undefined;
  findOne(idOrPredicate: number | ((row: T) => boolean)): T | undefined {
    if (typeof idOrPredicate === "number") {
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
   * Lectura O(1) explícita por clave primaria.
   */
  get(id: number): T | undefined {
    return this.byId.get(id);
  }

  /**
   * Actualización atómica lógica: si existe, `Object.assign` in-place (sin clonar la colección).
   * Si no existe, crea `{ id, ...patch }` con un único objeto nuevo (shallow).
   */
  upsert(id: number, patch: Partial<T>): Promise<void> {
    const current = this.byId.get(id);
    if (current !== undefined) {
      Object.assign(current as object, patch as object);
    } else {
      const created = { id, ...patch } as T;
      this.byId.set(id, created);
    }
    this.host.markDirty();
    this.host.scheduleSave();
    return Promise.resolve();
  }

  /** Solo para tests o serialización interna; no clona valores. */
  entries(): IterableIterator<T> {
    return this.byId.values();
  }

  /** Número de filas en memoria. */
  get size(): number {
    return this.byId.size;
  }
}
