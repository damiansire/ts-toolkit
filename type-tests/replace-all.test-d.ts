import { expectTypeOf } from "expect-type";
import replaceAllCustom from "replace-all-custom";

// Default export: (text: string, replacements: { from: string; to: string }) => string.
expectTypeOf(replaceAllCustom).toBeFunction();
expectTypeOf(replaceAllCustom).returns.toEqualTypeOf<string>();
expectTypeOf(replaceAllCustom).parameters.toEqualTypeOf<
  [string, { from: string; to: string }]
>();

expectTypeOf(replaceAllCustom("a.b", { from: ".", to: "-" })).toEqualTypeOf<string>();

// Negative: replacements must carry both `from` and `to`.
// @ts-expect-error missing `to`.
replaceAllCustom("a", { from: "x" });

// Negative: text must be a string.
// @ts-expect-error text must be a string.
replaceAllCustom(1, { from: "a", to: "b" });
