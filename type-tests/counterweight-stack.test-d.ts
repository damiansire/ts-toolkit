import { expectTypeOf } from 'expect-type';
import { CounterweightStack } from 'counterweight-stack';
import type { CounterweightRule } from 'counterweight-stack';

// CounterweightRule<T> is a generic, exported type. `counterweights` is a
// readonly input (the stack never mutates the caller's rule array).
expectTypeOf<CounterweightRule<number>>().toEqualTypeOf<{
  mainElement: number;
  counterweights: readonly number[];
}>();

// The element type threads through the whole class via the generic.
const stack = new CounterweightStack<string>([{ mainElement: 'key', counterweights: ['lock'] }]);
expectTypeOf(stack).toEqualTypeOf<CounterweightStack<string>>();

// push takes a T and returns void.
expectTypeOf(stack.push).parameters.toEqualTypeOf<[string]>();
expectTypeOf(stack.push).returns.toEqualTypeOf<void>();

// pop / peek return `T | undefined` (the stack may be empty).
expectTypeOf(stack.pop('lock')).toEqualTypeOf<string | undefined>();
expectTypeOf(stack.peek()).toEqualTypeOf<string | undefined>();

// boolean / number accessors.
expectTypeOf(stack.isEmpty()).toEqualTypeOf<boolean>();
expectTypeOf(stack.size()).toEqualTypeOf<number>();
expectTypeOf(stack.compareTop('x')).toEqualTypeOf<boolean>();
expectTypeOf(stack.clear()).toEqualTypeOf<void>();

// Negative: the generic is enforced — a number is not a valid string element.
// @ts-expect-error string stack rejects number push.
stack.push(1);

// Negative: the constructor rules must match the element type.
// @ts-expect-error counterweights must be number[] for a number stack.
new CounterweightStack<number>([{ mainElement: 1, counterweights: ['x'] }]);
