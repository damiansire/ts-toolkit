import { cleanText } from "./text";

/** Outgoing transitions from a single state and the total count of observations. */
export interface StateData {
  /** Map of next-state -> number of observed transitions. */
  states: { [to: string]: number };
  /** Total number of transitions observed leaving this state. */
  amount: number;
}

/** A single outgoing transition exposed by the public query API. */
export interface TransitionState {
  to: string;
  /** Number of times this transition was observed. */
  count: number;
}

export class TransitionMatrix {
  readonly transitionMatrix: Record<string, StateData>;

  constructor(text: string) {
    this.transitionMatrix = {};
    this.fillTransitionMatrix(text);
  }

  fillTransitionMatrix(text: string): void {
    const cleanedText = this.cleanText(text);
    if (cleanedText === "") {
      return;
    }
    const words = cleanedText.split(" ");
    let prevWord: string | undefined;
    for (const currentWord of words) {
      if (prevWord !== undefined) {
        this.addElement(prevWord, currentWord);
      }
      prevWord = currentWord;
    }
  }

  addElement(from: string, to: string): void {
    const state = this.transitionMatrix[from];
    if (!state) {
      this.transitionMatrix[from] = {
        states: { [to]: 1 },
        amount: 1,
      };
    } else if (!state.states[to]) {
      state.states[to] = 1;
      state.amount++;
    } else {
      state.states[to]++;
      state.amount++;
    }
  }

  getOcurrences(from: string, to: string): number {
    return this.transitionMatrix[from]?.states[to] ?? 0;
  }

  getAmountInState(fromState: string): number {
    return this.transitionMatrix[fromState]?.amount ?? 0;
  }

  /**
   * Returns the outgoing transitions from a state as a read-only list, encapsulating
   * the internal `states`/`amount` shape so consumers don't reach into private fields.
   */
  states(from: string): readonly TransitionState[] {
    const state = this.transitionMatrix[from];
    if (!state) {
      return [];
    }
    return Object.entries(state.states).map(([to, count]) => ({ to, count }));
  }

  cleanText(txt: string): string {
    return cleanText(txt);
  }
}
