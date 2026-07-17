# ts-toolkit

[![CI](https://github.com/damiansire/ts-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/damiansire/ts-toolkit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A cohesive suite of small, tested TypeScript utilities, organized by domain.
Most are published to npm under their own name; 3 of 9 are not yet published
or were unpublished, noted in the npm column below. Built and maintained since 2023.

## Packages

### `data/`

| Package                    | npm                    | What it does                                                                          |
| -------------------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| `data/json-scan`           | `json-scan`            | Parse JSON files and report structured information about them                         |
| `data/json-portable-db`    | `json-portable-db`     | File-backed JSON database: memory-first reads (O(1) by `id`), debounced atomic writes |
| `data/deep-compare`        | `objects-deep-compare` | Deeply compare objects and arrays — tiny, dependency-free                             |
| `data/counterweight-stack` | `counterweight-stack`  | A LIFO stack where popping requires a specific counterweight element                  |

### `string/`

| Package              | npm                                         | What it does                                               |
| -------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| `string/replace-all` | `replace-all-custom`                        | Replace all literal occurrences of a substring in a string |
| `string/splitter`    | `custom-string-splitter` (not published)    | Flexible custom string splitting                           |
| `string/html-parser` | `html-code-parser` (unpublished 2024-06-29) | Extract structured information from HTML in JavaScript     |

### `date/`

| Package            | npm               | What it does                               |
| ------------------ | ----------------- | ------------------------------------------ |
| `date/date-wizard` | `date-wizard-pro` | Lightweight date manipulation & formatting |

### `probability/`

| Package                    | npm                                 | What it does                                                            |
| -------------------------- | ----------------------------------- | ----------------------------------------------------------------------- |
| `probability/markov-chain` | `text-markov-chain` (not published) | Generate random text with Markov chains (word-transition probabilities) |

## Development

This is an npm-workspaces monorepo.

```bash
npm install
npm run build   # build every package
npm test        # test every package
```

## Quality gates

CI runs on every push, across Node 18/20/22, and every gate must be green:

- **Lint** — ESLint across the whole tree.
- **Dep versions** ([sherif](https://github.com/pigeonposse/sherif)) — consistent dependency versions across workspaces.
- **Circular imports** ([dpdm](https://github.com/gishans/dpdm)) — zero circular imports in public barrels.
- **Build → typecheck** — every package builds first, then strict `tsc` runs against the compiled output.
- **Test** — unit tests per package.
- **Type-tests** — `*.test-d.ts` files verify the public API's inferred types.
- **Bundle-size budget** — gzip size ceiling per package.
- **Packaging** ([publint](https://publint.dev/) + [attw](https://github.com/arethetypeswrong/arethetypeswrong.github.io)) — correct `exports` maps and resolvable types.

`npm run check:npm-published` checks the real npm registry against the table
above (published / not published / unpublished, plus version drift). It is a
manual gate, not part of `npm run ci` (it depends on network access to the
registry, and this repo already runs an 8-stage CI for a handful of small
utilities): run it before editing the table or any npm badge.
