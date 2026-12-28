import { describe, expect, it } from 'vitest';
import source from '../../../texts/surya-siddhanta/source.json';
import { AGE_DAYS, DAYS_VERSE, MOON_MONTH_DAYS, MOON_TRIPS, MOON_VERSE, VERSES, type Verse } from './suryaSiddhanta';
import { decodeNumberWords } from '../utils/numberCode';
import book from './suryaSiddhantaBook.json';
import * as c12 from './suryaSiddhantaChapter12Values';

const chapters = import.meta.glob<string>('../../../texts/surya-siddhanta/chapter-*.wiki', {
  query: '?raw', import: 'default', eager: true,
});

const linesOf = (file: string): string[] => chapters[`../../../texts/surya-siddhanta/${file}`].split('\n');

/** A half-line without the verse marker, <br> and the editor's bracketed numbers. */
const clean = (line: string) => line
  .replace('<br>', '')
  .replace(/\t\s*[०-९]+\.[०-९]+\s*(॥|।।)\s*$/, '')
  .replace(/\([०-९, ]+\)/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const correct = (line: string, verse: Verse) =>
  (verse.corrections ?? []).reduce((text, { from, to }) => text.replace(from, to), clean(line));

const devanagari = (text: string) => text.replace(/[0-9]/g, d => '०१२३४५६७८९'[Number(d)]);

// Splits corrected after the comparison with the Sanskrit Analyzer: each is a run of neighbouring entries.
const SPLITS: Record<string, string[]> = {
  '12.03': ['विदधाति: sets', 'कथम्: how', 'रविः: the Sun', 'कथम्: how', 'पर्येति: goes around'],
  '12.64': ['असुर-भागे: in the demons\' half', 'तु: but', 'मिथुने कर्कटे स्थितः: the Sun in Mithuna and Karka'],
  '12.78': ['तद्वत् तृतीयाः: likewise every third', 'च: and', 'प्रकीर्तिताः: are told'],
  '12.83': ['सा: that number', 'इन्दोः भ्रमण-सङ्गुणा: times the orbit of the Moon', 'स्व-कक्षा-आप्ता: divided by the planet\'s own orbit'],
  '2.65': ['षष्टि-घ्न्यः: times sixty'],
  '2.66': ['षष्टि-घ्न्यः: times sixty'],
  '3.10': ['त्रि-घ्नाः: times three'],
  '2.69': ['सूर्य-आदीनाम् ख-चारिणाम्: of the Sun and the other sky travellers'],
};

describe('Surya Siddhanta verses', () => {
  it('has the required verses', () => {
    expect(VERSES.map(v => v.id)).toEqual(expect.arrayContaining([
      '1.29', '1.30', '1.37', '2.34', '12.53',
      '2.64', '2.66', '3.09', '3.10', '4.06', '10.01', '10.09', '10.15', '12.32', '12.38', '12.39', '12.40', '12.41', '12.54', '12.55',
      '12.70', '12.71', '12.72', '13.03', '13.15', '14.09', '14.12', '14.14',
      '2.06', '4.09', '6.23',
    ]));
    expect(VERSES.filter(v => v.id.startsWith('12.')).map(v => v.id))
      .toEqual(book.filter(v => v.chapter === 12).map(v => v.id));
    const related = (id: string) => VERSES.find(v => v.id === id)!.related;
    expect(related('12.56')).toEqual(['12.57', '12.58']);
    expect(related('12.34')).toEqual(['12.35']);
  });

  it.each(VERSES.map(v => [v.id, v] as const))('%s matches the text file, has a topic, is unreviewed and names its revision', (id, verse) => {
    const lines = linesOf(verse.chapterFile);
    const start = lines.findIndex((line, i) =>
      correct(line, verse) === verse.sanskrit[0] && correct(lines[i + 1] ?? '', verse) === verse.sanskrit[1]);
    expect(start).toBeGreaterThanOrEqual(0);
    const found = lines.slice(start, start + 2).join('\n');
    expect(found).toContain(devanagari(id.split('.')[0]) + '.' + devanagari(id.split('.')[1]));
    for (const { from } of verse.corrections ?? []) expect(found).toContain(from);
    expect(verse.topic?.trim()).toBeTruthy();
    expect(verse.reviewed).toBe(false);
    if (SPLITS[id]) {
      const words = verse.words.map(([word, means]) => `${word}: ${means}`);
      const at = words.indexOf(SPLITS[id][0]);
      expect(words.slice(at, at + SPLITS[id].length)).toEqual(SPLITS[id]);
    }
    if (id.startsWith('12.')) expect(['describes', 'computes', 'belief']).toContain(verse.kind);
    for (const other of verse.related ?? []) expect(VERSES.find(v => v.id === other)?.related).toContain(id);
    expect(verse.source.revision).toBe(source[verse.chapterFile as keyof typeof source].revid);
  });

  // The editor's bracketed numbers in the file are an independent reading of the number words.
  it.each([
    [MOON_VERSE, 57753336],
    [DAYS_VERSE, 1577917828],
  ])('decodes the number words of $id', (verse, expected) => {
    expect(decodeNumberWords(verse.numberWords!)).toBe(expected);
    expect(linesOf(verse.chapterFile).join('\n')).toContain(`(${devanagari(String(expected))})`);
  });

  it('works out the length of one trip of the Moon', () => {
    expect([AGE_DAYS, MOON_TRIPS]).toEqual([1577917828, 57753336]);
    expect(MOON_MONTH_DAYS.toFixed(5)).toBe('27.32167');
  });

  // The editor of the copy printed most of these numbers in brackets. Two differ from the rule or the words:
  // Mercury's orbit is one more than the rule gives, and the figure for the stars has lost a digit.
  it.each<[string, number, number, string?]>([
    ...([
      ['moon', 57753336], ['mars', 2296832], ['mercury', 17937060], ['jupiter', 364220],
      ['venus', 7022376], ['saturn', 146568], ['moonApogee', 488203], ['node', 232238],
    ] as const).map(([body, n]): [string, number, number, string] =>
      ['chapter-01.wiki', c12.TRIPS[body], n, `${n}`]),
    ...([
      ['venus', 2664637], ['sun', 4331500], ['mars', 8146909], ['moonApogee', 38328484],
      ['jupiter', 51375764], ['node', 80572864], ['saturn', 127668255],
    ] as const).map(([body, n]): [string, number, number, string] =>
      ['chapter-12.wiki', Math.round(c12.orbitOf(c12.TRIPS[body])), n, `${n}`]),
    ['chapter-12.wiki', Math.round(c12.orbitOf(c12.TRIPS.mercury)), 1043208, '1043209'],
    ['chapter-12.wiki', c12.STAR_ORBIT, 259890012, '25980012'],
    ['chapter-12.wiki', c12.SKY_ORBIT, 18712080864000000, '18712080864000000'],
  ])('%s: the rule gives %d', (file, worked, expected, printed) => {
    expect(worked).toBe(expected);
    expect(linesOf(file).join('\n')).toContain(`(${devanagari(printed!)})`);
  });

  it.each<[string, number, number]>([
    ['hours in 60 nadikas', c12.nadikasToHours(60), 24],
    ['half a year', c12.HALF_YEAR_DAYS, 182.6211],
    ['northern half of the year today', c12.NORTHERN_HALF_DAYS, 186.4],
    ['a fortnight on the Moon', c12.FORTNIGHT_DAYS, 14.765295],
    ['a sign', c12.SIGN_DEGREES, 30],
    ['a nakshatra in minutes', c12.NAKSHATRA_MINUTES, 800],
    ["the Earth's circle", c12.EARTH_CIRCUMFERENCE, 5059.6443],
    ["the book's greatest declination", c12.BOOK_OBLIQUITY, 23.9752],
    ['a quarter circle in yojanas', c12.yojanasForDegrees(90), 1264.9111],
    ['a quarter circle in km', c12.kmForDegrees(90), 10018.75],
    ['polar circle, book', c12.darkLatitude(90, c12.BOOK_OBLIQUITY), 66.0248],
    ['polar circle, today', c12.darkLatitude(90, c12.MODERN_OBLIQUITY), 66.56],
    ['two dark signs, book', c12.darkLatitude(60, c12.BOOK_OBLIQUITY), 69.3946],
    ['two dark signs, today', c12.darkLatitude(60, c12.MODERN_OBLIQUITY), 69.8478],
    ['four dark signs, book', c12.darkLatitude(30, c12.BOOK_OBLIQUITY), 78.2782],
    ['four dark signs, today', c12.darkLatitude(30, c12.MODERN_OBLIQUITY), 78.5279],
    ['colatitude at the equator', c12.colatitude(0), 90],
    ['midsummer day at 17° north', c12.dayNadikas(17, 23.44), 32.5388],
    ['midwinter day at 17° north', c12.dayNadikas(17, -23.44), 27.4612],
    ['the tropics', c12.BOOK_TROPIC_DEGREES, 24],
    ['yojanas a day', c12.DAILY_YOJANAS, 11858.7168],
    ["the Moon's daily minutes", c12.dailyMinutes(c12.TRIPS.moon), 790.5812],
    ["the Sun's daily minutes", c12.dailyMinutes(c12.TRIPS.sun), 59.136],
    ["the Moon's period", c12.periodDays(c12.TRIPS.moon), 27.3217],
    ["Saturn's period", c12.periodDays(c12.TRIPS.saturn), 10765.773],
    ["the Moon's height", c12.heightAbove(c12.MOON_ORBIT), 50428.9],
    ["the Moon's distance", c12.earthRadii(c12.MOON_ORBIT), 64.036],
    ["a degree of the Moon's orbit", c12.degreeLength(c12.MOON_ORBIT), 900],
  ])('works out %s', (_, value, expected) => {
    expect(value / expected).toBeCloseTo(1, 4);
  });

  it.each<[string, Parameters<typeof c12.lordsFrom>, string]>([
    ['days', ['Saturn', 3], 'Saturn Sun Moon Mars Mercury Jupiter Venus'],
    ['years', ['Saturn', 2], 'Saturn Mars Venus Moon Jupiter Sun Mercury'],
    ['months', ['Moon', -1], 'Moon Mercury Venus Sun Mars Jupiter Saturn'],
    ['hours', ['Saturn', 1], 'Saturn Jupiter Mars Sun Venus Mercury Moon'],
  ])('gives the lords of the %s', (_, args, lords) => {
    expect(c12.lordsFrom(...args).join(' ')).toBe(lords);
  });
});
