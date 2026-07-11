#!/usr/bin/env node
// Benchmark de performance real con performance.now(): compara cada operación
// de ts-toolkit contra su equivalente de lodash/date-fns, corriendo sobre el
// código YA BUILDEADO (dist/, el mismo artefacto que consume un usuario final),
// no sobre TypeScript fuente.
//
// lodash y date-fns son devDependencies TEMPORALES usadas solo por este script.
import { deepEqual } from '../../packages/data/deep-compare/dist/index.js';
import DateWizard from '../../packages/date/date-wizard/dist/index.js';
import replaceAllCustom from '../../packages/string/replace-all/dist/index.js';
import isEqual from 'lodash/isEqual.js';
import { addDays, subDays } from 'date-fns';
import replace from 'lodash/replace.js';

const ITERATIONS = 200_000;
const WARMUP = 5_000;

function bench(fn) {
  for (let i = 0; i < WARMUP; i++) fn();
  const start = performance.now();
  for (let i = 0; i < ITERATIONS; i++) fn();
  const end = performance.now();
  const totalMs = end - start;
  return { totalMs, opsPerSec: Math.round((ITERATIONS / totalMs) * 1000) };
}

const objA = { a: 1, b: { c: [1, 2, 3], d: 'x' }, e: null };
const objB = { a: 1, b: { c: [1, 2, 3], d: 'x' }, e: null };
const objDiff = { a: 1, b: { c: [1, 2, 4], d: 'x' }, e: null };

const results = [];

results.push({
  domain: 'data',
  op: 'deep-equal (equal objects)',
  ours: bench(() => deepEqual(objA, objB)),
  theirs: bench(() => isEqual(objA, objB)),
  ourLib: 'objects-deep-compare',
  theirLib: 'lodash.isEqual',
});
results.push({
  domain: 'data',
  op: 'deep-equal (different objects)',
  ours: bench(() => deepEqual(objA, objDiff)),
  theirs: bench(() => isEqual(objA, objDiff)),
  ourLib: 'objects-deep-compare',
  theirLib: 'lodash.isEqual',
});

results.push({
  domain: 'date',
  op: 'addDays(+5)',
  ours: bench(() => DateWizard.addDays('15-06-2026', 5)),
  theirs: bench(() => addDays(new Date(2026, 5, 15), 5)),
  ourLib: 'date-wizard-pro',
  theirLib: 'date-fns.addDays',
});
results.push({
  domain: 'date',
  op: 'subtractDays(-5)',
  ours: bench(() => DateWizard.subtractDays('15-06-2026', 5)),
  theirs: bench(() => subDays(new Date(2026, 5, 15), 5)),
  ourLib: 'date-wizard-pro',
  theirLib: 'date-fns.subDays',
});

const haystack = 'a.b.c.d.e.f.g.h.i.j.k.l.m.n.o.p';
results.push({
  domain: 'string',
  op: 'replace all literal "." with "-"',
  ours: bench(() => replaceAllCustom(haystack, '.', '-')),
  theirs: bench(() => replace(haystack, /\./g, '-')),
  ourLib: 'replace-all-custom',
  theirLib: 'lodash.replace',
});

console.log(JSON.stringify(results, null, 2));
