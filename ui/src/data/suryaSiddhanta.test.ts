import { describe, expect, it } from 'vitest';
import source from '../../../texts/surya-siddhanta/source.json';
import { AGE_DAYS, DAYS_VERSE, MOON_MONTH_DAYS, MOON_TRIPS, MOON_VERSE, VERSES, type Verse } from './suryaSiddhanta';
import { decodeNumberWords } from '../utils/numberCode';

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

describe('Surya Siddhanta verses', () => {
  it('has the required verses', () => {
    expect(VERSES.map(v => v.id)).toEqual(expect.arrayContaining([
      '1.29', '1.30', '1.37', '2.34', '12.53',
      '3.09', '3.10', '10.01', '10.15', '12.32', '12.38', '12.39', '12.40', '12.41', '12.54', '12.55',
      '12.70', '12.71', '12.72', '13.03', '13.15', '14.09', '14.12', '14.14',
    ]));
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
});
