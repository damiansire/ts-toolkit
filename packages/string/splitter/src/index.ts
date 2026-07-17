import type { CustomSplitOptions, IterationData } from './types';
import { getNextWord } from './libs/get-next-word/get-next-word';

/**
 * Splits a string into tokens using configurable break characters, ignore
 * characters and custom open/close delimiter rules that keep delimited spans
 * (e.g. quoted strings) intact.
 *
 * @param rawData The string to tokenize.
 * @param options Tokenization options.
 * @returns The tokens in order. Includes break characters as their own tokens.
 * @example
 * customSplit("const x = 5", {
 *   breakCharacters: ["=", " "],
 *   ignoreCharacters: [" "],
 *   customRules: [],
 * });
 * // Returns: ["const", "=", "5"]
 */
export const customSplit = (rawData: string, options: CustomSplitOptions): string[] => {
  const secuenceArray: string[] = [];
  for (let index = 0; index < rawData.length; index++) {
    const nextWord: IterationData = getNextWord(rawData, options, index);
    if (nextWord.word) {
      secuenceArray.push(nextWord.word);
    }
    // `endWordIndex === null` means the scan consumed the rest of the string; stop
    // instead of re-tokenizing the already-consumed suffix (which duplicated tokens).
    if (nextWord.endWordIndex === null) {
      break;
    }
    index = nextWord.endWordIndex;
  }

  return secuenceArray;
};
