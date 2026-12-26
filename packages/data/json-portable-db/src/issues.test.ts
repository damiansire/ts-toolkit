/**
 * Tests that reproduce the critical issues
 *
 * R1 — Data loss when process terminates without explicit disconnect().
 * R2 — Race condition: concurrent flush() calls corrupt the .tmp file.
 * R4 — No delete() operation causes unbounded memory growth.
 * R5 — serialize() performs O(n log n) sort on every flush.
 * R6 — Object.assign with heterogeneous shapes deoptimizes V8.
 * R7 — Non-atomicity of rename on Windows.
 */
import { mkdir, open, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { JsonPortableDB } from './index.js';
import { Storage } from './Storage.js';

async function tempDbPath(): Promise<string> {
  const dir = join(tmpdir(), `jpdb-audit-${process.pid}-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  return join(dir, 'db.json');
}

// ---------------------------------------------------------------------------
// R1 — Debounce vulnerability: data loss without explicit disconnect/flush
// ---------------------------------------------------------------------------
describe('R1 — Data loss on unclean shutdown', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('pending mutations are lost when disconnect() is never called', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    // Write initial known state to disk so we can compare later.
    await writeFile(path, JSON.stringify({ items: [{ id: 1, v: 'original' }] }) + '\n', 'utf8');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');

    // Mutate in RAM — the debounce timer is far in the future (10 s).
    await col.upsert(1, { v: 'mutated-in-ram' });
    col.insert({ id: 2, v: 'only-in-ram' });

    // Verify the in-memory state has the mutation.
    expect(col.get(1)?.v).toBe('mutated-in-ram');
    expect(col.get(2)?.v).toBe('only-in-ram');

    // Simulate an unclean exit: just drop the reference, never call disconnect/flush.
    // Read the file on disk — it should still have the ORIGINAL data.
    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };

    expect(disk.items).toHaveLength(1);
    expect(disk.items[0]?.v).toBe('original');
    // The second record only existed in RAM — it was lost.
  });

  it('data IS persisted when disconnect() is called explicitly', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');
    col.insert({ id: 1, v: 'will-persist' });

    await db.disconnect();

    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(1);
    expect(disk.items[0]?.v).toBe('will-persist');
  });

  it('can install signal handlers via trapSignals() to prevent data loss on SIGTERM', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    // We count the number of SIGTERM listeners before and after instantiation.
    const beforeCount = process.listenerCount('SIGTERM');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();

    // The method should exist.
    expect(typeof db.trapSignals).toBe('function');

    // Call the method.
    db.trapSignals();

    const afterCount = process.listenerCount('SIGTERM');

    // We expect the library to have bound 'SIGTERM' to a graceful exit.
    expect(afterCount).toBeGreaterThan(beforeCount);

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// P3 — connect() must not silently drop rows without a numeric id
// ---------------------------------------------------------------------------
describe('P3 — rows without numeric id are surfaced as an observable error', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('emits an `error` event reporting how many rows were dropped on connect', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    // File produced by another version/producer: string ids and a missing id.
    await writeFile(
      path,
      JSON.stringify({
        items: [{ id: 1, v: 'ok' }, { id: 'abc', v: 'string-id' }, { v: 'no-id' }],
      }) + '\n',
      'utf8',
    );

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    const errors: Error[] = [];
    db.on('error', (e: Error) => errors.push(e));

    await db.connect();

    // The drop is no longer silent.
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toContain('2');

    const col = db.collection<{ id: number; v: string }>('items');
    expect(col.size).toBe(1);
    expect(col.get(1)?.v).toBe('ok');

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R2 — Race condition: two flush() calls can run in parallel
// ---------------------------------------------------------------------------
describe('R2 — Concurrent flush race condition', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  /**
   * Instrumenta storage.save para medir el SOLAPAMIENTO real entre invocaciones
   * y devuelve el máximo de saves simultáneas observado. El invariante de
   * seguridad ("los flush se serializan, nunca hay dos saves a la vez") es
   * maxConcurrent === 1; sin el guard `flushing` este valor sube a 2.
   */
  function instrumentSaveConcurrency(db: JsonPortableDB, delayMs: number): () => number {
    const storage = (db as unknown as { storage: Storage }).storage;
    const originalSave = storage.save.bind(storage);
    let active = 0;
    let maxConcurrent = 0;
    storage.save = async (payload: Record<string, unknown[]>) => {
      active++;
      maxConcurrent = Math.max(maxConcurrent, active);
      try {
        await new Promise<void>((r) => setTimeout(r, delayMs));
        await originalSave(payload);
      } finally {
        active--;
      }
    };
    return () => maxConcurrent;
  }

  it('dos flush() concurrentes nunca solapan storage.save() (serializados por el guard)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const maxConcurrent = instrumentSaveConcurrency(db, 50);

    const col = db.collection<{ id: number; v: number }>('data');
    col.insert({ id: 1, v: 100 });

    // Dispara dos flush() sin await del primero: la carrera que el guard evita.
    const flush1 = db.flush();
    await col.upsert(1, { v: 200 });
    const flush2 = db.flush();

    const results = await Promise.allSettled([flush1, flush2]);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(0);
    // El invariante que discrimina el fix: jamás dos saves en vuelo a la vez.
    expect(maxConcurrent()).toBe(1);

    await db.disconnect();
  });

  it('un timer de debounce que dispara durante un flush manual tampoco solapa saves', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 20 });
    await db.connect();
    const maxConcurrent = instrumentSaveConcurrency(db, 60);

    const col = db.collection<{ id: number; v: number }>('data');
    col.insert({ id: 1, v: 1 });

    // Flush manual (~60ms). Mientras corre, otra mutación agenda un debounce (20ms)
    // que dispara DURANTE el flush en vuelo.
    const manualFlush = db.flush();
    col.insert({ id: 2, v: 2 });
    await new Promise<void>((r) => setTimeout(r, 40));

    await manualFlush.catch(() => {});
    await new Promise<void>((r) => setTimeout(r, 120));

    // Aunque el timer dispare en medio, el guard evita el solapamiento.
    expect(maxConcurrent()).toBe(1);

    // Y ambas mutaciones terminan persistidas (el dirty-loop re-flushea).
    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { data: Array<{ id: number }> };
    expect(disk.data.map((r) => r.id).sort()).toEqual([1, 2]);

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R4 — No delete() operation
// ---------------------------------------------------------------------------
describe('R4 — Missing delete operation', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('Collection has a delete method that removes records and reduces size', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');

    col.insert({ id: 1, v: 'a' });
    col.insert({ id: 2, v: 'b' });
    col.insert({ id: 3, v: 'c' });

    expect(col.size).toBe(3);

    // Verify that delete exists and works.
    expect(typeof col.delete).toBe('function');

    const deleted = col.delete(2);
    expect(deleted).toBe(true);

    expect(col.size).toBe(2);
    expect(col.get(2)).toBeUndefined();
    expect(col.get(1)?.v).toBe('a');
    expect(col.get(3)?.v).toBe('c');

    // Deleting non-existent returns false.
    const deletedFalse = col.delete(99);
    expect(deletedFalse).toBe(false);

    await db.disconnect();
  });

  it('memory grows monotonically with inserts — no shrinking possible', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; data: string }>('logs');

    const sizes: number[] = [];

    // Simulate a log-style workload: lots of inserts, nothing ever deleted.
    for (let i = 1; i <= 100; i++) {
      col.insert({ id: i, data: `entry-${i}` });
      if (i % 25 === 0) {
        sizes.push(col.size);
      }
    }

    // Delete items to confirm size shrinks.
    col.delete(25);
    col.delete(50);
    expect(col.size).toBe(98);

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R5 — Serialize sort overhead on every flush
// ---------------------------------------------------------------------------
describe('R5 — serialize() performs O(n log n) sort on every flush', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('flushed JSON is always sorted by id, even if inserted out of order', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');

    // Insert in reverse order.
    col.insert({ id: 5, v: 'e' });
    col.insert({ id: 1, v: 'a' });
    col.insert({ id: 3, v: 'c' });
    col.insert({ id: 2, v: 'b' });
    col.insert({ id: 4, v: 'd' });

    await db.flush();

    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { items: Array<{ id: number }> };
    const ids = disk.items.map((r) => r.id);

    // The sort happens in serialize() on every flush — this is the O(n log n) cost.
    // It's cosmetic: it makes the JSON file "pretty" but is not functionally required.
    expect(ids).toEqual([1, 2, 3, 4, 5]);

    await db.disconnect();
  });

  it('allows disabling sort via sortOnSerialize to avoid O(n log n) cost', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    // sortOnSerialize es una opción tipada (default true); sin cast a any.
    const db = new JsonPortableDB({ path, debounceMs: 10_000, sortOnSerialize: false });
    await db.connect();
    const col = db.collection<{ id: number; v: number }>('data');

    // Insert in reverse order.
    col.insert({ id: 2, v: 2 });
    col.insert({ id: 1, v: 1 });

    await db.flush();

    // Comportamiento observable: con sort desactivado el disco queda en orden de
    // inserción [2, 1]. Si el sort corriera igual, el orden sería [1, 2]. Esto
    // discrimina el fix sin espiar Array.prototype.sort global (frágil: cualquier
    // otro sort dentro de la ventana del flush lo contaminaba).
    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { data: Array<{ id: number }> };
    expect(disk.data.map((r) => r.id)).toEqual([2, 1]);

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// Additional: Mutations during an in-flight flush are silently included or lost
// ---------------------------------------------------------------------------
describe('Additional — Mutations during in-flight async flush', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('mutations that occur DURING an async save are re-flushed via dirty loop', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();

    const storage = (db as unknown as { storage: Storage }).storage;
    let saveCallCount = 0;

    const originalSave = storage.save.bind(storage);
    storage.save = async (payload: Record<string, unknown[]>) => {
      saveCallCount++;
      if (saveCallCount === 1) {
        // During the FIRST save, simulate a mutation happening.
        // This works because we're inside an async operation,
        // and the mutation below runs synchronously before the await resolves.
        const col = db.collection<{ id: number; v: string }>('items');
        col.insert({ id: 2, v: 'inserted-during-flush' });
      }
      await originalSave(payload);
    };

    const col = db.collection<{ id: number; v: string }>('items');
    col.insert({ id: 1, v: 'initial' });

    await db.flush();

    // The dirty flag was set during the first save, so flush() loops and saves again.
    expect(saveCallCount).toBe(2);

    // Final state on disk should include both records.
    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(2);
    expect(disk.items.find((r) => r.id === 2)?.v).toBe('inserted-during-flush');

    await db.disconnect();
  });

  it('flush while disconnected is a no-op — changes are silently dropped', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');
    col.insert({ id: 1, v: 'before-disconnect' });

    // Disconnect (which flushes pending changes).
    await db.disconnect();

    // Now try to flush again — it should silently do nothing.
    // The data we inserted before disconnect is safe, but this shows
    // that flush() has no effect post-disconnect.
    await db.flush(); // no-op, no error

    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Additional: Storage.save lacks fsync (R3) — observable behavior test
// ---------------------------------------------------------------------------
describe('R3 — No fsync before rename (documentation test)', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('save() llama datasync() en el file handle (comportamiento, no grep del source)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    // Todos los FileHandle comparten el prototipo: espiar datasync ahí intercepta
    // la llamada real que hace Storage.save internamente, sin leer el texto de la
    // función (que pasaría aunque datasync se renombre o se elimine el fsync).
    const probePath = `${path}.probe`;
    const probe = await open(probePath, 'w');
    const proto = Object.getPrototypeOf(probe) as FileHandle;
    const datasyncSpy = jest.spyOn(proto, 'datasync'); // spy que llama al original
    await probe.close();
    await rm(probePath, { force: true });

    const storage = new Storage(path, false);
    await storage.save({ items: [{ id: 1 }] });

    expect(datasyncSpy).toHaveBeenCalled();
    datasyncSpy.mockRestore();
  });

  it('un fallo de escritura no corrompe el archivo destino existente (write vía tmp)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    // Estado válido previo en disco.
    await writeFile(path, JSON.stringify({ items: [{ id: 1, v: 'original' }] }) + '\n', 'utf8');

    // Forzamos que la escritura falle (disco lleno) interceptando writeFile del
    // prototipo de FileHandle. Como Storage escribe primero a un .tmp y solo
    // renombra al final, el destino no puede quedar a medias.
    const probePath = `${path}.probe`;
    const probe = await open(probePath, 'w');
    const proto = Object.getPrototypeOf(probe) as FileHandle;
    await probe.close();
    await rm(probePath, { force: true });
    const writeSpy = jest
      .spyOn(proto, 'writeFile')
      .mockRejectedValueOnce(new Error('ENOSPC: disk full'));

    const storage = new Storage(path, false);
    await expect(storage.save({ items: [{ id: 2, v: 'new' }] })).rejects.toThrow('disk full');
    writeSpy.mockRestore();

    // El destino sigue teniendo el contenido original completo (nunca in-place).
    const raw = await readFile(path, 'utf8');
    expect(JSON.parse(raw)).toEqual({ items: [{ id: 1, v: 'original' }] });
  });

  it('save() writes to .tmp and renames — .tmp is consumed atomically', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const { access } = await import('node:fs/promises');

    const storage = new Storage(path, false);
    await storage.save({ test: [{ id: 1 }] });

    // After save, the .tmp file should no longer exist (it was renamed).
    const tmpPath = `${path}.tmp`;
    await expect(access(tmpPath)).rejects.toThrow();

    // The final file should have the correct content.
    const raw = await readFile(path, 'utf8');
    const parsed = JSON.parse(raw) as { test: Array<{ id: number }> };
    expect(parsed.test).toHaveLength(1);
    expect(parsed.test[0]?.id).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// R6 — Object.assign with heterogeneous shapes deoptimizes V8
// ---------------------------------------------------------------------------
describe('R6 — Object.assign with heterogeneous shapes', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('upsert allows writing totally new shapes, leading to V8 dictionary mode', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    // Use an open type to simulate dynamic patches (unknown, no `any`).
    const col = db.collection<{ id: number; [key: string]: unknown }>('items');

    col.insert({ id: 1, type: 'base' });

    // Patch with an entirely new key mapping.
    // In V8, `Object.assign` mutates the shape in-place. Because "newField"
    // wasn't in the original constructor/initializer shape edge, V8 has to
    // transition the object's hidden class.
    await col.upsert(1, { newField: true, complexMap: { a: 1 } });

    const obj = col.get(1);
    expect(obj?.['newField']).toBe(true);

    // This documents the known behavior (which cannot easily be asserted without v8-profiler extensions):
    // Doing this in a tight loop for 50k items will eventually switch the map elements to
    // "dictionary mode" which makes reads slower but avoids full leaks.

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// Reemplazo atómico observable (tmp + rename) — comportamiento, no grep del source
// ---------------------------------------------------------------------------
describe('save() reemplaza el destino de forma atómica (tmp + rename)', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('sobrescribe contenido previo con el payload completo y no deja .tmp huérfano', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    await writeFile(path, JSON.stringify({ items: [{ id: 1, v: 'old' }] }) + '\n', 'utf8');

    const storage = new Storage(path, false);
    await storage.save({ items: [{ id: 1, v: 'new' }, { id: 2, v: 'added' }] });

    // El destino tiene exactamente el payload nuevo (reemplazo completo, no merge/parcial).
    const raw = await readFile(path, 'utf8');
    expect(JSON.parse(raw)).toEqual({ items: [{ id: 1, v: 'new' }, { id: 2, v: 'added' }] });

    // No queda ningún .tmp: el rename lo consumió.
    const files = await readdir(join(path, '..'));
    expect(files.filter((f) => f.endsWith('.tmp'))).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Invariante clave === row.id: upsert no puede cambiar el id
// ---------------------------------------------------------------------------
describe('upsert respeta la inmutabilidad del id (clave === row.id)', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('lanza si el patch trae un id distinto de la clave y no muta la fila', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>('items');
    col.insert({ id: 1, v: 'a' });

    // El tipo prohíbe pasar `id`; forzamos el caso runtime (JS sin tipos / cast).
    const badPatch = { id: 2 } as unknown as Partial<Omit<{ id: number; v: string }, 'id'>>;
    expect(() => col.upsert(1, badPatch)).toThrow(/no puede cambiar el id/);

    // La fila sigue bajo la clave 1 con su id original.
    expect(col.get(1)?.id).toBe(1);
    expect(col.get(2)).toBeUndefined();

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// connect() con ids duplicados en disco: se descartan (no se sobrescriben)
// ---------------------------------------------------------------------------
describe('connect() no pierde filas con id duplicado en silencio', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('descarta la fila duplicada (gana la primera) y lo reporta por el evento error', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    await writeFile(
      path,
      JSON.stringify({
        items: [{ id: 1, v: 'first' }, { id: 1, v: 'second' }, { id: 2, v: 'ok' }],
      }) + '\n',
      'utf8',
    );

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    const errors: Error[] = [];
    db.on('error', (e: Error) => errors.push(e));
    await db.connect();

    const col = db.collection<{ id: number; v: string }>('items');
    expect(col.size).toBe(2);
    expect(col.get(1)?.v).toBe('first'); // la primera gana; la duplicada se descarta
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toContain('1'); // 1 fila descartada

    await db.disconnect();
  });

  it('SIN listener de error, filas descartadas NO crashean connect (degrada a onWarn)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    await writeFile(
      path,
      JSON.stringify({ items: [{ id: 1, v: 'ok' }, { v: 'no-id' }] }) + '\n',
      'utf8',
    );

    const warnings: string[] = [];
    const db = new JsonPortableDB({ path, debounceMs: 10_000, onWarn: (m) => warnings.push(m) });
    // Deliberadamente NO adjuntamos listener 'error': antes, emit('error') sin
    // listener lanzaba y hacía rechazar connect() (crash del proceso host).
    await expect(db.connect()).resolves.toBeUndefined();
    expect(warnings.some((w) => w.includes('descart'))).toBe(true);

    const col = db.collection<{ id: number; v: string }>('items');
    expect(col.size).toBe(1);

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// Boundary observable: un fallo de rotación de backups (no-ENOENT) se reporta
// vía onWarn en vez de tragarse en silencio (fellow-standard).
// ---------------------------------------------------------------------------
describe('rotateBackups reporta fallos no-ENOENT en vez de tragárselos', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('un unlink del backup más viejo que falla por no-ENOENT avisa por onWarn y el save igual persiste', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    // Estado válido previo: rotateBackups() sólo corre si el archivo ya existe.
    await writeFile(path, JSON.stringify({ items: [{ id: 1, v: 'old' }] }) + '\n', 'utf8');

    // Plantamos un DIRECTORIO en el slot más viejo (.bak.5): unlink() sobre un
    // directorio falla con un error real (EPERM/EISDIR), no ENOENT — el camino
    // que antes se tragaba en silencio.
    await mkdir(`${path}.bak.5`, { recursive: true });

    const warnings: string[] = [];
    const storage = new Storage(path, true, (m) => warnings.push(m));

    // El save NO debe fallar: la rotación es best-effort.
    await storage.save({ items: [{ id: 1, v: 'new' }] });

    // Pero el fallo de rotación ahora es observable, no silencioso.
    expect(warnings.some((w) => w.includes('backup más viejo'))).toBe(true);

    // Y el destino quedó con el payload nuevo (el save se completó).
    const raw = await readFile(path, 'utf8');
    expect(JSON.parse(raw)).toEqual({ items: [{ id: 1, v: 'new' }] });
  });
});
