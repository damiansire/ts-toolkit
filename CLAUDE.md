# CLAUDE.md

Instructions for AI assistants working on **ts-toolkit** — a monorepo of small,
tested TypeScript utilities, each published to npm under its own name.

## Quick Reference

```bash
npm install            # setup (npm workspaces)
npm test               # run every package's tests
npm run build          # build all packages
npm test -w <pkg>      # test a single package (e.g. -w deep-compare)
```

## Structure

```
packages/{category}/{name}/
  src/{name}.ts          # implementation
  src/{name}.spec.ts     # tests, co-located (vitest/jest)
  src/index.ts           # barrel: re-exports the public API
  package.json           # exports map + "sideEffects": false + files:["dist"]
  tsconfig.json          # extends ../../../tsconfig.base.json
```

Categories in use: `string/`, `data/`, `date/`. Root `tsconfig.base.json` holds the
strict compiler options; each package only sets `target`/`module`/`outDir`/`rootDir`.

## Design Principles

- **One job per package.** Small, focused, single-responsibility. If it grows two
  responsibilities, split it.
- **Simplicity:** the simplest interface for the 85% use case. No complex option bags.
- **Don't reimplement** what modern JS already covers (`Array.isArray`, `Number.isNaN`,
  `structuredClone`, `Object.groupBy`) or TC39 Stage 3+ proposals. Audit existing utils
  with this filter — delete what the platform now does.
- **Types are the product.** Perfect inference, never `any`. Public types must be exported
  from the barrel. Prefer discriminated unions over `T | undefined` + flags.

## Coding Conventions

- `for` loops over `reduce` when it's clearer/faster (local mutation is fine).
- Built-in JS over custom helpers.
- Type params: `T` elements, `K` keys, `E` errors.
- `readonly T[]` for array params that aren't mutated.
- Validate inputs and `throw` a clear `Error` (don't return silently-wrong values).
- Detailed JSDoc on every public function: `@template`, `@param`, `@returns`, `@throws`, `@example`.

## New function / package checklist

1. `src/{name}.ts` — implementation (+ full JSDoc).
2. `src/{name}.spec.ts` — tests, co-located; cover edge cases, not just the happy path.
3. Re-export from `src/index.ts`.
4. `package.json`: `exports` map (types/import/require), `"sideEffects": false` (or
   `["**/*.css"]` if it imports styles), `files: ["dist"]`, `license: "MIT"`.
5. `tsconfig.json` extends `../../../tsconfig.base.json`. Run `npm test -w <pkg>` green.

## Estándar nivel mundial

Este repo se **construye contra la barra**, no se audita al final. Todo código nuevo
nace cumpliendo esto (principios del `fellow-standard` del corpus fragua).

**Principios (el "¿me contratarían?" de un Fellow):**

- **Borrable sin cirugía.** Una feature se elimina sin tocar medio repo. Nada de
  god-objects ni estado global mutado desde varios módulos.
- **Los boundaries se observan, no se tragan.** Un fallo en un límite (I/O, backup,
  parseo) se loguea/mide o se propaga — nunca `.catch(() => {})` mudo. Discriminá el
  error esperado (p. ej. `ENOENT`) del real.
- **Tipos honestos.** Cero `any`/`as Type`/`!` en producción. Un cast sobre datos que
  en runtime son `unknown` (leídos de disco/JSON) exige un type-guard real, no fe.
- **Tests que gatean.** El test debe **fallar** si se rompe lo que promete su nombre.
  Nada de test-teatro (grep del source, asserts always-green). Comportamiento, no texto.
- **Gates que gatean, no que decoran.** Si un gate no puede reprobar, no es un gate.

**Gates duros (todos en `npm run ci` y en el workflow — verde obligatorio):**
`lint` (eslint `--max-warnings 0`, `consistent-type-imports`) · `lint:deps` (sherif,
versiones consistentes) · `lint:circular` (dpdm, cero circulares) · `build` →
`typecheck` (tsc estricto, **build antes de typecheck**) · `test` · `test:types`
(`*.test-d.ts` por paquete publicable) · `size` (presupuesto gzip) · `check:packaging`
(publint + attw + gate anti-drift de `scripts/check-packaging.mjs`).

`tsconfig.base.json` es max-estricto: `strict`, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`,
`noImplicitReturns`, `noUnusedLocals/Parameters`.

**Deuda declarada (diferida, no olvidada — un `/fragua adoptar` la cierra):** build
dual ESM/CJS real (hoy import/require apuntan al mismo CJS) · gate `knip` de dead-code
(necesita `knip.json` curado) · cobertura 100% como gate · port de `json-scan` a TS
(hoy es una isla JS-CommonJS sin typecheck) · benchmarks `vitest bench`.

## Commits

Conventional commits in Spanish (`feat(scope): …`, `fix(…)`, `chore(…)`). No Claude
attribution / `Co-Authored-By`. Commit when it makes sense; **push only when asked**.
