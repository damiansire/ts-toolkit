#!/usr/bin/env node
// Corre publint + @arethetypeswrong/cli sobre cada paquete publicable.
// Portable (Windows/Linux): resuelve los bin como JS y los corre con node,
// evitando el spawn de .cmd (EINVAL en Windows). Requiere `npm run build` antes.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Resuelve el archivo .js del bin de un paquete instalado (lee su package.json
// directo desde node_modules; no dependemos del exports map del paquete).
function resolveBin(pkgName, binName) {
  const pkgDir = join(root, 'node_modules', pkgName);
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin[binName ?? pkgName];
  return join(pkgDir, bin);
}

const publintBin = resolveBin('publint');
const attwBin = resolveBin('@arethetypeswrong/cli', 'attw');

function run(binJs, args) {
  execFileSync(process.execPath, [binJs, ...args], { stdio: 'inherit' });
}

// Descubre los paquetes publicables: packages/{cat}/{name} con package.json sin "private": true.
const packagesDir = join(root, 'packages');
const pkgDirs = [];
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
    pkgDirs.push({ dir, name: pkg.name, pkg });
  }
}

// --- Cobertura de gates estructurales (anti-drift) --------------------------
// Cada paquete publicable DEBE tener una entrada en .size-limit.json apuntando a
// su dist y un type-test (type-tests/*.test-d.ts que importe su nombre npm). Sin
// este chequeo, un paquete nuevo quedaba fuera de `size` y `test:types` con verde
// falso — justo lo que pasó con json-portable-db y text-markov-chain.
function checkStructuralCoverage() {
  const problems = [];

  const sizeLimit = JSON.parse(readFileSync(join(root, '.size-limit.json'), 'utf8'));
  const sizePaths = sizeLimit.map((e) => String(e.path ?? '').replace(/\\/g, '/'));

  const typeTestsDir = join(root, 'type-tests');
  const typeTestFiles = readdirSync(typeTestsDir).filter((f) => f.endsWith('.test-d.ts'));
  const typeTestBlob = typeTestFiles
    .map((f) => readFileSync(join(typeTestsDir, f), 'utf8'))
    .join('\n');

  for (const { dir, name } of pkgDirs) {
    const rel = dir.slice(root.length + 1).replace(/\\/g, '/'); // packages/<cat>/<name>
    if (!sizePaths.some((p) => p.startsWith(`${rel}/`))) {
      problems.push(`.size-limit.json no tiene entrada para "${name}" (${rel}/dist)`);
    }
    if (!typeTestBlob.includes(`'${name}'`) && !typeTestBlob.includes(`"${name}"`)) {
      problems.push(`type-tests/ no cubre "${name}" (ningún *.test-d.ts lo importa)`);
    }
  }

  if (sizeLimit.length !== pkgDirs.length) {
    problems.push(
      `.size-limit.json tiene ${sizeLimit.length} entradas pero hay ${pkgDirs.length} paquetes publicables`,
    );
  }
  if (typeTestFiles.length !== pkgDirs.length) {
    problems.push(
      `type-tests/ tiene ${typeTestFiles.length} archivos pero hay ${pkgDirs.length} paquetes publicables`,
    );
  }

  if (problems.length > 0) {
    console.error('\nCobertura estructural INCOMPLETA (size-limit / type-tests):');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `Cobertura estructural OK: ${pkgDirs.length} paquetes publicables con size-limit y type-test.`,
  );
}

checkStructuralCoverage();

let failed = false;
for (const { dir, name, pkg } of pkgDirs) {
  console.log(`\n=== ${name} ===`);

  // publint: valida exports/types/files del paquete construido.
  try {
    run(publintBin, ['--strict', dir]);
  } catch {
    console.error(`publint FAILED for ${name}`);
    failed = true;
  }

  // attw: empaqueta el tarball y verifica que los tipos resuelvan en todos los modos.
  // Reglas a ignorar (documentadas y revisables) van en package.json: { "attw": { "ignoreRules": [...] } }.
  const ignoreRules = Array.isArray(pkg.attw?.ignoreRules) ? pkg.attw.ignoreRules : [];
  const attwArgs = ['--pack', dir];
  if (ignoreRules.length > 0) attwArgs.push('--ignore-rules', ...ignoreRules);
  try {
    run(attwBin, attwArgs);
  } catch {
    console.error(`attw FAILED for ${name}`);
    failed = true;
  }
}

if (failed) {
  console.error('\nPackaging checks FAILED.');
  process.exit(1);
}
console.log('\nAll packaging checks passed.');
