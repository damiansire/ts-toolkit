import * as fc from 'fast-check';

import { getRandomElementArray, getRandomElementArrayByConditionalProb } from '../libs/random';

/**
 * Property-based tests: en vez de fijar Math.random() a un valor puntual
 * (como en random.spec.ts), acá se deja correr el generador real miles de
 * veces y se verifica que la frecuencia empírica converge al valor teórico.
 * Es una garantía matemática inherente (ley de los grandes números), no algo
 * inventado para el test: si el barrido acumulado de
 * getRandomElementArrayByConditionalProb o el índice uniforme de
 * getRandomElementArray tuvieran un sesgo, esta convergencia fallaría.
 */

const SAMPLES = 5000;
const TOLERANCE = 0.05; // 5 puntos porcentuales, holgado para 5000 muestras

describe('getRandomElementArrayByConditionalProb — convergencia empírica', () => {
  it('la frecuencia de cada elemento converge a su probabilidad teórica', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 2, maxLength: 6 }), (weights) => {
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        const items = weights.map((weight, index) => ({ probability: weight / total, index }));

        const counts = new Array<number>(items.length).fill(0);
        for (let i = 0; i < SAMPLES; i++) {
          const chosen = getRandomElementArrayByConditionalProb(items);
          counts[chosen.index] = (counts[chosen.index] ?? 0) + 1;
        }

        for (const item of items) {
          const empirical = (counts[item.index] ?? 0) / SAMPLES;
          expect(Math.abs(empirical - item.probability)).toBeLessThan(TOLERANCE);
        }
      }),
      { numRuns: 15 },
    );
  });
});

describe('getRandomElementArray — convergencia empírica a distribución uniforme', () => {
  it('cada elemento del array es elegido con frecuencia ~1/n', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 2, max: 8 }), (n) => {
        const arr = Array.from({ length: n }, (_, index) => index);
        const expected = 1 / n;

        const counts = new Array<number>(n).fill(0);
        for (let i = 0; i < SAMPLES; i++) {
          const chosen = getRandomElementArray(arr);
          counts[chosen] = (counts[chosen] ?? 0) + 1;
        }

        for (const count of counts) {
          expect(Math.abs(count / SAMPLES - expected)).toBeLessThan(TOLERANCE);
        }
      }),
      { numRuns: 15 },
    );
  });
});
