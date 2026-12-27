import { describe, expect, it } from 'vitest';
import {
  KARANA_EXPLANATIONS, MONTH_EXPLANATIONS, NAKSHATRA_EXPLANATIONS, SOURCE_MW, SOURCE_SS, TITHI_EXPLANATIONS,
  TITHI_KEYS, VARA_EXPLANATIONS, YOGA_EXPLANATIONS,
  type NameExplanation,
} from './nameExplanations';
import { lookupKarana, lookupMonth, lookupNakshatra, lookupTithi, lookupVara, lookupYoga, numberedName } from '../utils/nameLookup';
import { whyMonth } from '../utils/whyThisOne';
import book from './suryaSiddhantaBook.json';

const SHUKLA = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami',
  'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];

// All 30 tithis as the backend names them (astronomy/tithi.go TithiNames and TraditionalTithiNames).
const allTithiStrings: [string, number][] = [];
for (let n = 1; n <= 30; n++) {
  const half = n <= 15 ? 'Shukla' : 'Krishna';
  const name = n === 15 ? 'Purnima' : n === 30 ? 'Amavasya' : SHUKLA[(n - 1) % 15];
  allTithiStrings.push([n === 15 || n === 30 ? name : `${half} ${name}`, n]);
}
// Localized names, as the API sends them with a locale: the half and day say which tithi it is.
allTithiStrings.push(
  ['சதுர்த்தி - Krishna Paksha Day 4 (Purnimanta)', 19],
  ['பௌர்ணமி - Shukla Paksha Day 15 (Amanta)', 15],
  ['அமாவாசை - Krishna Paksha Day 15 (Amanta)', 30],
);

const everyEntry = (): [string, NameExplanation][] => [
  ...Object.entries(TITHI_EXPLANATIONS),
  ...Object.entries(VARA_EXPLANATIONS),
  ...NAKSHATRA_EXPLANATIONS.map((e): [string, NameExplanation] => [e.name, e]),
  ...MONTH_EXPLANATIONS.map((e): [string, NameExplanation] => [`${e.name} month`, e]),
  ...YOGA_EXPLANATIONS.map((e): [string, NameExplanation] => [`${e.name} yoga`, e]),
  ...KARANA_EXPLANATIONS.map((e): [string, NameExplanation] => [`${e.name} karana`, e]),
];

// Meanings from issue #226. No dictionary page was opened for them.
const UNSOURCED: Record<string, string> = Object.fromEntries([
  ...['a prop or support', 'affection', 'long-lived', 'good fortune', 'splendid', 'a great knot', 'good deeds',
    'steadiness', 'a spear', 'a knot', 'growth', 'fixed, steady', 'a blow', 'thrilling', 'thunderbolt or diamond',
    'success', 'a great fall', 'excellent', 'an iron bar', 'kind', 'accomplished', 'can be done', 'bright and good',
    'white', 'Brahma', 'Indra', 'holding apart'].map((m, i) => [`${YOGA_EXPLANATIONS[i].name} yoga`, m]),
  ...[['Vanija', 'a merchant'], ['Shakuni', 'a bird'], ['Chatushpada', 'four-footed'], ['Naga', 'a snake'],
    ...['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vishti', 'Kintughna'].map(n => [n, 'origin not certain']),
  ].map(([n, m]) => [`${n} karana`, m]),
]);

// The only meanings checked against a dictionary page.
const CHECKED_PAGES: Record<string, number> = {
  Ashwini: 116, Rohini: 890, Mrigashira: 828, Ardra: 152, Punarvasu: 634, Pushya: 640, Ashlesha: 159,
};

