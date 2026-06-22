# ts-toolkit

A cohesive suite of small, tested TypeScript utilities, organized by domain
and each published to npm under its own name. Built and maintained since 2023.

## Packages

### `data/`

| Package                    | npm                    | What it does                                                         |
| -------------------------- | ---------------------- | -------------------------------------------------------------------- |
| `data/json-scan`           | `json-scan`            | Parse JSON files and report structured information about them        |
| `data/deep-compare`        | `objects-deep-compare` | Deeply compare objects and arrays — tiny, dependency-free            |
| `data/counterweight-stack` | `counterweight-stack`  | A LIFO stack where popping requires a specific counterweight element |

### `string/`

| Package              | npm                      | What it does                                               |
| -------------------- | ------------------------ | ---------------------------------------------------------- |
| `string/replace-all` | `replace-all-custom`     | Replace all literal occurrences of a substring in a string |
| `string/splitter`    | `custom-string-splitter` | Flexible custom string splitting                           |
| `string/html-parser` | `html-code-parser`       | Extract structured information from HTML in JavaScript     |

### `date/`

| Package            | npm               | What it does                               |
| ------------------ | ----------------- | ------------------------------------------ |
| `date/date-wizard` | `date-wizard-pro` | Lightweight date manipulation & formatting |

## Development

This is an npm-workspaces monorepo.

```bash
npm install
npm run build   # build every package
npm test        # test every package
```
