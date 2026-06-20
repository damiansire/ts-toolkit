# Performance and Benchmarks

This directory centralizes stress tests, bottleneck analysis, and architectural justifications (Benchmark Records). Instead of having a single confusing file, we separate deep analytics case by case.

## Cases Structure

Each performance issue or critical refactor has its own space inside `cases/`:

*   [`cases/001-fsync-latency/`](./cases/001-fsync-latency/) — Latency analysis vs strict durability (`datasync` vs `sortOnSerialize=false`).

## Quick Start Guide

To run a specific case benchmark:

```bash
npx tsx benchmark/cases/<case>/bench.ts
```
