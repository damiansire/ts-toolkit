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
  // Desestructurar y validar el primero narrowea a T (T extiende {probability},
  // nunca es undefined salvo array vacío), así el resto del cuerpo no necesita
  // non-null assertions (`!`) sobre accesos indexados.
  const [first, ...rest] = probabilityArr;
  if (first === undefined) {
    throw new Error('getRandomElementArrayByConditionalProb: el array no puede estar vacío');
  }

  const wordPoint = Math.random();
  let acc = first.probability;
  let chosen: T = first;
  // Devuelve el primer elemento cuya probabilidad acumulada supera el punto
  // aleatorio; si la suma no lo alcanza (no suman 1), queda el último. Mismo
  // comportamiento que el barrido por índice previo.
  for (const item of rest) {
    if (acc > wordPoint) {
      break;
    }
    chosen = item;
    acc += item.probability;
  }

  return chosen;
};
