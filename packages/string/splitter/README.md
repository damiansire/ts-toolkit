# custom-string-splitter

Splits a string into tokens using configurable break characters, ignore
characters, and custom open/close delimiter rules that keep delimited spans
(e.g. quoted strings) intact.

> **Not published to npm.** This package is developed in this monorepo but has
> no release on the npm registry (`npm view custom-string-splitter` returns
> 404). Install it from a git checkout or a local tarball if you need it.

## API

### `customSplit(rawData: string, options: CustomSplitOptions): string[]`

- `breakCharacters?: readonly string[]`: single characters that terminate the
  current token and are emitted as their own token.
- `ignoreCharacters?: readonly string[]`: single characters skipped while
  scanning (e.g. whitespace).
- `customRules: readonly Rule[]`: open/close delimiter rules (`{ open, closed }`)
  that keep a delimited span intact instead of splitting inside it.

```ts
import { customSplit } from 'custom-string-splitter';

customSplit('const x = 5', {
  breakCharacters: ['=', ' '],
  ignoreCharacters: [' '],
  customRules: [],
});
// => ["const", "=", "5"]
```

## License

MIT
