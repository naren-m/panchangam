import { describe, it, expect } from 'vitest';
import { getLocalizedName, NAME_TABLES, type NameKind } from './localizedNames';

describe('localized names', () => {
  it.each([
    ['tithi', 30], ['nakshatra', 27], ['yoga', 27], ['karana', 11], ['vara', 7], ['graha', 9], ['rashi', 12],
  ] as [NameKind, number][])('has all %s names (%i), each found by its English name', (kind, count) => {
    const rows = NAME_TABLES[kind];
    expect(rows).toHaveLength(count);
    expect(new Set(rows.map(([, te]) => te)).size).toBe(count);
    for (const [en, te] of rows) {
      expect(te).toMatch(/^[\u0C00-\u0C7F ]+$/);
      expect(getLocalizedName(kind, en.toUpperCase(), 'te')).toBe(te);
    }
  });

  it.each<[NameKind, string, string, string, number?]>([
    ['nakshatra', 'Ashvini', 'te', 'అశ్విని'],
    ['nakshatra', 'Uttara Bhadrapada (26)', 'te', 'ఉత్తరాభాద్ర (26)'],
    ['yoga', 'Variyan (18)', 'te', 'వరీయాన్ (18)'],
    ['karana', 'Kimstughna', 'te', 'కింస్తుఘ్నం'],
    ['vara', 'Somavara', 'te', 'సోమవారం'],
    ['graha', 'Mangal', 'te', 'కుజుడు'],
    ['graha', 'Moon (Chandra)', 'te', 'చంద్రుడు'],
    ['rashi', 'Scorpio', 'te', 'వృశ్చికం'],
    ['tithi', 'Chathurthi - Krishna Paksha Day 4 (Purnimanta)', 'te', 'బహుళ చవితి'],
    ['tithi', 'Chathurthi', 'te', 'బహుళ చవితి', 19],
    ['tithi', 'Chaturthi (4)', 'te', 'చవితి'],
    ['tithi', 'Pournima', 'te', 'పౌర్ణమి'],
    // unknown names and locales without names come back unchanged
    ['nakshatra', 'Please check connection', 'te', 'Please check connection'],
    ['tithi', 'Loading...', 'te', 'Loading...'],
    ['graha', 'Uranus (7)', 'te', 'Uranus (7)'],
    ['nakshatra', 'Ashwini', 'en', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'hi', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'ta', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'ml', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'bn', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'gu', 'Ashwini'],
    ['nakshatra', 'Ashwini', 'mr', 'Ashwini'],
  ])('%s "%s" in %s is "%s"', (kind, name, locale, expected, number) => {
    expect(getLocalizedName(kind, name, locale, number)).toBe(expected);
  });
});
