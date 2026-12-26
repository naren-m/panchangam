import { describe, expect, it } from 'vitest';
import {
  NAKSHATRA_EXPLANATIONS, SOURCE_MW, TITHI_EXPLANATIONS, TITHI_KEYS, VARA_EXPLANATIONS,
  type NameExplanation,
} from './nameExplanations';
import { lookupNakshatra, lookupTithi, lookupVara } from '../utils/nameLookup';

const SHUKLA = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami',
  'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];

// All 30 tithis as the backend names them (astronomy/tithi.go TithiNames and TraditionalTithiNames).
const allTithiStrings: [string, number][] = [];
for (let n = 1; n <= 30; n++) {
  const half = n <= 15 ? 'Shukla' : 'Krishna';
  const name = n === 15 ? 'Purnima' : n === 30 ? 'Amavasya' : SHUKLA[(n - 1) % 15];
  allTithiStrings.push([n === 15 || n === 30 ? name : `${half} ${name}`, n]);
}

const everyEntry = (): [string, NameExplanation][] => [
  ...Object.entries(TITHI_EXPLANATIONS),
  ...Object.entries(VARA_EXPLANATIONS),
  ...NAKSHATRA_EXPLANATIONS.map((e): [string, NameExplanation] => [e.name, e]),
];

// The only meanings checked against a dictionary page.
const CHECKED_PAGES: Record<string, number> = {
  Ashwini: 116, Rohini: 890, Mrigashira: 828, Ardra: 152, Punarvasu: 634, Pushya: 640, Ashlesha: 159,
};

describe('name explanations data', () => {
  it('has 15 tithi names, 27 nakshatras and 7 weekdays', () => {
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

  it('reads the half from the backend display string', () => {
    const match = lookupTithi('Chathurthi - Krishna Paksha Day 4 (Purnimanta)');
    expect(match).toMatchObject({ key: 'chaturthi', paksha: 'krishna', number: 19 });
  });

  it.each(everyEntry())('%s has the required fields, is unreviewed and names a source or says the origin is uncertain', (_key, entry) => {
    expect(entry.meaning.length).toBeGreaterThan(10);
    expect(entry.sky.length).toBeGreaterThan(10);
    expect(Array.isArray(entry.sources)).toBe(true);
    expect(entry.reviewed).toBe(false);
    if (entry.sources.length === 0) expect(entry.meaning).toMatch(/not certain/);
    const page = CHECKED_PAGES[entry.name];
    if (page) expect(entry.sources).toEqual([`${SOURCE_MW}, p. ${page}`]);
    else expect(entry.sources.join()).not.toContain('p. ');
  });

  it('gives every nakshatra stars, symbol and deity', () => {
    for (const n of NAKSHATRA_EXPLANATIONS) {
      expect(n.stars && n.symbol && n.deity).toBeTruthy();
    }
    expect(NAKSHATRA_EXPLANATIONS[1].symbol).toBe('Womb (yoni)');
  });
});
