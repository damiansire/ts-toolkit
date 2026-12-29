import { mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JsonPortableDB } from './index.js';
import { Storage } from './Storage.js';

async function tempDbPath(): Promise<string> {
  const dir = join(tmpdir(), `jpdb-${process.pid}-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  return join(dir, 'db.json');
}

describe('JsonPortableDB', () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it('connect creates empty state if there is no file', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const db = new JsonPortableDB({ path });
    await db.connect();
    const col = db.collection<{ id: number; n: string }>('items');
    expect(col.size).toBe(0);
    await db.disconnect();
  });

  it('upsert updates in-place without replacing the Map object', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; name: string; status?: string }>('repos');
    col.insert({ id: 1, name: 'a', status: 'pending' });
    const refBefore = col.get(1);
    expect(refBefore).toBeDefined();
    await col.upsert(1, { status: 'completed' });
    const refAfter = col.get(1);
    expect(refAfter).toBe(refBefore);
    expect(refAfter?.status).toBe('completed');
    await db.disconnect();
  });

  it('emits saved after flush and persists atomic JSON (readable content)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const db = new JsonPortableDB({ path, backup: false, debounceMs: 10_000 });
    const saved = vi.fn();
    db.on('saved', saved);
    await db.connect();
    db.collection<{ id: number; name: string; status: string }>('repos').insert({
      id: 1,
      name: 'x',
      status: 'pending',
    });
    await db.flush();
    expect(saved).toHaveBeenCalledWith({ path });
    const raw = await readFile(path, 'utf8');
    const parsed = JSON.parse(raw) as { repos: Array<{ id: number; name: string }> };
    expect(parsed.repos).toHaveLength(1);
    expect(parsed.repos[0]?.id).toBe(1);
    await db.disconnect();
  });

  it('debounce groups writes (a single save after several mutations)', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const writes = vi.spyOn(Storage.prototype, 'save');
    const db = new JsonPortableDB({ path, debounceMs: 40 });
    const saved = vi.fn();
    db.on('saved', saved);
    await db.connect();
    const col = db.collection<{ id: number; v: number }>('n');
    col.insert({ id: 1, v: 1 });
    col.insert({ id: 2, v: 2 });
    expect(saved).not.toHaveBeenCalled();
    // Wait for the save and not for a fixed time: a busy machine writes the file late.
    await vi.waitFor(() => expect(saved).toHaveBeenCalled(), { timeout: 4_000 });
    await db.disconnect();
    // Count the writes that started: a second one could still be on its way to the disk.
    expect(writes).toHaveBeenCalledTimes(1);
    writes.mockRestore();
  });

  it('findOne by id is O(1) syntactically via overload', async () => {
    const path = await tempDbPath();
    cleanup = join(path, '..');
    const db = new JsonPortableDB({ path });
    await db.connect();
    const col = db.collection<{ id: number; k: string }>('x');
    col.insert({ id: 42, k: 'z' });
    expect(col.findOne(42)?.k).toBe('z');
    await db.disconnect();
  });
});
