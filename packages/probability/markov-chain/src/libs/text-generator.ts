const { TransitionMatrix } = require("./transition-matrix");
const { getRandomElementArray, getRandomElementArrayByConditionalProb } = require("./random");

interface ProbabilityWord {
    word: string;
    probability: number;
}

/**
 * Generates random text using Markov chains based on a transition matrix
 */
export class MarkovTextGenerator {
    private transitionMatrix: any;
    private probabilityMatrix: Record<string, ProbabilityWord[]>;

    constructor(text: string) {
        this.transitionMatrix = new TransitionMatrix(text);
        this.probabilityMatrix = this.buildProbabilityMatrix();
    }

    /**
     * Builds a probability matrix from the transition matrix
     */
    private buildProbabilityMatrix(): Record<string, ProbabilityWord[]> {
        const matrix: Record<string, ProbabilityWord[]> = {};
        const states = Object.keys(this.transitionMatrix.transitionMatrix);

        for (const state of states) {
            const stateData = this.transitionMatrix.transitionMatrix[state];
            const nextStates = Object.keys(stateData.states);

            matrix[state] = nextStates.map((nextState) => ({
                word: nextState,
                probability: stateData.states[nextState] / stateData.amount,
            }));
        }

        return matrix;
    }

    /**
     * Generates random text of specified length
     * @param length Number of words to generate
     * @returns Generated text string
     */
    generate(length: number = 10): string {
        const availableWords = Object.keys(this.probabilityMatrix);

        if (availableWords.length === 0) {
            return "";
        }

        let currentWord = getRandomElementArray(availableWords);
        let generatedText = currentWord;

        for (let i = 0; i < length; i++) {
            // If current word has no next states, pick a random word
            while (!this.probabilityMatrix[currentWord] || this.probabilityMatrix[currentWord].length === 0) {
                currentWord = getRandomElementArray(availableWords);
            }

            // Select next word based on probability
            const nextWordData = getRandomElementArrayByConditionalProb(this.probabilityMatrix[currentWord]);
            currentWord = nextWordData.word;
            generatedText += ` ${currentWord}`;
        }

        return generatedText;
    }

    /**
     * Gets the probability matrix for inspection
     */
    getProbabilityMatrix(): Record<string, ProbabilityWord[]> {
        return this.probabilityMatrix;
    }
}

module.exports = { MarkovTextGenerator };
