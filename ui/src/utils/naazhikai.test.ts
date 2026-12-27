import { describe, expect, it } from 'vitest';
import { eventTimeLabel, naazhikaiLabel, toNaazhikai } from './naazhikai';

const SUNRISE = 6 * 60 + 12;

describe('naazhikai from sunrise', () => {
  // Worked by hand: 1 naazhikai = 24 minutes, 1 vinaazhikai = 24 seconds.
  it.each([
    ['at sunrise', 0, 0, 0],
    ['one minute later', 1, 0, 2],
    ['24 minutes later', 24, 1, 0],
    ['6 hours later', 360, 15, 0],
    ['just before the next sunrise', 1439, 59, 57],
    ['24 minutes before sunrise, on the previous day', -24, 59, 0],
    ['at the next sunrise', 1440, 0, 0],
  ])('%s', (_n, after, naazhikai, vinaazhikai) => {
    expect(toNaazhikai(SUNRISE + after, SUNRISE)).toEqual({ naazhikai, vinaazhikai });
  });

  it('keeps the clock time beside it, and alone when sunrise cannot be read', () => {
    const label = naazhikaiLabel('06:12:00');
    expect(eventTimeLabel('06:36:00-12:12:00', '24', label)).toBe(
      '1 naazhikai 0 vinaazhikai (06:36) - 15 naazhikai 0 vinaazhikai (12:12)');
    expect(eventTimeLabel('06:36:00', '24', naazhikaiLabel(''))).toBe('06:36');
  });
});
