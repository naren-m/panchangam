import { describe, expect, it } from 'vitest';

import {
  countCalendarDaysInclusive,
  formatTimeRange,
  getCalendarDayDifference,
  getCalendarDayOfYear,
  parseApiDate,
} from './dateHelpers';

describe('dateHelpers', () => {
  it('parses API dates as local calendar dates', () => {
    const parsed = parseApiDate('2024-01-15');

    expect(parsed.getFullYear()).toBe(2024);
    expect(parsed.getMonth()).toBe(0);
    expect(parsed.getDate()).toBe(15);
  });

  it('counts calendar days across daylight-saving changes', () => {
    expect(countCalendarDaysInclusive(new Date(2024, 10, 1), new Date(2024, 10, 30))).toBe(30);
  });

  it('measures signed calendar day differences across daylight-saving changes', () => {
    const beforeFallBack = new Date(2024, 10, 1);
    const afterFallBack = new Date(2024, 10, 6, 12);

    expect(getCalendarDayDifference(beforeFallBack, afterFallBack)).toBe(5);
    expect(getCalendarDayDifference(afterFallBack, beforeFallBack)).toBe(-5);
  });

  it('gets the calendar day of year across daylight-saving changes', () => {
    expect(getCalendarDayOfYear(new Date(2024, 2, 11))).toBe(71);
  });

  it.each([
    ['one time, 12 hour', '07:20:42', '12', '7:20 AM'],
    ['one time, 24 hour', '07:20:42', '24', '07:20'],
    ['one afternoon time, 12 hour', '15:44:00', '12', '3:44 PM'],
    ['range, 12 hour', '08:00:00-09:26:00', '12', '8:00 AM - 9:26 AM'],
    ['range, 24 hour', '08:00:00-09:26:00', '24', '08:00 - 09:26'],
    ['empty', '', '12', ''],
    ['undefined', undefined, '12', ''],
  ] as const)('formatTimeRange: %s', (_n, input, format, expected) => {
    expect(formatTimeRange(input, format)).toBe(expected);
  });
});
