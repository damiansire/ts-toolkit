import { EventEmitter } from 'node:events';
import { Collection } from './Collection.js';
import { Storage } from './Storage.js';
import type { JsonPortableDBOptions, PersistenceHost, SavedPayload, WithId } from './types.js';

export type { JsonPortableDBOptions, SavedPayload, WithId } from './types.js';
export { Collection } from './Collection.js';
export { Storage } from './Storage.js';

const COMFORT_ZONE_RECORDS = 10_000;
const HARD_LIMIT_RECORDS = 50_000;

/**
 * File-backed JSON database: memory-first reads from a `Map`, deferred writes with debounce
 * and atomic persistence. Emits `saved` and `error`.
 */
export class JsonPortableDB extends EventEmitter implements PersistenceHost {
  private readonly storage: Storage;
  private readonly debounceMs: number;
  private readonly maps = new Map<string, Map<number, unknown>>();
  /** Cache of the last serialized (and possibly sorted) row order, reused across flushes. */
  private readonly serializeCache = new Map<string, unknown[]>();
  private connected = false;
  private dirty = false;
  /** True when an insert/delete/create may have changed id ordering since the last serialize. */
  private orderDirty = true;
  private flushing = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private signalTrapped = false;
  private readonly boundDisconnect: () => void;

  constructor(private readonly options: JsonPortableDBOptions) {
    super();
    this.storage = new Storage(options.path, options.backup === true, (m) => this.warn(m));
    this.debounceMs = options.debounceMs ?? 200;
    this.boundDisconnect = this.disconnectSync.bind(this);
  }

  /**
   * Installs SIGTERM and SIGINT listeners to ensure graceful shutdown and flush
   * pending changes when the process is killed.
   */
  trapSignals(): void {
    if (this.signalTrapped) {
      return;
    }
    this.signalTrapped = true;
    process.on('SIGTERM', this.boundDisconnect);
    process.on('SIGINT', this.boundDisconnect);
  }

  private disconnectSync(): void {
    void this.disconnect();
  }

  notifyError(error: Error): void {
    // Semántica de Node: emit('error') SIN listener lanza una excepción no
    // capturada (tumba el proceso host). Como no adjuntar un listener 'error' es
    // un uso válido de la API, para condiciones esperadas (fila inválida en
    // disco, id duplicado, fallo de I/O que además se propaga por throw)
    // degradamos al sink onWarn en vez de crashear: el que sí escucha 'error' lo
    // sigue recibiendo; el que no, no se cae.
    if (this.listenerCount('error') > 0) {
      this.emit('error', error);
    } else {
      this.warn(error.message);
    }
  }

