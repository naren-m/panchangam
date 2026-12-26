// Turns texts/surya-siddhanta/chapter-*.wiki into the verses on the "Read the book" page.
//
// Each line inside <poem> is one half-line. A line that ends in a verse label (१.०१ ॥) closes its verse.
// These rules are the only changes made to the text. Typing errors in the copy stay as they are.
//   1. br:       the <br> tag is dropped.
//   2. label:    the verse label at the end of a line is taken off and read as the verse number.
//   3. avagraha: +अ becomes ऽ, joined to the word before it.
//   4. variant:  a bracket with words in it, such as (C ...), is moved to the verse's variants.
//   5. number:   the editor's bracketed numbers are dropped, also where a bracket is missing.
//   6. star:     the * before a word is dropped, and the word is listed with the line's variant.
//   7. space:    tabs and runs of spaces become one space.
//   8. 3.34:     in chapter 2, the line labelled 3.34 is the second half of 2.34. The verse records this.

export interface Variant {
  /** The words the copy marks with *. Empty when it marks none. */
  words: string[];
  /** The text inside the bracket, e.g. "C नद्धास्". Empty when a word is marked without one. */
  note: string;
}

export interface BookVerse {
  /** Chapter and two-digit verse, e.g. "2.02". */
  id: string;
  chapter: number;
  verse: number;
  /** Half-lines. */
  lines: string[];
  variants: Variant[];
  /** The lines as they are in the text file. */
  raw: string[];
  numberingNote?: string;
  source: { url: string; revision: number };
  reviewed: boolean;
}

const LABEL = /\s*([०-९]+)\.([०-९]+)\s*(?:॥|।।)\s*$/;
const NOTE = /\(([^()]*[^()०-९,?\s][^()]*)\)/g;
const EDITOR_NUMBER = /\(?\s*[०-९][०-९, ()]*\)|\([०-९][०-९, ]*/g;
const NUMBERING_NOTE = 'The copy numbers the first half-line 2.34 and the second 3.34. We read them as one verse, 2.34.';

const toNumber = (digits: string) => Number(digits.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)));
const avagraha = (text: string) => text.replace(/\s*\+अ/g, 'ऽ');

function parseLine(raw: string) {
  let text = raw.replace('<br>', '');
  const label = text.match(LABEL);
  text = avagraha(text.replace(LABEL, ''));
  const notes = [...text.matchAll(NOTE)].map(match => match[1].trim());
  text = text.replace(NOTE, ' ').replace(EDITOR_NUMBER, ' ');
  const words = [...text.matchAll(/\*([^\s*]+)/g)].map(match => match[1]);
  text = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const variants: Variant[] = notes.map((note, i) => ({ words: i === 0 ? words : [], note }));
  if (notes.length === 0 && words.length > 0) variants.push({ words, note: '' });
  return { text, variants, label: label && [toNumber(label[1]), toNumber(label[2])] };
}

export function parseChapter(chapter: number, wikitext: string, revision: number): BookVerse[] {
  const poem = wikitext.split('<poem>')[1].split('</poem>')[0];
  const verses: BookVerse[] = [];
  let open: Pick<BookVerse, 'lines' | 'variants' | 'raw'> = { lines: [], variants: [], raw: [] };

  for (const raw of poem.split('\n').filter(line => line.trim())) {
    const { text, variants, label } = parseLine(raw);
    open.lines.push(text);
    open.variants.push(...variants);
    open.raw.push(raw);
    if (!label) continue;

    const last = verses[verses.length - 1];
    if (chapter === 2 && label[0] === 3 && label[1] === 34 && last?.verse === 34) {
      last.lines.push(...open.lines);
      last.variants.push(...open.variants);
      last.raw.push(...open.raw);
      last.numberingNote = NUMBERING_NOTE;
    } else if (label[0] === chapter && label[1] === verses.length + 1) {
      verses.push({
        id: `${chapter}.${String(label[1]).padStart(2, '0')}`,
        chapter,
        verse: label[1],
        ...open,
        source: { url: `https://sa.wikisource.org/w/index.php?oldid=${revision}`, revision },
        reviewed: false,
      });
    } else {
      throw new Error(`Chapter ${chapter}: unexpected verse label ${label.join('.')}`);
    }
    open = { lines: [], variants: [], raw: [] };
  }
  if (open.raw.length > 0) throw new Error(`Chapter ${chapter}: lines without a verse label at the end`);
  return verses;
}

/** `chapters` holds the 14 wikitexts in order; `source` is source.json. */
export const buildBook = (chapters: string[], source: Record<string, { revid: number }>): BookVerse[] =>
  chapters.flatMap((wikitext, i) =>
    parseChapter(i + 1, wikitext, source[`chapter-${String(i + 1).padStart(2, '0')}.wiki`].revid));
