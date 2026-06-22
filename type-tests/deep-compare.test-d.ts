import { expectTypeOf } from 'expect-type';
import { deepEqual } from 'objects-deep-compare';

// The public API is the named export `deepEqual`.
expectTypeOf(deepEqual).toBeFunction();

// Signature: (unknown, unknown) => boolean. It must accept any two values
// without the consumer needing a cast, and always return a plain boolean.
expectTypeOf(deepEqual).parameters.toEqualTypeOf<[unknown, unknown]>();
expectTypeOf(deepEqual).returns.toEqualTypeOf<boolean>();

// Real consumer calls infer to boolean.
expectTypeOf(deepEqual({ a: 1 }, { a: 1 })).toEqualTypeOf<boolean>();
expectTypeOf(deepEqual([1, 2], [1, 2])).toEqualTypeOf<boolean>();
expectTypeOf(deepEqual(1, 'x')).toEqualTypeOf<boolean>();

// Because the params are `unknown`, mismatched types must NOT be a type error.
deepEqual(new Date(), new Map());
deepEqual(null, undefined);

// Negative: it does not return a non-boolean.
// @ts-expect-error deepEqual returns boolean, not string.
const _s: string = deepEqual(1, 1);
void _s;
