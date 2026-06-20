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

## Commits

Conventional commits in Spanish (`feat(scope): …`, `fix(…)`, `chore(…)`). No Claude
attribution / `Co-Authored-By`. Commit when it makes sense; **push only when asked**.
