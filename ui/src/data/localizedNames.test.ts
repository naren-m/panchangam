import { describe, it, expect } from 'vitest';
import { getLocalizedName, NAME_TABLES, type NameKind } from './localizedNames';

describe('localized names', () => {
  it.each([
    ['tithi', 30], ['nakshatra', 27], ['yoga', 27], ['karana', 11], ['vara', 7], ['graha', 9], ['rashi', 12],
  ] as [NameKind, number][])('has all %s names (%i), each found by its English name', (kind, count) => {
    const rows = NAME_TABLES[kind];
    expect(rows).toHaveLength(count);
    for (const [locale, column, script] of [['hi', 1, /^[\u0900-\u097F ]+$/], ['ta', 2, /^[\u0B80-\u0BFF ]+$/]] as const) {
      expect(new Set(rows.map(r => r[column])).size).toBe(count);
      for (const row of rows) {
        expect(row[column]).toMatch(script);
        expect(getLocalizedName(kind, row[0].toUpperCase(), locale)).toBe(row[column]);
      }
    }
  });

  it.each<[NameKind, string, string, string, number?]>([
    ['nakshatra', 'Ashvini', 'hi', 'अश्विनी'],
    ['nakshatra', 'Uttara Bhadrapada (26)', 'ta', 'உத்திரட்டாதி (26)'],
    ['yoga', 'Variyan (18)', 'hi', 'वरीयान (18)'],
    ['karana', 'Kimstughna', 'hi', 'किंस्तुघ्न'],
    ['vara', 'Somavara', 'hi', 'सोमवार'],
    ['graha', 'Mangal', 'hi', 'मंगल'],
    ['graha', 'Moon (Chandra)', 'hi', 'चंद्र'],
    ['rashi', 'Scorpio', 'ta', 'விருச்சிகம்'],
    ['tithi', 'Chathurthi - Krishna Paksha Day 4 (Purnimanta)', 'hi', 'कृष्ण चतुर्थी'],
    ['tithi', 'Chathurthi', 'hi', 'कृष्ण चतुर्थी', 19],
    ['tithi', 'Chaturthi (4)', 'hi', 'चतुर्थी'],
    ['tithi', 'Pournima', 'ta', 'பௌர்ணமி'],
    // unknown names and locales without names come back unchanged
    ['nakshatra', 'Please check connection', 'hi', 'Please check connection'],
    ['tithi', 'Loading...', 'ta', 'Loading...'],
    ['graha', 'Uranus (7)', 'hi', 'Uranus (7)'],
    ['nakshatra', 'Ashwini', 'en', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'ml', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'bn', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'gu', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'mr', 'Ashwini'],
  ])('%s "%s" in %s is "%s"', (kind, name, locale, expected, number) => {
    expect(getLocalizedName(kind, name, locale, number)).toBe(expected);
  });
});
