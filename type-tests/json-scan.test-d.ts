import { expectTypeOf } from "expect-type";
import { getByTag, getJSONShape, loadJSONFile } from "json-scan";

// json-scan is compiled from JS, so its inferred types are loose, but the
// public surface must still resolve and be callable from a TS consumer.
expectTypeOf(getByTag).toBeFunction();
expectTypeOf(getJSONShape).toBeFunction();
expectTypeOf(loadJSONFile).toBeFunction();

// getByTag(json, tag) => any[]; the array return is part of the contract.
expectTypeOf(getByTag({ a: 1 }, "a")).toEqualTypeOf<any[]>();

// getJSONShape(json) => object.
expectTypeOf(getJSONShape({ a: 1 })).toEqualTypeOf<{}>();

// Negative: the tag argument is required.
// @ts-expect-error getByTag needs a tag argument.
getByTag({ a: 1 });
