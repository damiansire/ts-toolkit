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
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(typeof (db as any).trapSignals).toBe('function');

    // Call the method.
    (db as any).trapSignals();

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

  it('two explicit flush() calls run concurrently — second crashes on shared .tmp file', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();

    // Slow down Storage.save so the race window is wide enough.
    const storage = (db as unknown as { storage: Storage }).storage;
    const originalSave = storage.save.bind(storage);
    storage.save = async (payload: Record<string, unknown[]>) => {
      // Simulate slow I/O to widen the race window.
      await new Promise<void>((r) => setTimeout(r, 50));
      await originalSave(payload);
    };

    const col = db.collection<{ id: number; v: number }>('data');
    col.insert({ id: 1, v: 100 });

    // Fire two flush() calls without awaiting the first — this is the race.
    const flush1 = db.flush();
    // Mutate between the two calls so the second flush sees dirty=true.
    await col.upsert(1, { v: 200 });
    const flush2 = db.flush();

    const results = await Promise.allSettled([flush1, flush2]);

    // EXPECTED FIX: With a mutex `flushing`, the second flush should
    // either wait or return cleanly without attempting a concurrent rename
    // that fails with ENOENT. None should be rejected.
    const rejections = results.filter((r) => r.status === 'rejected');
    expect(rejections.length).toBe(0);

    await db.disconnect();
  });

  it('debounce timer cans trigger flush while a manual flush is in-flight', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');

    const db = new JsonPortableDB({ path, debounceMs: 20 });
    await db.connect();

    const storage = (db as unknown as { storage: Storage }).storage;
    const saveCalls: number[] = [];
    let saveCounter = 0;

    const originalSave = storage.save.bind(storage);
    storage.save = async (payload: Record<string, unknown[]>) => {
      const callId = ++saveCounter;
      saveCalls.push(callId);
      // Simulate slow I/O: the debounce timer (20ms) will fire DURING this save.
      await new Promise<void>((r) => setTimeout(r, 60));
      await originalSave(payload);
    };

    const col = db.collection<{ id: number; v: number }>('data');
    col.insert({ id: 1, v: 1 });

    // Start a manual flush (takes ~60ms due to monkey-patched save).
    const manualFlush = db.flush();

    // Meanwhile, mutate again — this schedules a new debounce timer (20ms).
    col.insert({ id: 2, v: 2 });

    // Wait enough for the debounce timer to fire while the manual flush is still running.
    await new Promise<void>((r) => setTimeout(r, 40));

    // Let everything settle.
    await manualFlush.catch(() => {});
    await new Promise<void>((r) => setTimeout(r, 100));

    // BUG: We expect save() to have been called more than once, including
    // overlapping calls from the manual flush and the debounce timer.
    expect(saveCalls.length).toBeGreaterThanOrEqual(2);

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
    expect(typeof (col as any).delete).toBe('function');

    const deleted = (col as any).delete(2);
    expect(deleted).toBe(true);

    expect(col.size).toBe(2);
    expect(col.get(2)).toBeUndefined();
    expect(col.get(1)?.v).toBe('a');
    expect(col.get(3)?.v).toBe('c');

    // Deleting non-existent returns false.
    const deletedFalse = (col as any).delete(99);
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
    (col as any).delete(25);
    (col as any).delete(50);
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

    // Pass sortOnSerialize: false (default is true)
    const db = new JsonPortableDB({ path, debounceMs: 10_000, sortOnSerialize: false } as any);
    await db.connect();
    const col = db.collection<{ id: number; v: number }>('data');

    // Insert in reverse order.
    col.insert({ id: 2, v: 2 });
    col.insert({ id: 1, v: 1 });

    const sortSpy = vi.spyOn(Array.prototype, 'sort');

    await db.flush();

    // The sort should NOT have been called.
    expect(sortSpy).not.toHaveBeenCalled();

    // The data should be saved in insertion order, not sorted.
    const raw = await readFile(path, 'utf8');
    const disk = JSON.parse(raw) as { data: Array<{ id: number }> };
    const ids = disk.data.map((r) => r.id);
    expect(ids).toEqual([2, 1]);

    sortSpy.mockRestore();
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

  it('save() calls datasync on a file handle before renaming to ensure durability', async () => {
    // We cannot spy on ESM native module exports, so we verify the code
    // by reading the Storage source code and confirming datasync usage.
    const storageSource = Storage.prototype.save.toString();

    // The save method SHOULD contain datasync calls on a file handle
    // to guarantee flushing internal OS buffers to disk before rename.
    expect(storageSource).toContain('datasync()');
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
    // Use an open type to simulate dynamic patches.
    const col = db.collection<{ id: number; [key: string]: any }>('items');

    col.insert({ id: 1, type: 'base' });

    // Patch with an entirely new key mapping.
    // In V8, `Object.assign` mutates the shape in-place. Because "newField"
    // wasn't in the original constructor/initializer shape edge, V8 has to
    // transition the object's hidden class.
    await col.upsert(1, { newField: true, complexMap: { a: 1 } });

    const obj = col.get(1);
    expect(obj?.newField).toBe(true);

    // This documents the known behavior (which cannot easily be asserted without v8-profiler extensions):
    // Doing this in a tight loop for 50k items will eventually switch the map elements to
    // "dictionary mode" which makes reads slower but avoids full leaks.

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R7 — Non-atomicity of rename on Windows
// ---------------------------------------------------------------------------
describe('R7 — Non-atomicity of rename on Windows', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('uses node:fs/promises exact rename without platform-specific atomic workarounds', async () => {
    const storageSource = Storage.prototype.save.toString();

    // Node.js's "rename" maps to MoveFileExW(..., MOVEFILE_REPLACE_EXISTING) on Windows.
    // In NTFS, this is NOT atomic: there is a small window where neither the new
    // nor the old file paths exist.
    //
    // This test verifies the library DOES NOT attempt a transactional NTFS API or
    // Windows file-handling workaround (it relies strictly on the default fs.rename).
    expect(storageSource).toContain('rename');

    // We document that there is no Windows specific `rename` workaround.
    expect(storageSource).not.toContain('MoveFileTransacted');
    expect(storageSource).not.toContain('CopyFile'); // Used for backups, not atomic replace.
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
