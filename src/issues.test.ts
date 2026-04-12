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
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Collection } from "./Collection.js";
import { JsonPortableDB } from "./index.js";
import { Storage } from "./Storage.js";

async function tempDbPath(): Promise<string> {
  const dir = join(tmpdir(), `jpdb-audit-${process.pid}-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  return join(dir, "db.json");
}

// ---------------------------------------------------------------------------
// R1 — Debounce vulnerability: data loss without explicit disconnect/flush
// ---------------------------------------------------------------------------
describe("R1 — Data loss on unclean shutdown", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("pending mutations are lost when disconnect() is never called", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    // Write initial known state to disk so we can compare later.
    await writeFile(path, JSON.stringify({ items: [{ id: 1, v: "original" }] }) + "\n", "utf8");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>("items");

    // Mutate in RAM — the debounce timer is far in the future (10 s).
    await col.upsert(1, { v: "mutated-in-ram" });
    col.insert({ id: 2, v: "only-in-ram" });

    // Verify the in-memory state has the mutation.
    expect(col.get(1)?.v).toBe("mutated-in-ram");
    expect(col.get(2)?.v).toBe("only-in-ram");

    // Simulate an unclean exit: just drop the reference, never call disconnect/flush.
    // Read the file on disk — it should still have the ORIGINAL data.
    const raw = await readFile(path, "utf8");
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };

    expect(disk.items).toHaveLength(1);
    expect(disk.items[0]?.v).toBe("original");
    // The second record only existed in RAM — it was lost.
  });

  it("data IS persisted when disconnect() is called explicitly", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>("items");
    col.insert({ id: 1, v: "will-persist" });

    await db.disconnect();

    const raw = await readFile(path, "utf8");
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(1);
    expect(disk.items[0]?.v).toBe("will-persist");
  });

  it("does not install signal handlers by default (process.on hooks)", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    // We count the number of SIGTERM listeners before and after instantiation.
    const beforeCount = process.listenerCount("SIGTERM");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();

    const afterCount = process.listenerCount("SIGTERM");

    // BUG MANIFESTED: The library does not bind 'SIGTERM' to flush/disconnect.
    // If the process receives SIGTERM, the process will exit and pending debounced
    // data will perish in RAM.
    expect(afterCount).toBe(beforeCount);

    // Check if an explicit trap method exists (it doesn't, this was suggested in the audit).
    expect(typeof (db as any).trapSignals).toBe("undefined");

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R2 — Race condition: two flush() calls can run in parallel
// ---------------------------------------------------------------------------
describe("R2 — Concurrent flush race condition", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("two explicit flush() calls run concurrently — second crashes on shared .tmp file", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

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

    const col = db.collection<{ id: number; v: number }>("data");
    col.insert({ id: 1, v: 100 });

    // Fire two flush() calls without awaiting the first — this is the race.
    const flush1 = db.flush();
    // Mutate between the two calls so the second flush sees dirty=true.
    await col.upsert(1, { v: 200 });
    const flush2 = db.flush();

    const results = await Promise.allSettled([flush1, flush2]);

    // BUG MANIFESTED: Without a mutex, both flushes call Storage.save()
    // concurrently. Both write to the same .tmp file. The first rename
    // consumes the .tmp, so the second rename fails with ENOENT.
    // At least one of the flushes should crash.
    const rejections = results.filter((r) => r.status === "rejected");
    expect(rejections.length).toBeGreaterThanOrEqual(1);

    const error = (rejections[0] as PromiseRejectedResult).reason as NodeJS.ErrnoException;
    expect(error.code).toBe("ENOENT");
    expect(error.syscall).toBe("rename");

    await db.disconnect();
  });

  it("debounce timer cans trigger flush while a manual flush is in-flight", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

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

    const col = db.collection<{ id: number; v: number }>("data");
    col.insert({ id: 1, v: 1 });

    // Start a manual flush (takes ~60ms due to monkey-patched save).
    const manualFlush = db.flush();

    // Meanwhile, mutate again — this schedules a new debounce timer (20ms).
    col.insert({ id: 2, v: 2 });

    // Wait enough for the debounce timer to fire while the manual flush is still running.
    await new Promise<void>((r) => setTimeout(r, 40));

    // Let everything settle.
    await manualFlush.catch(() => { });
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
describe("R4 — Missing delete operation", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("Collection has no delete method — records can only grow", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>("items");

    col.insert({ id: 1, v: "a" });
    col.insert({ id: 2, v: "b" });
    col.insert({ id: 3, v: "c" });

    expect(col.size).toBe(3);

    // Verify that delete does not exist on Collection.
    // This documents the gap: there is no way to remove records.
    expect("delete" in col).toBe(false);
    expect(typeof (col as unknown as Record<string, unknown>)["delete"]).toBe("undefined");
    expect(typeof (col as unknown as Record<string, unknown>)["remove"]).toBe("undefined");

    // The only way to "delete" is reaching into the internal Map — which is private.
    // After many inserts in a long-running process, memory grows without bound.
    expect(col.size).toBe(3); // still 3, no way to reduce

    await db.disconnect();
  });

  it("memory grows monotonically with inserts — no shrinking possible", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; data: string }>("logs");

    const sizes: number[] = [];

    // Simulate a log-style workload: lots of inserts, nothing ever deleted.
    for (let i = 1; i <= 100; i++) {
      col.insert({ id: i, data: `entry-${i}` });
      if (i % 25 === 0) {
        sizes.push(col.size);
      }
    }

    // Verify the size only ever increases.
    expect(sizes).toEqual([25, 50, 75, 100]);

    // Attempt various plausible method names — none exist.
    const colAny = col as unknown as Record<string, unknown>;
    for (const method of ["delete", "remove", "deleteOne", "removeOne", "drop", "clear"]) {
      expect(typeof colAny[method]).toBe("undefined");
    }

    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// R5 — Serialize sort overhead on every flush
// ---------------------------------------------------------------------------
describe("R5 — serialize() performs O(n log n) sort on every flush", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("flushed JSON is always sorted by id, even if inserted out of order", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>("items");

    // Insert in reverse order.
    col.insert({ id: 5, v: "e" });
    col.insert({ id: 1, v: "a" });
    col.insert({ id: 3, v: "c" });
    col.insert({ id: 2, v: "b" });
    col.insert({ id: 4, v: "d" });

    await db.flush();

    const raw = await readFile(path, "utf8");
    const disk = JSON.parse(raw) as { items: Array<{ id: number }> };
    const ids = disk.items.map((r) => r.id);

    // The sort happens in serialize() on every flush — this is the O(n log n) cost.
    // It's cosmetic: it makes the JSON file "pretty" but is not functionally required.
    expect(ids).toEqual([1, 2, 3, 4, 5]);

    await db.disconnect();
  });

  it("sort is repeated on every flush, not cached", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: number }>("data");

    // Insert in forward order (already sorted).
    for (let i = 1; i <= 10; i++) {
      col.insert({ id: i, v: i });
    }

    // Spy on Array.prototype.sort to count invocations during flush.
    const sortSpy = vi.spyOn(Array.prototype, "sort");

    await db.flush(); // flush #1
    const callsAfterFirst = sortSpy.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThanOrEqual(1);

    await col.upsert(1, { v: 999 });
    await db.flush(); // flush #2

    const callsAfterSecond = sortSpy.mock.calls.length;
    // sort is called again, even though data was already ordered.
    expect(callsAfterSecond).toBeGreaterThan(callsAfterFirst);

    sortSpy.mockRestore();
    await db.disconnect();
  });
});

// ---------------------------------------------------------------------------
// Additional: Mutations during an in-flight flush are silently included or lost
// ---------------------------------------------------------------------------
describe("Additional — Mutations during in-flight async flush", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("mutations that occur DURING an async save are re-flushed via dirty loop", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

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
        const col = db.collection<{ id: number; v: string }>("items");
        col.insert({ id: 2, v: "inserted-during-flush" });
      }
      await originalSave(payload);
    };

    const col = db.collection<{ id: number; v: string }>("items");
    col.insert({ id: 1, v: "initial" });

    await db.flush();

    // The dirty flag was set during the first save, so flush() loops and saves again.
    expect(saveCallCount).toBe(2);

    // Final state on disk should include both records.
    const raw = await readFile(path, "utf8");
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(2);
    expect(disk.items.find((r) => r.id === 2)?.v).toBe("inserted-during-flush");

    await db.disconnect();
  });

  it("flush while disconnected is a no-op — changes are silently dropped", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; v: string }>("items");
    col.insert({ id: 1, v: "before-disconnect" });

    // Disconnect (which flushes pending changes).
    await db.disconnect();

    // Now try to flush again — it should silently do nothing.
    // The data we inserted before disconnect is safe, but this shows
    // that flush() has no effect post-disconnect.
    await db.flush(); // no-op, no error

    const raw = await readFile(path, "utf8");
    const disk = JSON.parse(raw) as { items: Array<{ id: number; v: string }> };
    expect(disk.items).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Additional: Storage.save lacks fsync (R3) — observable behavior test
// ---------------------------------------------------------------------------
describe("R3 — No fsync before rename (documentation test)", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("save() does not call fsync/fdatasync — verified via source inspection", async () => {
    // We cannot spy on ESM native module exports, so we verify the gap
    // by reading the Storage source code and confirming no fsync/fdatasync.
    const storageSource = Storage.prototype.save.toString();

    // The save method should NOT contain any fsync or fdatasync calls.
    // This documents the missing durability guarantee.
    expect(storageSource).not.toContain("fsync");
    expect(storageSource).not.toContain("fdatasync");
    expect(storageSource).not.toContain("datasync");
  });

  it("save() writes to .tmp and renames — .tmp is consumed atomically", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const { access } = await import("node:fs/promises");

    const storage = new Storage(path, false);
    await storage.save({ test: [{ id: 1 }] });

    // After save, the .tmp file should no longer exist (it was renamed).
    const tmpPath = `${path}.tmp`;
    await expect(access(tmpPath)).rejects.toThrow();

    // The final file should have the correct content.
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as { test: Array<{ id: number }> };
    expect(parsed.test).toHaveLength(1);
    expect(parsed.test[0]?.id).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// R6 — Object.assign with heterogeneous shapes deoptimizes V8
// ---------------------------------------------------------------------------
describe("R6 — Object.assign with heterogeneous shapes", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("upsert allows writing totally new shapes, leading to V8 dictionary mode", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");

    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    // Use an open type to simulate dynamic patches.
    const col = db.collection<{ id: number;[key: string]: any }>("items");

    col.insert({ id: 1, type: "base" });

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
describe("R7 — Non-atomicity of rename on Windows", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => { });
      cleanup = null;
    }
  });

  it("uses node:fs/promises exact rename without platform-specific atomic workarounds", async () => {
    const storageSource = Storage.prototype.save.toString();

    // Node.js's "rename" maps to MoveFileExW(..., MOVEFILE_REPLACE_EXISTING) on Windows.
    // In NTFS, this is NOT atomic: there is a small window where neither the new
    // nor the old file paths exist.
    // 
    // This test verifies the library DOES NOT attempt a transactional NTFS API or 
    // Windows file-handling workaround (it relies strictly on the default fs.rename).
    expect(storageSource).toContain("rename");

    // We document that there is no Windows specific `rename` workaround.
    expect(storageSource).not.toContain("MoveFileTransacted");
    expect(storageSource).not.toContain("CopyFile"); // Used for backups, not atomic replace.
  });
});
