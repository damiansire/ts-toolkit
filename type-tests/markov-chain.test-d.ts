import { expectTypeOf } from 'expect-type';
import {
  cleanText,
  getRandomElementArray,
  getRandomElementArrayByConditionalProb,
  MarkovTextGenerator,
  readTxt,
  TransitionMatrix,
} from 'text-markov-chain';
import type { StateData, TransitionState } from 'text-markov-chain';

// Free functions with concrete signatures.
expectTypeOf(cleanText).toEqualTypeOf<(text: string) => string>();
expectTypeOf(readTxt).toEqualTypeOf<(filePath: string) => Promise<string>>();

// getRandomElementArray<T>(readonly T[]): T — infers the element type, no cast.
expectTypeOf(getRandomElementArray).toBeFunction();
expectTypeOf(getRandomElementArray(['a', 'b'])).toEqualTypeOf<string>();
expectTypeOf(getRandomElementArray([1, 2, 3])).toEqualTypeOf<number>();

// The conditional-probability variant constrains T to carry a numeric `probability`.
const weighted = [{ probability: 0.5, word: 'x' }];
expectTypeOf(getRandomElementArrayByConditionalProb(weighted)).toEqualTypeOf<{
  probability: number;
  word: string;
}>();
// @ts-expect-error los elementos deben tener una `probability` numérica.
getRandomElementArrayByConditionalProb([{ word: 'x' }]);

// Public query types.
expectTypeOf<TransitionState>().toEqualTypeOf<{ to: string; count: number }>();
expectTypeOf<StateData>().toHaveProperty('amount').toEqualTypeOf<number>();

// Classes: generator produces text, matrix exposes read-only transitions.
const gen = new MarkovTextGenerator('the quick brown fox');
expectTypeOf(gen.generate()).toEqualTypeOf<string>();
expectTypeOf(gen.generate(5)).toEqualTypeOf<string>();

const tm = new TransitionMatrix('a b a c');
expectTypeOf(tm.states('a')).toEqualTypeOf<readonly TransitionState[]>();
