// Medición Fase 2 — json-scan. NO modifica código de producción.
// Pone a prueba las 2 hipótesis "críticas" de G.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { getByTag, getJSONShape } = require('./src/libs/gets.js');

const fmt = (n) => n.toLocaleString('en-US');
const ms = (n) => `${n.toFixed(3)} ms`;

// ---------------------------------------------------------------------------
// Helpers para construir datos sintéticos
// ---------------------------------------------------------------------------

// JSON anidado por OBJETOS: { a: { a: { a: ... { tag: 1 } } } }  -> profundidad N
function buildDeepObject(depth) {
  let node = { tag: 1, leaf: 'x' };
  for (let i = 0; i < depth; i++) {
    node = { a: node, b: i };
  }
  return node;
}

// JSON anidado por ARRAYS: [[[ ... [ {tag:1} ] ]]] -> profundidad N
function buildDeepArray(depth) {
  let node = [{ tag: 1 }];
  for (let i = 0; i < depth; i++) {
    node = [node];
  }
  return node;
}

// JSON "ancho" para getJSONShape: array de N objetos uniformes (caso dedup masivo)
function buildWideUniform(n) {
  const arr = new Array(n);
  for (let i = 0; i < n; i++) {
    arr[i] = { id: i, name: 'node', active: true, score: 1.5 };
  }
  return arr;
}

// JSON "ancho" con N objetos TODOS distintos en shape de valores (dedup no colapsa
// por shape pero stringify difiere por contenido) — caso peor para removeDuplicates.
function buildWideUnique(n) {
  const arr = new Array(n);
  for (let i = 0; i < n; i++) {
    arr[i] = { id: i, blob: 'v' + i };
  }
  return arr;
}

// Objeto plano con N keys (caso getShape sobre objeto grande, sin arrays)
function buildFlatObject(n) {
  const obj = {};
  for (let i = 0; i < n; i++) obj['k' + i] = i;
  return obj;
}

// ---------------------------------------------------------------------------
// HIPÓTESIS 1: Stack overflow por recursión profunda
// ---------------------------------------------------------------------------
function probeDepth(label, builder, fn) {
  const depths = [100, 1_000, 5_000, 10_000, 20_000, 50_000, 100_000];
  console.log(`\n## H1 (${label}) — ¿a qué profundidad revienta?`);
  let lastOk = 0;
  for (const d of depths) {
    let data;
    try {
      data = builder(d);
    } catch (e) {
      console.log(`  depth=${fmt(d)}: NO se pudo ni CONSTRUIR el dato (${e.name})`);
      continue;
    }
    try {
      const t0 = performance.now();
      fn(data);
      const t1 = performance.now();
      console.log(`  depth=${fmt(d)}: OK  (${ms(t1 - t0)})`);
      lastOk = d;
    } catch (e) {
      console.log(`  depth=${fmt(d)}: ${e.name}: ${e.message.slice(0, 60)}  <-- REVIENTA`);
      break;
    }
  }
  return lastOk;
}

// Búsqueda binaria de la profundidad exacta de RangeError (objetos)
function findExactBreakDepth(builder, fn) {
  let lo = 1,
    hi = 200_000,
    broke = false;
  // expandir hasta encontrar uno que rompa
  while (hi <= 2_000_000) {
    try {
      fn(builder(hi));
      lo = hi;
      hi *= 2;
    } catch {
      broke = true;
      break;
    }
  }
  if (!broke) return `no rompió hasta ${fmt(lo)}`;
  while (hi - lo > 50) {
    const mid = Math.floor((lo + hi) / 2);
    let ok = true;
    try {
      fn(builder(mid));
    } catch {
      ok = false;
    }
    if (ok) lo = mid;
    else hi = mid;
  }
  return `rompe entre ${fmt(lo)} y ${fmt(hi)} niveles`;
}

// ---------------------------------------------------------------------------
// HIPÓTESIS 2: O(N²) en getJSONShape / dedup
// ---------------------------------------------------------------------------
function scaling(label, builder, fn) {
  const sizes = [10_000, 50_000, 100_000, 500_000, 1_000_000];
  console.log(`\n## H2 (${label}) — tiempo vs N (inferir complejidad)`);
  let prev = null;
  for (const n of sizes) {
    const data = builder(n);
    // warmup
    fn(data);
    const reps = 3;
    let best = Infinity;
    for (let r = 0; r < reps; r++) {
      const t0 = performance.now();
      fn(data);
      const t1 = performance.now();
      best = Math.min(best, t1 - t0);
    }
    let ratio = '—';
    if (prev) {
      const grow = best / prev.t;
      const nGrow = n / prev.n;
      // si O(n): grow ≈ nGrow ; si O(n^2): grow ≈ nGrow^2
      ratio = `x${grow.toFixed(2)} (N x${nGrow.toFixed(1)}; lineal esperaría x${nGrow.toFixed(1)}, cuadrático x${(nGrow * nGrow).toFixed(1)})`;
    }
    const perNode = (best / n) * 1000; // microsegundos por nodo
    console.log(
      `  N=${fmt(n).padStart(11)}: ${ms(best).padStart(12)}  | ${perNode.toFixed(4)} us/nodo | crecimiento ${ratio}`,
    );
    prev = { n, t: best };
  }
}

// ---------------------------------------------------------------------------
// RUN
// ---------------------------------------------------------------------------
console.log('='.repeat(70));
console.log('MEDICIÓN json-scan — datos sintéticos');
console.log(`node ${process.version} | stack default`);
console.log('='.repeat(70));

probeDepth('getByTag, anidamiento por OBJETOS', buildDeepObject, (d) => getByTag(d, 'tag'));
probeDepth('getByTag, anidamiento por ARRAYS', buildDeepArray, (d) => getByTag(d, 'tag'));
probeDepth('getJSONShape, anidamiento por OBJETOS', buildDeepObject, (d) => getJSONShape(d));

console.log('\n## H1 — profundidad exacta de quiebre (binaria)');
console.log(
  `  getByTag (objetos): ${findExactBreakDepth(buildDeepObject, (d) => getByTag(d, 'tag'))}`,
);
console.log(
  `  getJSONShape (obj): ${findExactBreakDepth(buildDeepObject, (d) => getJSONShape(d))}`,
);

scaling('getJSONShape, array de N objetos uniformes (dedup colapsa a 1)', buildWideUniform, (d) =>
  getJSONShape(d),
);
scaling('getJSONShape, array de N objetos ÚNICOS (dedup no colapsa)', buildWideUnique, (d) =>
  getJSONShape(d),
);
scaling('getShape via getJSONShape, objeto plano de N keys', buildFlatObject, (d) =>
  getJSONShape(d),
);
scaling('getByTag, array de N objetos uniformes', buildWideUniform, (d) => getByTag(d, 'id'));

console.log('\n' + '='.repeat(70));
console.log('FIN');
