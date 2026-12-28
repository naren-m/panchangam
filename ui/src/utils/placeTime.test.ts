import { describe, expect, it } from 'vitest';
import { instantsAt, startOfDay } from './placeTime';

const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z');

describe('a clock time in the past, by the rules of its place and year', () => {
  it.each<[string, string, string, string, string[]]>([
    ['India today', 'Asia/Kolkata', '1999-06-15', '06:00', ['1999-06-15T00:30:00Z']],
    ['India in 1943: war time, UTC+6:30', 'Asia/Kolkata', '1943-07-10', '06:00', ['1943-07-09T23:30:00Z']],
    ['India after the war', 'Asia/Kolkata', '1946-07-10', '06:00', ['1946-07-10T00:30:00Z']],
    ['India in 1900: local time, UTC+5:21:10', 'Asia/Kolkata', '1900-06-15', '06:00', ['1900-06-15T00:38:50Z']],
    ['California, standard time', 'America/Los_Angeles', '1990-01-04', '14:15', ['1990-01-04T22:15:00Z']],
    ['California, daylight saving time', 'America/Los_Angeles', '1990-07-04', '14:15', ['1990-07-04T21:15:00Z']],
    ['California in 1900', 'America/Los_Angeles', '1900-01-01', '00:00', ['1900-01-01T08:00:00Z']],
    ['the hour that came twice', 'America/Los_Angeles', '2014-11-02', '01:30', ['2014-11-02T08:30:00Z', '2014-11-02T09:30:00Z']],
    ['the hour that never came', 'America/Los_Angeles', '2015-03-08', '02:30', []],
    ['the end of war time in India came twice', 'Asia/Kolkata', '1945-10-14', '23:30', ['1945-10-14T17:00:00Z', '1945-10-14T18:00:00Z']],
  ])('%s', (_, zone, date, clock, expected) => {
    expect(instantsAt(zone, date, clock).map(iso)).toEqual(expected);
  });

  it.each([
    ['an ordinary day', 'Asia/Kolkata', '1999-06-15', '1999-06-14T18:30:00Z'],
    ['a day whose midnight the clocks skipped', 'America/Sao_Paulo', '2015-10-18', '2015-10-18T03:00:00Z'],
  ])('starts %s', (_, zone, date, expected) => {
    expect(iso(startOfDay(zone, date))).toBe(expected);
  });
});