describe('name explanations data', () => {
  it('has 15 tithis, 27 nakshatras, 7 weekdays, 12 months, 27 yogas and 11 karanas', () => {
    expect(MONTH_EXPLANATIONS).toHaveLength(12);
    expect(YOGA_EXPLANATIONS).toHaveLength(27);
    expect(KARANA_EXPLANATIONS).toHaveLength(11);
    expect(TITHI_KEYS).toHaveLength(15);
    expect(Object.keys(TITHI_EXPLANATIONS)).toHaveLength(16);
    expect(NAKSHATRA_EXPLANATIONS).toHaveLength(27);
    expect(Object.keys(VARA_EXPLANATIONS)).toHaveLength(7);
  });

  it.each(allTithiStrings)('resolves tithi "%s" to month position %i', (text, n) => {
    const match = lookupTithi(text);
    expect(match?.number).toBe(n);
    expect(match?.entry.meaning).toBeTruthy();
  });

  it.each(NAKSHATRA_EXPLANATIONS.map(e => [e.name, e.number] as const))('resolves nakshatra %s (%i), with the API number suffix too', (name, number) => {
    expect(lookupNakshatra(name)?.number).toBe(number);
    expect(lookupNakshatra(`${name} (${number})`)?.number).toBe(number);
  });

  it.each([['Monday', 'Somavara'], ['Somavara', 'Somavara'], ['Sunday (Sun)', 'Ravivara'], ['Shanivara', 'Shanivara']])(
    'resolves weekday "%s"', (text, name) => {
      expect(lookupVara(text)?.entry.name).toBe(name);
    });

  it.each([
    ...MONTH_EXPLANATIONS.map(e => [e.name, lookupMonth, e.name] as const),
    ['Adhika Jyeshtha', lookupMonth, 'Jyeshtha'] as const,
    ...YOGA_EXPLANATIONS.map(e => [`${e.name} (${e.number})`, lookupYoga, e.name] as const),
    ['Variyan', lookupYoga, 'Variyana'] as const,
    ...KARANA_EXPLANATIONS.map(e => [`${e.name} (2)`, lookupKarana, e.name] as const),
    ['Kimstughna', lookupKarana, 'Kintughna'] as const,
    // Localized names are found by the number after them.
    ['பரணி (2)', lookupNakshatra, 'Bharani'] as const,
    ['பிரீதி (2)', lookupYoga, 'Priti'] as const,
    ['கிம்ஸ்துக்ன (1)', lookupKarana, 'Kintughna'] as const,
    // Karana intervals count half-tithis (1-60).
    ...([[2, 'Bava'], [8, 'Vishti'], [9, 'Bava'], [58, 'Shakuni'], [60, 'Naga']] as const).map(
      ([number, name]) => [numberedName('karana', { name: 'பெயர்', number }), lookupKarana, name] as const),
  ])('resolves month, yoga or karana "%s"', (text, lookup, name) => {
    expect(lookup(text)?.name).toBe(name);
  });

  it.each([
    ['Margashirsha', 5, false, 'falls in Mrigashira, the nakshatra the month is named after.'],
    ['Margashirsha', 6, false, 'falls in Ardra, next door to Mrigashira.'],
    ['Ashadha', 21, false, 'falls in Uttara Ashadha, the nakshatra the month is named after.'],
    ['Ashwin', 26, false, 'falls in Uttara Bhadrapada, 2 places away from Ashwini.'],
    ['Jyeshtha', 19, true, 'falls in Mula, next door to Jyeshtha. "Adhika" means this is an extra month'],
  ])('says where the full moon of %s is (nakshatra %i)', (name, nakshatra, adhika, text) => {
    expect(whyMonth(lookupMonth(name)!, nakshatra, adhika)).toContain(text);
  });

  it('quotes verse 14.15 as the committed text has it, and builds the fun fact from the table', () => {
    const line = (book as unknown as { id: string; lines: string[] }[]).find(v => v.id === '14.15')!.lines[1];
    for (const month of MONTH_EXPLANATIONS) {
      expect(line).toContain(month.verse!.sanskrit);
      expect(month.sources).toEqual([`${SOURCE_SS}, 14.15`]);
    }
    expect(lookupMonth('Chaitra')!.fact).toBe(
      'In the 50 years from 2000 to 2049, the full moon of Chaitra was in Chitra 52% of the time, Swati 26% and Hasta 22% (PyEphem, Lahiri).');
  });

  it('reads the half from the backend display string', () => {
    const match = lookupTithi('Chathurthi - Krishna Paksha Day 4 (Purnimanta)');
    expect(match).toMatchObject({ key: 'chaturthi', paksha: 'krishna', number: 19 });
  });

  it.each(everyEntry())('%s has the required fields, is unreviewed and names a source or says the origin is uncertain', (_key, entry) => {
    expect(entry.meaning.length).toBeGreaterThan(10);
    expect(entry.sky.length).toBeGreaterThan(10);
    expect(Array.isArray(entry.sources)).toBe(true);
    expect(entry.reviewed).toBe(false);
    if (_key in UNSOURCED) {
      expect(entry.sources).toEqual([]);
      expect(entry.meaning).toContain(UNSOURCED[_key]);
    } else if (entry.sources.length === 0) expect(entry.meaning).toMatch(/not certain/);
    const page = CHECKED_PAGES[entry.name];
    if (page) expect(entry.sources).toEqual([`${SOURCE_MW}, p. ${page}`]);
    else expect(entry.sources.join()).not.toContain('p. ');
  });

  it('gives every nakshatra stars, symbol, deity and its own story, with a source for all but the first three with one', () => {
    const unsourced = ['Ashwini', 'Krittika', 'Rohini'];
    for (const n of NAKSHATRA_EXPLANATIONS) {
      expect(n.stars && n.symbol && n.deity).toBeTruthy();
      expect(n.story, n.name).toBeTruthy();
      expect(['god', 'nakshatra'], n.name).toContain(n.storyAbout);
      expect(n.story).not.toMatch(/luck|lucky|fortune|omen|will (bring|cause|make)|predict|inauspicious|auspicious/i);
      if (unsourced.includes(n.name)) {
        expect(n.storySource, n.name).toBeUndefined();
        continue;
      }
      expect(n.storySource?.label, n.name).toBeTruthy();
      const url = new URL(n.storySource!.url);
      expect(url.protocol).toBe('https:');
      expect(['en.wikisource.org', 'www.wisdomlib.org']).toContain(url.hostname);
    }
    expect(new Set(NAKSHATRA_EXPLANATIONS.map(n => n.story)).size).toBe(27);
    expect(NAKSHATRA_EXPLANATIONS[1].symbol).toBe('Womb (yoni)');
  });
});