  private toError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
  }

  markDirty(): void {
    this.dirty = true;
  }

  markOrderChanged(): void {
    this.orderDirty = true;
  }

  scheduleSave(): void {
    if (!this.connected) {
      return;
    }
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush().catch(() => {
        /* the error was already emitted in flush */
      });
    }, this.debounceMs);
  }

  /**
   * Forces immediate write if there are pending changes. Queues saves if there were mutations during I/O.
   */
  async flush(): Promise<void> {
    if (!this.connected || this.flushing) {
      return;
    }
    this.flushing = true;
    try {
      while (this.dirty) {
        this.dirty = false;
        const payload = this.serialize();
        try {
          await this.storage.save(payload);
          const saved: SavedPayload = { path: this.options.path };
          this.emit('saved', saved);
        } catch (err) {
          this.dirty = true;
          this.notifyError(this.toError(err));
          throw err;
        }
      }
    } finally {
      this.flushing = false;
      // If mutations happened during our flush, schedule another save.
      if (this.dirty) {
        this.scheduleSave();
      }
    }
  }

  /**
   * Loads the file (or starts empty), materializes each collection as a `Map` by `id` and applies scale warnings.
   */
  async connect(): Promise<void> {
    let disk: Record<string, unknown[]>;
    try {
      disk = await this.storage.load();
    } catch (err) {
      this.notifyError(this.toError(err));
      throw err;
    }

    this.maps.clear();
    this.serializeCache.clear();
    this.orderDirty = true;
    let totalRecords = 0;
    let droppedRecords = 0;

    for (const [name, rows] of Object.entries(disk)) {
      const byId = new Map<number, unknown>();
      for (const row of rows) {
        if (row === null || typeof row !== 'object' || Array.isArray(row)) {
          droppedRecords++;
          continue;
        }
        const rec = row as Record<string, unknown>;
        const id = rec['id'];
        if (typeof id !== 'number' || !Number.isFinite(id)) {
          droppedRecords++;
          continue;
        }
        if (byId.has(id)) {
          // Id duplicado en disco: sobrescribir con byId.set perdería la fila
          // previa en silencio. Se descarta por el mismo canal observable que las
          // filas inválidas (droppedRecords) en vez de esconder la colisión.
          droppedRecords++;
          continue;
        }
        byId.set(id, rec as unknown);
        totalRecords++;
      }
      this.maps.set(name, byId);
    }

    if (droppedRecords > 0) {
      // The next flush rewrites the file from memory only, so any row we drop here
      // is lost on disk. Surface it via the observable `error` event when there's
      // a listener (through notifyError, which degrades to onWarn otherwise) so a
      // corrupt/duplicated disk file no longer crashes a consumer that — validly —
      // didn't attach an 'error' listener.
      this.notifyError(
        new Error(
          `json-portable-db: se descartaron ${droppedRecords} fila(s) con id inválido o duplicado al conectar; ` +
            'el próximo flush las eliminará del disco. Asegure que cada fila tenga un `id` numérico único.',
        ),
      );
    }

    this.warnIfScaleExceeded(totalRecords);
    this.connected = true;
  }

  private warn(message: string): void {
    const sink = this.options.onWarn ?? ((m: string) => console.warn(m));
    sink(message);
  }

  private warnIfScaleExceeded(total: number): void {
    if (total > HARD_LIMIT_RECORDS) {
      this.warn(
        `[json-portable-db] ${total} registros superan el límite duro (~${HARD_LIMIT_RECORDS}). ` +
          'Riesgo alto de uso de memoria y tiempos de serialización; se recomienda migrar a SQLite (o similar).',
      );
    } else if (total > COMFORT_ZONE_RECORDS) {
      this.warn(
        `[json-portable-db] ${total} registros superan la zona cómoda (≤ ${COMFORT_ZONE_RECORDS}). ` +
          'Revise latencias de `connect`/`flush` y el tamaño del archivo en disco.',
      );
    }
  }

  /**
   * Gets a typed collection. Requires `connect()` beforehand.
   */
  collection<T extends WithId>(name: string): Collection<T> {
    if (!this.connected) {
      throw new Error('json-portable-db: invoque connect() antes de collection()');
    }
    let byId = this.maps.get(name);
    if (byId === undefined) {
      byId = new Map<number, unknown>();
      this.maps.set(name, byId);
    }
    return new Collection<T>(name, byId as Map<number, T>, this);
  }

  private serialize(): Record<string, unknown[]> {
    const sort = this.options.sortOnSerialize !== false;
    // When ordering hasn't changed (only in-place upserts since the last flush) we
    // can reuse the cached row arrays — they still reference the same (mutated)
    // objects — and skip the O(n log n) sort entirely.
    const reuse = sort && !this.orderDirty;

    const out: Record<string, unknown[]> = {};
    for (const [name, map] of this.maps) {
      let rows: unknown[];
      const cached = this.serializeCache.get(name);
      if (reuse && cached !== undefined && cached.length === map.size) {
        rows = cached;
      } else if (sort) {
        // La clave del Map ES el id de la fila (invariante mantenido por
        // connect/insert/upsert), así que ordenamos por la clave numérica en vez
        // de castear cada valor `unknown` a WithId para leerle `.id`.
        rows = [...map.entries()].sort(([idA], [idB]) => idA - idB).map(([, row]) => row);
        this.serializeCache.set(name, rows);
      } else {
        rows = [...map.values()];
        this.serializeCache.set(name, rows);
      }
      out[name] = rows;
    }
    this.orderDirty = false;
    return out;
  }

  /**
   * Cancels the pending debounce and, if there are changes, persists before marking as disconnected.
   */
  async disconnect(): Promise<void> {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.connected && this.dirty) {
      try {
        await this.flush();
      } catch {
        /* error already emitted */
      }
    }
    this.connected = false;
    if (this.signalTrapped) {
      process.off('SIGTERM', this.boundDisconnect);
      process.off('SIGINT', this.boundDisconnect);
      this.signalTrapped = false;
    }
  }
}
