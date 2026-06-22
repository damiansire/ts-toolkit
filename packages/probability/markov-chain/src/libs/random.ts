/**
 * Generates a random integer between 0 (inclusive) and upperBound (exclusive)
 */
const generateRandomInteger = (upperBound: number): number => {
  return Math.floor(Math.random() * upperBound);
};

/**
 * Selects a random element from an array with uniform probability
 */
export const getRandomElementArray = <T>(arr: readonly T[]): T => {
  if (arr.length === 0) {
    throw new Error('getRandomElementArray: el array no puede estar vacío');
  }
  const index = generateRandomInteger(arr.length);
  return arr[index] as T;
};

/**
 * Selects a random element from an array based on conditional probability
 * @param probabilityArr Array of objects with 'probability' field
 */
export const getRandomElementArrayByConditionalProb = <T extends { probability: number }>(
  probabilityArr: readonly T[],
): T => {
  if (probabilityArr.length === 0) {
    throw new Error('getRandomElementArrayByConditionalProb: el array no puede estar vacío');
  }

  let acc = 0;
  let index = -1;

  const wordPoint = Math.random();
  while (acc <= wordPoint && index < probabilityArr.length - 1) {
    index += 1;
    acc += probabilityArr[index]!.probability;
  }

  return probabilityArr[index]!;
};
