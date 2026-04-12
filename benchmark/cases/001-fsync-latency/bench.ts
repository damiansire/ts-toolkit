import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdir, rm } from "node:fs/promises";
import { JsonPortableDB } from "../../../src/index.js";
import { performance } from "node:perf_hooks";

async function runBenchmark(name: string, options: Record<string, unknown> = {}) {
  const dir = join(tmpdir(), `jpdb-bench-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  const path = join(dir, "db.json");

  // @ts-ignore
  const db = new JsonPortableDB({ path, debounceMs: 0, ...options });
  await db.connect();
  const col = db.collection<{ id: number; v: number }>("data");

  // 1. Insert 50,000 items (out of order)
  const insertStart = performance.now();
  for (let i = 50000; i >= 1; i--) {
    col.insert({ id: i, v: Math.random() });
  }
  const insertEnd = performance.now();

  // 2. Flush 50,000 items
  const flushStart = performance.now();
  await db.flush();
  const flushEnd = performance.now();

  console.log(`\n=== Benchmark: ${name} ===`);
  console.log(`Insert 50k items: ${(insertEnd - insertStart).toFixed(2)} ms`);
  console.log(`Flush 50k items : ${(flushEnd - flushStart).toFixed(2)} ms`);

  await db.disconnect();
  await rm(dir, { recursive: true, force: true }).catch(() => { });
}

async function main() {
  console.log("Starting DB benchmarks...");
  console.log("Note: This tests standard DB operations.\n");

  await runBenchmark("Default Options (Sort ON, if available)");
  await runBenchmark("Optimized (sortOnSerialize: false)", { sortOnSerialize: false });
}

main().catch(console.error);
