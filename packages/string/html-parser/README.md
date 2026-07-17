# html-code-parser

Lightweight helpers to detect whether a string is an HTML tag and to split an
HTML string into its top-level elements and text nodes.

## Install

> **Not currently on npm.** `html-code-parser` was published and later
> unpublished from the registry (2024-06-29); `npm view html-code-parser`
> returns 404 today. Install from a git checkout or a local tarball until it
> is republished.

```bash
npm install html-code-parser
```

This package is **ESM-only** (`"type": "module"`). Import it from ESM, or use a
dynamic `import()` from CommonJS.

## API

### `isTag(str: string): boolean`

Returns `true` when `str` is a single, well-formed HTML tag (opening, closing or
self-closing, optionally with attributes), otherwise `false`. Input is validated
with a linear, backtracking-free matcher and an upper length bound, so it is safe
to run over untrusted input without risking catastrophic regex backtracking
(ReDoS).

```ts
import { isTag } from 'html-code-parser';

isTag('<div>'); // true
isTag('<img src="a.png" />'); // true
isTag('<button (click)="go()">'); // true (Angular-style event binding)
isTag('hello'); // false
```

### `splitHtmlIntoElements(htmlString: string): string[]`

Splits an HTML string into its top-level elements and text nodes, in document
order. Nesting is tracked by counting `<`/`>`; it targets well-formed, simple
markup. For input where `<`/`>` appear inside attribute values, comments or
CDATA, the split is not guaranteed to be correct — use a real tokenizer for that.

```ts
import { splitHtmlIntoElements } from 'html-code-parser';

splitHtmlIntoElements('<div><p>Hi</p></div>');
// ["<div>", "<p>", "Hi", "</p>", "</div>"]
```

## License

MIT
