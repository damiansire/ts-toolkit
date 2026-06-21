import { expectTypeOf } from "expect-type";
import { customSplit } from "custom-string-splitter";

// customSplit(rawData: string, options: CustomSplitOptions) => string[].
expectTypeOf(customSplit).toBeFunction();
expectTypeOf(customSplit).returns.toEqualTypeOf<string[]>();

const result = customSplit("a b", { customRules: [] });
expectTypeOf(result).toEqualTypeOf<string[]>();

// Optional fields are genuinely optional; customRules is required.
customSplit("a b", {
  breakCharacters: [" "],
  ignoreCharacters: ["\n"],
  customRules: [{ open: "<", closed: [">"] }],
});

// Negative: removed no-op options are no longer accepted.
customSplit("a b", {
  // @ts-expect-error `breakWords` was removed (was a silent no-op).
  breakWords: ["and"],
  customRules: [],
});

// Negative: customRules is required.
// @ts-expect-error missing required customRules.
customSplit("a b", {});

// Negative: rawData must be a string.
// @ts-expect-error rawData must be a string.
customSplit(123, { customRules: [] });

// Negative: a rule's shape is enforced.
// @ts-expect-error `closed` must be string[].
customSplit("a", { customRules: [{ open: "<", closed: ">" }] });
