import type { CustomSplitOptions, IterationData } from '../../types';
import { fromRuleToSet } from '../from-rules-to-set/from-rules-to-set';

export const getNextWord = (
  rawData: string,
  options: CustomSplitOptions,
  currentIndex: number,
): IterationData => {
  const { breakCharacters = [], ignoreCharacters = [], customRules = [] } = options;

  let currentWord = '';

  const rulesSet = fromRuleToSet(customRules);

  while (currentIndex < rawData.length && ignoreCharacters.includes(rawData[currentIndex]!)) {
    currentIndex++;
  }

  // Reached the end while skipping ignore-characters: nothing left to emit.
  if (currentIndex >= rawData.length) {
    return { word: '', endWordIndex: null };
  }

  if (breakCharacters.includes(rawData[currentIndex]!)) {
    currentWord += rawData[currentIndex];
    currentIndex++;
    return {
      word: currentWord,
      endWordIndex: currentIndex >= rawData.length ? null : currentIndex - 1,
    };
  }

  let ruleActive: Set<string> | null = null;

  while (
    currentIndex < rawData.length &&
    (!breakCharacters.includes(rawData[currentIndex]!) || ruleActive)
  ) {
    const token = rawData[currentIndex]!;
    if (ruleActive) {
      if (ruleActive.has(token)) {
        ruleActive = null;
      }
    } else {
      const rule = rulesSet.get(token);
      if (rule !== undefined) {
        ruleActive = rule;
      }
    }

    currentWord += rawData[currentIndex];
    currentIndex++;
  }
  return {
    word: currentWord,
    endWordIndex: currentIndex >= rawData.length ? null : currentIndex - 1,
  };
};
