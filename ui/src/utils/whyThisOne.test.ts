import { describe, expect, it } from 'vitest';
import type { PanchangamData } from '../types/panchangam';
import { interpolateAngle, limbContent, whyNakshatraNow, whyTithiNow, whyVaraNow } from './whyThisOne';

const IST = '+05:30';
const base: PanchangamData = {
  date: '2025-01-13', tithi: '', nakshatra: '', yoga: '', karana: '', vara: 'Monday', planetary_ruler: 'Moon',
  sunrise_time: '06:30:00', sunset_time: '18:00:00', events: [], timezone: 'Asia/Kolkata',
};
// Noon in Chennai on the selected date.
const noon = new Date('2025-01-13T12:00:00+05:30');
const iv = (kind: string, number: number, name: string, start: string, end: string) =>
  ({ kind, number, name, start: `${start}${IST}`, end: `${end}${IST}` });

describe('interpolateAngle', () => {
  it.each([
    [36, 48, 0, 100, 0, 36],
    [36, 48, 0, 100, 50, 42],
    [36, 48, 0, 100, 100, 48],
    [36, 48, 0, 100, -500, 36], // before the interval: clamped to the span
    [36, 48, 0, 100, 900, 48], // after the interval: clamped to the span
  ])('span %i..%i over minutes %i..%i at %i gives %f', (lo, hi, startMin, endMin, minute, expected) => {
    expect(interpolateAngle(lo, hi, { startMin, endMin }, minute)).toBeCloseTo(expected);
  });

  it('uses the middle of the span without an interval', () => {
    expect(interpolateAngle(36, 48)).toBe(42);
  });
});

describe('whyTithiNow', () => {
  const tithiCases: [string, string, RegExp][] = [
    ['Krishna Chaturthi', 'Chaturthi', /about (\d+)° past the full moon, so it is the fourth tithi of the waning half/],
    ['Shukla Chaturthi', 'Chaturthi', /about (\d+)° ahead of the Sun, so it is the fourth tithi of the waxing half/],
  ];
  it.each(tithiCases)('%s: angle falls inside the tithi span and wording matches the half', (tithi, name, pattern) => {
    const data = { ...base, tithi, limb_intervals: [iv('tithi', 4, name, '2025-01-13T06:00:00', '2025-01-13T18:00:00')] };
    const result = whyTithiNow(data, noon)!;
    expect(result.text).toMatch(pattern);
    const n = tithi.startsWith('Krishna') ? 19 : 4;
    expect(result.angle).toBeGreaterThanOrEqual((n - 1) * 12);
    expect(result.angle).toBeLessThanOrEqual(n * 12);
    // Noon is halfway through the interval, so halfway through the 12° span.
    expect(result.angle).toBeCloseTo((n - 1) * 12 + 6);
  });

  it('uses sunrise, not the clock, on another date', () => {
    const data = { ...base, tithi: 'Shukla Chaturthi', limb_intervals: [iv('tithi', 4, 'Chaturthi', '2025-01-13T06:30:00', '2025-01-13T18:30:00')] };
    const result = whyTithiNow(data, new Date('2030-06-01T12:00:00Z'))!;
    expect(result.angle).toBeCloseTo(36); // sunrise is the start of the interval
  });

  it.each([
    ['Shukla Chaturthi', 'Chaturthi', /At sunrise the Moon was about 38° ahead of the Sun, so it was the fourth tithi of the waxing half/, 38],
    ['Krishna Chaturthi', 'Chaturthi', /At sunrise the Moon was about 38° past the full moon, so it was the fourth tithi of the waning half/, 218],
    ['பெயர் - Krishna Paksha Day 4 (Purnimanta)', 'பெயர்', /At sunrise the Moon was about 38° past the full moon, so it was the fourth tithi of the waning half/, 218],
  ])('%s: after the interval ended, uses sunrise and the past tense, not the top edge', (tithi, name, pattern, expected) => {
    // Chaturthi runs 06:00 to 10:00; sunrise 06:30 is 12.5% in, so 1.5° into the span. Now is 12:00.
    const data = { ...base, tithi, limb_intervals: [iv('tithi', 4, name, '2025-01-13T06:00:00', '2025-01-13T10:00:00')] };
    const result = whyTithiNow(data, noon)!;
    expect(result.text).toMatch(pattern);
    expect(result.angle).toBeCloseTo(expected - 0.5, 0);
    expect(result.angle).toBeLessThan(expected + 5);
  });

  it('keeps the present tense while now is inside the interval', () => {
    const data = { ...base, tithi: 'Shukla Chaturthi', limb_intervals: [iv('tithi', 4, 'Chaturthi', '2025-01-13T06:00:00', '2025-01-13T18:00:00')] };
    expect(whyTithiNow(data, noon)!.text).toContain('The Moon is about');
  });

  it('gives the span when there are no intervals', () => {
    expect(whyTithiNow({ ...base, tithi: 'Shukla Chaturthi' }, noon)!.text).toContain('between 36° and 48°');
    expect(whyTithiNow({ ...base, tithi: 'Krishna Pratipada' }, noon)!.text).toContain('between 0° and 12° past the full moon');
  });

  it('describes the full moon and the new moon', () => {
    expect(whyTithiNow({ ...base, tithi: 'Purnima' }, noon)!.text).toContain('full moon');
    expect(whyTithiNow({ ...base, tithi: 'Amavasya' }, noon)!.text).toContain('new moon');
  });

  it('returns null for a name it does not know', () => {
    expect(whyTithiNow({ ...base, tithi: 'Loading...' }, noon)).toBeNull();
  });
});

