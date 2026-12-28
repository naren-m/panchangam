import { describe, expect, it } from 'vitest';
import analysisFile from '../../../texts/surya-siddhanta/analysis.json';
import {
  NUMBER_WORDS, compareSplit, editorNumbers, findTerms, spelledNumbers, staleVerses, type Analysis, type Piece,
} from '../../scripts/verse-analysis';
import { VERSES } from './suryaSiddhanta';
import book from './suryaSiddhantaBook.json';
import terms from './verseTerms.json';

const analysis = analysisFile as unknown as Analysis;
const piecesOf = (id: string) => analysis.verses.find(verse => verse.id === id)!.pieces;
const numbersOf = (id: string) => spelledNumbers(piecesOf(id)).map(({ digits }) => digits);
const editorOf = (id: string) => editorNumbers(book.find(verse => verse.id === id)!);
const versesOf = (name: string) => terms.find(term => term.name === name)!.verses;

describe('the draft word splits', () => {
  it('cover all 500 verses, in words and dictionary forms only', () => {
    expect(analysis.verses.map(({ id }) => id)).toEqual(book.map(({ id }) => id));
    expect(analysis.verses).toHaveLength(500);
    for (const verse of analysis.verses) {
      expect(Object.keys(verse)).toEqual(['id', 'text', 'pieces']);
      expect(verse.pieces.length).toBeGreaterThan(0);
      for (const piece of verse.pieces) expect(piece).toEqual([expect.stringMatching(/^[ऀ-ॿ]+$/), expect.stringMatching(/^[ऀ-ॿ]+$/)]);
    }
  });

  it('were made from the text we have, and a changed verse is found', async () => {
    expect(await staleVerses(analysis, book)).toEqual([]);
    const changed = book.map(verse => verse.id === '1.30' ? { ...verse, lines: [verse.lines[0], `${verse.lines[1]} `] } : verse);
    expect(await staleVerses(analysis, changed)).toEqual(['1.30']);
  });
});

describe('the verses that speak of a term', () => {
  it('are what the script makes of the word splits', () => {
    expect(findTerms(analysis)).toEqual(terms);
  });

  it.each<[string, string[], string[]]>([
    // 1.31 and 1.37 have a Moon word as the digit 1. 1.02 has no term at all.
    ['the Moon', ['2.66', '10.01', '14.12', '1.30'], ['1.31', '1.37', '2.20', '1.02']],
    // 2.65 names the Sun and Moon together, which is not a number. 3.30 multiplies by twelve.
    ['the Sun', ['2.65', '2.66', '14.12'], ['12.89', '3.30', '1.02']],
    // 1.37 has the word as 15 in a long number, 12.83 as "divided by fifteen".
    ['tithis', ['2.64', '2.66', '14.12', '14.14'], ['1.37', '12.83', '1.02']],
    ['nakshatras', ['2.64', '12.25'], ['4.06', '1.02']],
    ['Rahu and the nodes', ['2.06', '4.06', '12.88'], ['11.12', '1.02']],
  ])('for %s', (name, has, hasNot) => {
    expect(versesOf(name)).toEqual(expect.arrayContaining(has));
    expect(versesOf(name).filter(id => hasNot.includes(id))).toEqual([]);
  });
});

describe('numbers spelled in words', () => {
  it.each<[string, string[], string[]]>([
    ['1.30', ['57753336', '2296832'], ['57753336', '2296832']],
    ['1.37', ['1577917828', '1603000080'], ['1577917828', '1603000080']],
    ['1.47', ['1953720000'], ['1953720000']],
    // The editor's figure for the stars has lost a digit.
    ['12.89', ['1276682', '259890012'], ['127668255', '25980012']],
    // The program lost the number in this verse.
    ['1.39', [], ['51840000']],
    ['1.02', [], []],
  ])('%s', (id, spelled, editor) => {
    expect(numbersOf(id)).toEqual(spelled);
    expect(editorOf(id)).toEqual(editor);
  });

  it('use only words from verses that we have explained', () => {
    const explained = VERSES.flatMap(({ words }) => words.flatMap(([word]) => word.replace(/ङ्ग/g, 'ंग').split(/[\s-]+/)));
    const used = (word: string) => explained.some(piece => piece.startsWith(word.replace(/(न्|ि)$/, '')));
    expect(Object.keys(NUMBER_WORDS).filter(word => !used(word))).toEqual([]);
    for (const { word, value } of VERSES.flatMap(verse => verse.numberWords ?? [])) {
      expect(NUMBER_WORDS[word] ?? NUMBER_WORDS[`${word}न्`]).toBe(String(value));
    }
  });
});

describe('our split next to the draft', () => {
  it.each<[string, [string, string][], Piece[], ReturnType<typeof compareSplit>]>([
    ['the end of a word and the order do not count', [['इन्दोः', ''], ['रस-अग्नि', '']], [['रसः', 'रस'], ['अग्निम्', 'अग्नि'], ['इन्दो', 'इन्दु']],
      { total: 3, onlyOurs: [], onlyTheirs: [] }],
    ['a wrong split counts', [['एक-मनाः', '']], [['कमनाः', 'कमन']],
      { total: 2, onlyOurs: ['एक', 'मनाः'], onlyTheirs: ['कमनाः'] }],
    ['a repeated word counts each time', [['त्रि-त्रि', '']], [['त्रि', 'त्रि']],
      { total: 2, onlyOurs: ['त्रि'], onlyTheirs: [] }],
  ])('%s', (_, words, pieces, expected) => {
    expect(compareSplit(words, pieces)).toEqual(expected);
  });
});
