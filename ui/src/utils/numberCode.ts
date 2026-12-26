// The number code of the old astronomy books: each word stands for a digit (or two),
// and the first word gives the right-hand end of the number.

export interface NumberWord {
  word: string;
  value: number;
  /** Why the word stands for this value. */
  why: string;
}

export const decodeNumberWords = (words: readonly NumberWord[]): number =>
  Number(words.map(w => String(w.value)).reverse().join(''));
