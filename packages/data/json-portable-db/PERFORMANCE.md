# json-portable-db — Performance and Design Decisions

This document summarizes why **json-portable-db** is built as a **memory-first** layer over JSON on disk, with **atomic** writes and **debouncing**, and how it aligns with benchmark measurements on an **Apple M4 Pro** (and, in general, on machines with fast SSDs and modern V8). The specific figures from the benchmark cited in the design (e.g., ~0.1 ms linear scan vs. ~0 ms effective `Map.get`, or ~397 ms deep clone vs. ~79 ms writing ~113 MB) should be understood as **orders of magnitude** depending on hardware, payload size, and Node version; the **shape of the curve** (what grows linearly, what dominates CPU vs. I/O) is what justifies the architecture.

## 1. Why `Map` outperforms `Array.find` in read latency

In memory, the **`Map.get(key)`** operation is, in practice, amortized **O(1)**: the engine jumps directly to the appropriate bucket without traversing the collection.

An **`Array.find`** (or any linear scan) is **O(n)**: for each query, up to _n_ elements must be compared. In the target range of this library (thousands or tens of thousands of records), this cost is noticeable in the **hot path** of a local application that performs many reads by id:

- With **~10,000** rows, a single `.find` can cost in the range of **tens or hundreds of microseconds** depending on the predicate and the shape of the object; many consecutive reads multiply this cost.
- With **`Map`**, the cost per read by key remains **nearly constant** and predictable.

**json-portable-db** materializes each collection as a **`Map<number, row>`** during `connect()`: the JSON on disk remains an **array per collection** (portable format and easy to inspect), but in RAM, the working view is a map indexed by `id` for **zero relative latency** in direct access.

For arbitrary searches (predicates), it is still necessary to traverse values; that's why the API exposes:

- **`get(id)`** and **`findOne(id)`** (numeric overload) for **O(1)** access by primary key.
- **`findOne(predicate)`** for **O(n)** queries when no index applies.

## 2. The danger of `structuredClone` (and deep cloning) in the hot path

**`structuredClone`**, `JSON.parse(JSON.stringify(x))`, or any deep cloning of the **entire dataset** or **large subtrees** in every read/write moves an enormous amount of work to **CPU and GC**:

- In design reference benchmarks, cloning **~50,000** records can take **hundreds of milliseconds**, while **writing ~113 MB** to a fast SSD can be an **order of magnitude lower** in wall-clock time.
- This flips the intuition that "disk is slow": the **bottleneck** becomes **memory duplication**, not the `write`.

That's why in **json-portable-db**:

- Deep cloning of the entire graph is **not** used in frequent operations.
- **`upsert(id, patch)`** performs an **`Object.assign`** on the existing row: **in-place shallow mutation** of the properties of the document already stored in the `Map`.
- **`insert`** makes a **single shallow copy** (`{ ...doc }`) of the incoming document to prevent the caller from aliasing the same object as the internal store; it is **O(1) per insertion**, not O(n) over the entire database.

The trade-off is deliberate: if the user shares **nested objects** between rows, a manual deep mutation in a shared sub-object can affect more than one row. This is the same mental model as **direct mutation** in memory structures; the library prioritizes **performance and predictability** over automatic deep isolation.

## 3. Atomic writing: `.tmp` + `rename`

Writing first to a **temporary** file and then performing an atomic **`rename`** (on the same volume) prevents corrupt intermediate states if the process dies mid-write: the file visible to the rest of the system **either** has the previous content **or** the complete new block.

Optionally, the rotation of **up to five backups** (`*.bak.1` … `*.bak.5`) keeps copies of the file **before** replacing it, useful in local environments where a logic error or application bug might require "going back" without external tools.

## 4. Debounce (~200 ms), dirty tracking, and not blocking the thread

Each `insert` / `upsert` marks the store as **dirty** and **schedules** a deferred save. This way:

- Many logical writes are **grouped** into **fewer** disk operations.
- **Pressure on the file system** and OS latency spikes are reduced in workloads with many consecutive updates.

Serialization only occurs when there are actual changes (`dirty`). The default interval (**200 ms**) balances **nearly immediate durability** and **I/O amortization**.

## 5. Why not migrate "by default" to Rust for this stack

Rust can offer excellent performance and memory control, but it's **not free** in an NPM project:

- **Maintenance cost**: native toolchain, multi-platform publishing, debugging, and onboarding.
- **FFI boundary**: marshalling between JS and native can **eat up** gains if the hot path is still massive serialization or copies.

In this case, the critical engine is already **V8** (C++ runtime with optimized native structures): **`Map`**, tight loops, and asynchronous I/O with `fs.promises` are very close to the practical ceiling for a **single JSON file** loaded in memory. Rust would make more sense if the bottleneck were **incremental parsing**, **extreme concurrency**, or **datasets** that no longer fit the in-RAM document model.

## 6. Scale limits: comfortable zone (~10k), hard limit (~50k), and when to move to SQLite

> [!IMPORTANT]
> The metrics provided in this section consider the **number of elements** (record count) as the only variable. We are currently avoiding considerations regarding the size of individual records or the number of fields per record.

| Range                              | Recommended Behavior                                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **≤ 10,000** records               | **Comfortable** zone for startup (`connect`), `Map` reads, and periodic `flush` with debounce.                                                                                                                                  |
| **10k – 50k**                      | Still viable on many machines; the library emits a **warning** (`console.warn`) to monitor load and serialization times.                                                                                                        |
| **> ~50,000** (e.g., ~113 MB JSON) | High risk of **memory pressure** and **`JSON.stringify` / parse time**; a warning is emitted recommending **SQLite** (or another engine with indexes, partial queries, and transactions without loading the whole tree in RAM). |

**SQLite** (via `better-sqlite3`, `sql.js`, etc.) is beneficial when you need:

- Queries **without loading everything**.
- Multiple **indexes** and joins without duplicating logic in JS.
- **Mature locking** and transactions for concurrent writers.

**json-portable-db** is honest about its limits: it is a **single-document database** optimized for **local** apps that can afford to **have the world in RAM** and accept rewriting the entire file on each atomic persistence.

## 7. Summary

1. **`Map` by `id`** for **O(1)** key-based reads.
2. **No deep cloning** of the dataset in the hot path; **`upsert`** with **`Object.assign`**.
3. **Atomic writing** via tmp + `rename`; optional rotating backups.
4. **Debounce + dirty** tracking for predictable I/O.
5. **V8 + proper data design** over Rust for this niche.
6. **Scale warnings** pointing toward **SQLite** when size becomes a CPU and RAM issue, not just a disk one.
