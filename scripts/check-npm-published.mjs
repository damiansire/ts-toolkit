#!/usr/bin/env node
// Verifica, contra el registro real de npm, si cada paquete publicable del
// monorepo esta efectivamente disponible bajo el nombre que declara su
// package.json. No es parte de `npm run ci` (depende de red / rate-limit del
// registro); es un gate manual para correr antes de tocar el README o los
// badges: `npm run check:npm-published`.
//
// Salida: tabla con estado real (published / not published / unpublished) por
// paquete. Exit 1 si algun paquete no resuelve en absoluto (error de red
// distinto de 404), para no confundir "no publicado" con "no pude chequear".
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packagesDir = join(root, 'packages');

const pkgs = [];
for (const cat of readdirSync(packagesDir, { withFileTypes: true })) {
  if (!cat.isDirectory()) continue;
  for (const name of readdirSync(join(packagesDir, cat.name), { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const dir = join(packagesDir, cat.name, name.name);
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    if (pkg.private === true) continue;
    pkgs.push({ rel: `${cat.name}/${name.name}`, name: pkg.name, localVersion: pkg.version });
  }
}

async function checkOne({ rel, name, localVersion }) {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}`);
  // El registro responde 200 incluso para paquetes despublicados (con solo
  // `time.unpublished`, sin `dist-tags`) y 404 para nombres que nunca
  // existieron. Distinguimos los 3 casos por el contenido, no solo el status.
  if (res.status !== 404 && !res.ok) {
    throw new Error(`registry lookup for "${name}" failed: HTTP ${res.status}`);
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 404 && typeof body?.time?.unpublished !== 'object') {
    return { rel, name, localVersion, status: 'not-published', npmVersion: null };
  }
  if (typeof body?.time?.unpublished === 'object') {
    return { rel, name, localVersion, status: 'unpublished', npmVersion: null };
  }
  const npmVersion = body['dist-tags']?.latest ?? null;
  return {
    rel,
    name,
    localVersion,
    status: 'published',
    npmVersion,
    drift: npmVersion !== null && npmVersion !== localVersion,
  };
}

const results = [];
let hadNetworkError = false;
for (const p of pkgs) {
  try {
    results.push(await checkOne(p));
  } catch (err) {
    hadNetworkError = true;
    results.push({ ...p, status: 'check-failed', error: String(err.message ?? err) });
  }
}

console.log('\nEstado real en npm por paquete publicable:\n');
console.log('  paquete'.padEnd(28) + 'local'.padEnd(10) + 'npm'.padEnd(10) + 'estado');
for (const r of results) {
  const npmCol = r.npmVersion ?? '-';
  const flag = r.drift ? '  (DRIFT: local != npm)' : '';
  console.log(
    `  ${r.name}`.padEnd(28) +
      `${r.localVersion}`.padEnd(10) +
      `${npmCol}`.padEnd(10) +
      `${r.status}${flag}`,
  );
}

const notPublished = results.filter(
  (r) => r.status === 'not-published' || r.status === 'unpublished',
);
const drifted = results.filter((r) => r.drift);

if (notPublished.length > 0) {
  console.log(
    `\n${notPublished.length} paquete(s) sin release en npm: ${notPublished.map((r) => r.name).join(', ')}.`,
  );
  console.log('Verifica que el README y las tablas de paquetes los marquen como no publicados.');
}
if (drifted.length > 0) {
  console.log(
    `\n${drifted.length} paquete(s) con version local distinta de la publicada: ${drifted
      .map((r) => `${r.name} (local ${r.localVersion} vs npm ${r.npmVersion})`)
      .join(', ')}.`,
  );
}

if (hadNetworkError) {
  console.error(
    '\nFalló el chequeo de red para uno o mas paquetes (ver "check-failed" arriba). Reintenta.',
  );
  process.exit(1);
}

console.log('\nCheck completo.');