describe('whyNakshatraNow and whyVaraNow', () => {
  it('puts the Moon inside the nakshatra span of 13°20′', () => {
    const data = { ...base, nakshatra: 'Rohini (4)', limb_intervals: [iv('nakshatra', 4, 'Rohini', '2025-01-13T00:00:00', '2025-01-14T00:00:00')] };
    const result = whyNakshatraNow(data, noon)!;
    expect(result.angle).toBeGreaterThanOrEqual(40);
    expect(result.angle).toBeLessThanOrEqual(53.34);
    expect(result.angle).toBeCloseTo(46.67, 1);
    expect(result.text).toContain('Rohini');
  });

  it('uses sunrise and the past tense once the nakshatra has ended', () => {
    const data = { ...base, nakshatra: 'Rohini', limb_intervals: [iv('nakshatra', 4, 'Rohini', '2025-01-13T06:00:00', '2025-01-13T10:00:00')] };
    const result = whyNakshatraNow(data, noon)!;
    expect(result.text).toContain('At sunrise the Moon was about');
    expect(result.angle!).toBeLessThan(42);
  });

  it('gives the span with no intervals', () => {
    expect(whyNakshatraNow({ ...base, nakshatra: 'Rohini' }, noon)!.text).toContain('between 40° and 53°');
  });

  it('says today is the weekday, with no angle', () => {
    const result = whyVaraNow(base, noon)!;
    expect(result.text).toContain('Today is Somavara');
    expect(result.angle).toBeNull();
  });

  it('does not say "Today" for a date that is not today', () => {
    const text = whyVaraNow(base, new Date('2030-06-01T12:00:00Z'))!.text;
    expect(text).toContain('This day is Somavara');
    expect(text).not.toContain('Today');
  });
});

describe('limbContent', () => {
  // The interval starts at 03:44 the next day; noon today is before it.
  const start = `2025-01-14T03:44:00${IST}`;
  const later = new Date('2030-06-01T12:00:00Z');
  const moonIs = (name: string, deg: string, where = 'ahead of the Sun') =>
    `${name} starts at 3:44 AM tomorrow, when the Moon is ${deg} ${where}.`;
  const sky = 'along the 360° circle of the sky';
  const past = 'past the full moon';

  it.each([
    ['tithi', 'Shukla Pratipada', 1, noon, moonIs('Pratipada', '0°')],
    ['tithi', 'Panchami', 5, noon, moonIs('Panchami', '48°')],
    ['tithi', 'Purnima', 15, noon, moonIs('Purnima', '168°')],
    ['tithi', 'Krishna Pratipada', 16, noon, moonIs('Pratipada', '0°', past)],
    ['tithi', 'Panchami', 20, noon, moonIs('Panchami', '48°', past)],
    ['tithi', 'Amavasya', 30, noon, moonIs('Amavasya', '348°')],
    ['nakshatra', 'Ashwini', 1, noon, moonIs('Ashwini', '0°', sky)],
    ['nakshatra', 'Rohini', 4, noon, moonIs('Rohini', '40°', sky)],
    ['nakshatra', 'Ashlesha', 9, noon, moonIs('Ashlesha', '106°40′', sky)],
    ['nakshatra', 'Revati', 27, noon, moonIs('Revati', '346°40′', sky)],
    ['tithi', 'Panchami', 5, later, 'Panchami started at 3:44 AM tomorrow, when the Moon was 48° ahead of the Sun.'],
    // A localized name (any text with no Latin letters) is found by its number.
    ['tithi', 'பெயர்', 20, noon, moonIs('Panchami', '48°', past)],
    ['nakshatra', 'பெயர்', 4, noon, moonIs('Rohini', '40°', sky)],
    ['yoga', 'பெயர்', 2, noon, 'Priti starts at 3:44 AM tomorrow, when the longitudes of the Sun and Moon add to 13°20′.'],
    ['karana', 'பெயர்', 9, noon, moonIs('Bava', '48°')], // half-tithi 9 is Bava
  ] as const)('%s %s (%i): says when it starts and the start angle', (kind, name, number, now, why) => {
    expect(limbContent(base, kind, { name, number, start }, false, now, '12')!.why).toBe(why);
  });

  it.each([
    ['nakshatra', 4, /about 47° along the 360° circle of the sky, so it is in Rohini/],
    ['yoga', 2, /add to about 20°, so it is Priti/],
    ['karana', 9, /in half-tithi number 9 of 60, so it is Bava/],
  ] as const)('current %s with a localized name (%i) is placed inside its interval', (kind, number, why) => {
    const current = iv(kind, number, 'பெயர்', '2025-01-13T06:00:00', '2025-01-13T18:00:00');
    const data = { ...base, limb_intervals: [current] };
    expect(limbContent(data, kind, current, true, noon, '12')!.why).toMatch(why);
  });
});
