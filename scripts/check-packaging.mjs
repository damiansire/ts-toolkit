#!/usr/bin/env node
// Corre publint + @arethetypeswrong/cli sobre cada paquete publicable.
// Portable (Windows/Linux): resuelve los bin como JS y los corre con node,
// evitando el spawn de .cmd (EINVAL en Windows). Requiere `npm run build` antes.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Resuelve el archivo .js del bin de un paquete instalado (lee su package.json
// directo desde node_modules; no dependemos del exports map del paquete).
function resolveBin(pkgName, binName) {
  const pkgDir = join(root, "node_modules", pkgName);
  const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin[binName ?? pkgName];
  return join(pkgDir, bin);
}

const publintBin = resolveBin("publint");
const attwBin = resolveBin("@arethetypeswrong/cli", "attw");

function run(binJs, args) {
  execFileSync(process.execPath, [binJs, ...args], { stdio: "inherit" });
}

// Descubre los paquetes publicables: packages/{cat}/{name} con package.json sin "private": true.
const packagesDir = join(root, "packages");
const pkgDirs = [];
for (const cat of readdirSync(packagesDir, { withFileTypes: true })) {
  if (!cat.isDirectory()) continue;
  for (const name of readdirSync(join(packagesDir, cat.name), { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const dir = join(packagesDir, cat.name, name.name);
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    } catch {
      continue;
    }
    if (pkg.private === true) continue;
    pkgDirs.push({ dir, name: pkg.name, pkg });
  }
}

let failed = false;
for (const { dir, name, pkg } of pkgDirs) {
  console.log(`\n=== ${name} ===`);

  // publint: valida exports/types/files del paquete construido.
  try {
    run(publintBin, ["--strict", dir]);
  } catch {
    console.error(`publint FAILED for ${name}`);
    failed = true;
  }

  // attw: empaqueta el tarball y verifica que los tipos resuelvan en todos los modos.
  // Reglas a ignorar (documentadas y revisables) van en package.json: { "attw": { "ignoreRules": [...] } }.
  const ignoreRules = Array.isArray(pkg.attw?.ignoreRules) ? pkg.attw.ignoreRules : [];
  const attwArgs = ["--pack", dir];
  if (ignoreRules.length > 0) attwArgs.push("--ignore-rules", ...ignoreRules);
  try {
    run(attwBin, attwArgs);
  } catch {
    console.error(`attw FAILED for ${name}`);
    failed = true;
  }
}

if (failed) {
  console.error("\nPackaging checks FAILED.");
  process.exit(1);
}
console.log("\nAll packaging checks passed.");
