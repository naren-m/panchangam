import { describe, expect, it } from 'vitest';
import { durmuhurtamNumbers } from './muhurtaQuality';

describe('durmuhurtamNumbers', () => {
  // The expected numbers are the muhurta lords named in the cited verse.
  it.each([
    ['Sunday', '2025-01-12', [14]],
    ['Monday', '2025-01-13', [9, 12]],
    ['Tuesday', '2025-01-14', [4, 22]],
    ['Wednesday', '2025-01-15', [8]],
    ['Thursday', '2025-01-16', [6, 12]],
    ['Friday', '2025-01-17', [4, 9]],
    ['Saturday', '2025-01-18', [1, 2]],
    ['an unreadable date', '', []],
  ])('on %s', (_day, date, numbers) => {
    expect(durmuhurtamNumbers(date)).toEqual(numbers);
  });
});
