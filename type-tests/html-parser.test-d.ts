import { expectTypeOf } from "expect-type";
import { isTag, splitHtmlIntoElements } from "html-code-parser";

// isTag(str: string) => boolean.
expectTypeOf(isTag).parameters.toEqualTypeOf<[string]>();
expectTypeOf(isTag("<div>")).toEqualTypeOf<boolean>();

// splitHtmlIntoElements(htmlString: string) => string[].
expectTypeOf(splitHtmlIntoElements).parameters.toEqualTypeOf<[string]>();
expectTypeOf(splitHtmlIntoElements("<p>a</p>")).toEqualTypeOf<string[]>();

// Negative: both take a string, not a number.
// @ts-expect-error isTag needs a string.
isTag(1);
// @ts-expect-error splitHtmlIntoElements needs a string.
splitHtmlIntoElements(1);
