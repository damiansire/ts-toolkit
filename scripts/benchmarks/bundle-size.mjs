#!/usr/bin/env node
// Mide el tamaño real (minificado + gzip) de una función de ts-toolkit contra su
// equivalente de una librería madura (lodash/date-fns), bundleando AMBAS con
// esbuild (bundle + minify + treeshake) para que la comparación sea justa: lo
// que un consumidor final descargaría al importar solo esa función.
//
// lodash y date-fns son devDependencies TEMPORALES, usadas únicamente por este
// script de medición. Ningún paquete publicable de ts-toolkit depende de ellas.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function esc(p) {
  return p.replace(/\\/g, '/');
}

const comparisons = [
  {
    domain: 'data',
    label: 'deepEqual (objects-deep-compare) vs lodash.isEqual',
    ours: {
      name: 'objects-deep-compare',
      entry: `import { deepEqual } from '${esc(join(root, 'packages/data/deep-compare/src/index.ts'))}';\nglobalThis.__use = deepEqual({ a: 1 }, { a: 1 });`,
    },
    theirs: {
      name: 'lodash.isEqual',
      entry: `import isEqual from '${esc(join(root, 'node_modules/lodash/isEqual.js'))}';\nglobalThis.__use = isEqual({ a: 1 }, { a: 1 });`,
    },
  },
  {
    domain: 'date',
    label: 'DateWizard.addDays/subtractDays (date-wizard-pro) vs date-fns addDays/subDays',
    ours: {
      name: 'date-wizard-pro',
      entry: `import DateWizard from '${esc(join(root, 'packages/date/date-wizard/src/index.ts'))}';\nglobalThis.__use = DateWizard.addDays('01-01-2026', 5);`,
    },
    theirs: {
      name: 'date-fns (addDays+subDays)',
      entry: `import { addDays, subDays } from '${esc(join(root, 'node_modules/date-fns/index.js'))}';\nglobalThis.__use = [addDays(new Date(), 5), subDays(new Date(), 5)];`,
    },
  },
  {
    domain: 'string',
    label: 'replaceAllCustom (replace-all-custom) vs lodash _.replace (regex global)',
    ours: {
      name: 'replace-all-custom',
      entry: `import replaceAllCustom from '${esc(join(root, 'packages/string/replace-all/src/index.ts'))}';\nglobalThis.__use = replaceAllCustom('a.b.c', '.', '-');`,
    },
    theirs: {
      name: 'lodash.replace',
      entry: `import replace from '${esc(join(root, 'node_modules/lodash/replace.js'))}';\nglobalThis.__use = replace('a.b.c', /\\./g, '-');`,
    },
  },
];

async function bundleSize(code, workdir) {
  const entryFile = join(workdir, 'entry.ts');
  writeFileSync(entryFile, code, 'utf8');
  const result = await build({
    entryPoints: [entryFile],
    bundle: true,
    minify: true,
    treeShaking: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
    logLevel: 'silent',
  });
  const raw = result.outputFiles[0].contents;
  const gz = gzipSync(Buffer.from(raw));
  return { rawBytes: raw.length, gzipBytes: gz.length };
}

const rows = [];
const workdir = mkdtempSync(join(tmpdir(), 'ts-toolkit-bench-'));
try {
  for (const c of comparisons) {
    const ours = await bundleSize(c.ours.entry, workdir);
    const theirs = await bundleSize(c.theirs.entry, workdir);
    rows.push({ domain: c.domain, label: c.label, ours: { ...c.ours, ...ours }, theirs: { ...c.theirs, ...theirs } });
  }
} finally {
  rmSync(workdir, { recursive: true, force: true });
}

console.log(JSON.stringify(rows, null, 2));
