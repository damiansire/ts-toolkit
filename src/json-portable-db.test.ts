import { mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JsonPortableDB } from "./index.js";

async function tempDbPath(): Promise<string> {
  const dir = join(tmpdir(), `jpdb-${process.pid}-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  return join(dir, "db.json");
}

describe("JsonPortableDB", () => {
  let cleanup: string | null = null;

  afterEach(async () => {
    if (cleanup !== null) {
      await rm(cleanup, { recursive: true, force: true }).catch(() => {});
      cleanup = null;
    }
  });

  it("connect crea estado vacío si no hay archivo", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const db = new JsonPortableDB({ path });
    await db.connect();
    const col = db.collection<{ id: number; n: string }>("items");
    expect(col.size).toBe(0);
    await db.disconnect();
  });

  it("upsert actualiza in-place sin reemplazar el objeto del Map", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const db = new JsonPortableDB({ path, debounceMs: 10_000 });
    await db.connect();
    const col = db.collection<{ id: number; name: string; status?: string }>("repos");
    col.insert({ id: 1, name: "a", status: "pending" });
    const refBefore = col.get(1);
    expect(refBefore).toBeDefined();
    await col.upsert(1, { status: "completed" });
    const refAfter = col.get(1);
    expect(refAfter).toBe(refBefore);
    expect(refAfter?.status).toBe("completed");
    await db.disconnect();
  });

  it("emite saved tras flush y persiste JSON atómico (contenido legible)", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const db = new JsonPortableDB({ path, backup: false, debounceMs: 10_000 });
    const saved = vi.fn();
    db.on("saved", saved);
    await db.connect();
    db.collection("repos").insert({ id: 1, name: "x", status: "pending" });
    await db.flush();
    expect(saved).toHaveBeenCalledWith({ path });
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as { repos: Array<{ id: number; name: string }> };
    expect(parsed.repos).toHaveLength(1);
    expect(parsed.repos[0]?.id).toBe(1);
    await db.disconnect();
  });

  it("debounce agrupa escrituras (un solo guardado tras varias mutaciones)", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const db = new JsonPortableDB({ path, debounceMs: 40 });
    const saved = vi.fn();
    db.on("saved", saved);
    await db.connect();
    const col = db.collection<{ id: number; v: number }>("n");
    col.insert({ id: 1, v: 1 });
    col.insert({ id: 2, v: 2 });
    expect(saved).not.toHaveBeenCalled();
    await new Promise<void>((resolve) => setTimeout(resolve, 70));
    expect(saved).toHaveBeenCalledTimes(1);
    await db.disconnect();
  });

  it("findOne por id es O(1) sintácticamente vía sobrecarga", async () => {
    const path = await tempDbPath();
    cleanup = join(path, "..");
    const db = new JsonPortableDB({ path });
    await db.connect();
    const col = db.collection<{ id: number; k: string }>("x");
    col.insert({ id: 42, k: "z" });
    expect(col.findOne(42)?.k).toBe("z");
    await db.disconnect();
  });
});
