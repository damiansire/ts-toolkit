import { TransitionMatrix } from './transition-matrix';
import { getRandomElementArray, getRandomElementArrayByConditionalProb } from './random';

interface ProbabilityWord {
  word: string;
  probability: number;
}

/**
 * Generates random text using Markov chains based on a transition matrix.
 */
export class MarkovTextGenerator {
  private readonly transitionMatrix: TransitionMatrix;
  private readonly probabilityMatrix: Record<string, ProbabilityWord[]>;

  constructor(text: string) {
    this.transitionMatrix = new TransitionMatrix(text);
    this.probabilityMatrix = this.buildProbabilityMatrix();
  }

  /**
   * Builds a probability matrix from the transition matrix, querying it through its
   * public `states()` API instead of reaching into its internal shape.
   */
  private buildProbabilityMatrix(): Record<string, ProbabilityWord[]> {
    const matrix: Record<string, ProbabilityWord[]> = {};
    const states = Object.keys(this.transitionMatrix.transitionMatrix);

    for (const state of states) {
      const transitions = this.transitionMatrix.states(state);
      const amount = this.transitionMatrix.getAmountInState(state);

      matrix[state] = transitions.map((transition) => ({
        word: transition.to,
        probability: transition.count / amount,
      }));
    }

    return matrix;
  }

  /**
   * Generates random text of the requested number of words.
   *
   * @param length Number of words to generate. Must be a non-negative integer.
   * @returns Generated text string with exactly `length` words (space-separated), or
   *   an empty string when the source produced no transitions.
   * @throws {Error} If `length` is negative or not an integer.
   * @example
   * const gen = new MarkovTextGenerator("the quick brown fox");
   * gen.generate(3); // Returns: e.g. "the quick brown"
   */
  generate(length: number = 10): string {
    if (!Number.isInteger(length) || length < 0) {
      throw new Error(`generate: length debe ser un entero no negativo, recibido ${length}`);
    }

    const availableWords = Object.keys(this.probabilityMatrix);

    if (length === 0 || availableWords.length === 0) {
      return '';
    }

    let currentWord = getRandomElementArray(availableWords);
    const words: string[] = [currentWord];

    // We already emitted the seed word, so generate `length - 1` more so the
    // result has exactly `length` words.
    for (let i = 1; i < length; i++) {
      const transitions = this.probabilityMatrix[currentWord];
      if (transitions === undefined || transitions.length === 0) {
        // Dead-end (terminal state with no outgoing transitions): jump to a
        // random word so the chain can continue and still emit `length` words.
        currentWord = getRandomElementArray(availableWords);
      } else {
        const nextWordData = getRandomElementArrayByConditionalProb(transitions);
        currentWord = nextWordData.word;
      }
      words.push(currentWord);
    }

    return words.join(' ');
  }

  /**
   * Gets the probability matrix for inspection.
   */
  getProbabilityMatrix(): Record<string, ProbabilityWord[]> {
    return this.probabilityMatrix;
  }
}
