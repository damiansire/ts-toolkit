import { EventEmitter } from "node:events";
import { Collection } from "./Collection.js";
import { Storage } from "./Storage.js";
import type { JsonPortableDBOptions, PersistenceHost, SavedPayload, WithId } from "./types.js";

export type { JsonPortableDBOptions, SavedPayload, WithId } from "./types.js";
export { Collection } from "./Collection.js";
export { Storage } from "./Storage.js";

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
  private connected = false;
  private dirty = false;
  private flushing = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private signalTrapped = false;
  private readonly boundDisconnect: () => void;

  constructor(private readonly options: JsonPortableDBOptions) {
    super();
    this.storage = new Storage(options.path, options.backup === true);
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
    process.on("SIGTERM", this.boundDisconnect);
    process.on("SIGINT", this.boundDisconnect);
  }

  private disconnectSync(): void {
    void this.disconnect();
  }

  notifyError(error: Error): void {
    this.emit("error", error);
  }

  markDirty(): void {
    this.dirty = true;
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
          this.emit("saved", saved);
        } catch (err) {
          this.dirty = true;
          this.emit("error", err);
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
      this.emit("error", err);
      throw err;
    }

    this.maps.clear();
    let totalRecords = 0;

    for (const [name, rows] of Object.entries(disk)) {
      const byId = new Map<number, unknown>();
      for (const row of rows) {
        if (row === null || typeof row !== "object" || Array.isArray(row)) {
          continue;
        }
        const rec = row as Record<string, unknown>;
        const id = rec["id"];
        if (typeof id !== "number" || !Number.isFinite(id)) {
          continue;
        }
        byId.set(id, rec as unknown);
        totalRecords++;
      }
      this.maps.set(name, byId);
    }

    this.warnIfScaleExceeded(totalRecords);
    this.connected = true;
  }

  private warnIfScaleExceeded(total: number): void {
    if (total > HARD_LIMIT_RECORDS) {
      console.warn(
        `[json-portable-db] ${total} registros superan el límite duro (~${HARD_LIMIT_RECORDS}). ` +
          "Riesgo alto de uso de memoria y tiempos de serialización; se recomienda migrar a SQLite (o similar).",
      );
    } else if (total > COMFORT_ZONE_RECORDS) {
      console.warn(
        `[json-portable-db] ${total} registros superan la zona cómoda (≤ ${COMFORT_ZONE_RECORDS}). ` +
          "Revise latencias de `connect`/`flush` y el tamaño del archivo en disco.",
      );
    }
  }

  /**
   * Gets a typed collection. Requires `connect()` beforehand.
   */
  collection<T extends WithId>(name: string): Collection<T> {
    if (!this.connected) {
      throw new Error("json-portable-db: invoque connect() antes de collection()");
    }
    let byId = this.maps.get(name);
    if (byId === undefined) {
      byId = new Map<number, unknown>();
      this.maps.set(name, byId);
    }
    return new Collection<T>(name, byId as Map<number, T>, this);
  }

  private serialize(): Record<string, unknown[]> {
    const out: Record<string, unknown[]> = {};
    for (const [name, map] of this.maps) {
      let rows = [...map.values()];
      if (this.options.sortOnSerialize !== false) {
        rows.sort((a, b) => {
          const ia = (a as WithId).id;
          const ib = (b as WithId).id;
          return ia - ib;
        });
      }
      out[name] = rows;
    }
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
      process.off("SIGTERM", this.boundDisconnect);
      process.off("SIGINT", this.boundDisconnect);
      this.signalTrapped = false;
    }
  }
}
