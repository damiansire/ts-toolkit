export interface Rule {
  open: string;
  closed: string[];
}

export interface CustomSplitOptions {
  /** Single characters that terminate the current token and are emitted as their own token. */
  breakCharacters?: string[];
  /** Single characters skipped while scanning (e.g. whitespace, newlines, tabs). */
  ignoreCharacters?: string[];
  /** Open/close delimiter rules that keep a delimited span (e.g. a quoted string) intact. */
  customRules: Rule[];
}

export interface IterationData {
  word: string;
  endWordIndex: number | null;
}
