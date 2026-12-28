// Reads the draft word splits in texts/surya-siddhanta/analysis.json: which verses speak of the Moon, the Sun and so on,
// which numbers are spelled in words, and where the splits differ from our own. A program made that file and nobody has
// checked it, so all of this is a draft too. The app never loads the file, only src/data/verseTerms.json made from it.

import type { BookVerse } from './surya-siddhanta-parser.ts';

/** A piece as it stands in the verse, and its dictionary form. */
export type Piece = [piece: string, form: string];

export interface Analysis {
  /** `text` is the hash of the verse lines that the pieces were made from. */
  verses: { id: string; text: string; pieces: Piece[] }[];
}

/** One entry of src/data/verseTerms.json. */
export interface VerseTerm {
  name: string;
  /** What a reader can type in the search box to find these verses. */
  search: string[];
  /** Verse ids, in book order. */
  verses: string[];
}

interface TermWords extends Omit<VerseTerm, 'verses'> {
  /** Dictionary forms, with spaces between them. */
  forms: string;
  /** Pairs of neighbouring dictionary forms in which the word means something else. */
  not?: string[];
  /** A chapter that uses the words for something else. */
  notInChapter?: string;
}

/** Hand-made: words for the same thing. Words for "lunar" and "solar" are left out, because they mostly name kinds of month. */
export const TERMS: TermWords[] = [
  {
    name: 'the Moon', search: ['moon', 'chandra'],
    // हिमांशु is left out: its one use, in 3.44, is the digit 1.
    forms: 'चन्द्र इन्दु शशिन् शशाङ्क निशाकर निशापति शीतगु अनुष्णगु शीतांशु शीतदीधिति हिमदीधिति हिमरश्मि विधु चन्द्रमस् चन्द्रबिम्ब चन्द्रोच्च',
    not: ['वियन्त् चन्द्र', 'चन्द्र नेत्र', 'अद्रि शशिन्'], // the digit 1, in numbers that our table cannot read in full
  },
  {
    name: 'the Sun', search: ['sun', 'surya'],
    forms: 'सूर्य अर्क रवि भानु भास्कर दिवाकर दिनकर विवस्वत् सवितृ तिग्मांशु तीक्ष्णांशु',
    not: ['अर्क घ्न', 'अर्क घ्नी', 'अर्क गुण', 'ख अर्क', 'सूर्य नवन्', 'अर्क ज'], // the number 12, and "Sun's son", Saturn
  },
  {
    name: 'tithis', search: ['tithi', 'tithis'],
    forms: 'तिथि तिथ्या तिथ्यर्ध',
    not: ['तिथि आप्', 'तिथि घ्न', 'तिथि संख्या'], // the number 15
  },
  {
    name: 'nakshatras', search: ['nakshatra', 'nakshatras'],
    forms: 'नक्षत्र ऋक्ष धिष्ण्य भ',
    not: ['त्रि भ', 'षष् भ', 'भ अर्ध', 'भ चतुष्टय'], // signs of 30 degrees, or half a circle
  },
  {
    name: 'the day', search: ['day', 'days'],
    forms: 'दिन अहर् अहन् अह अहोरात्र दिवस वासर दिवा द्यु दिनराशि',
    not: ['द्वादशन् अह'], // a wrong split of "times twelve"
  },
  {
    name: 'shadows', search: ['shadow', 'shadows'],
    forms: 'छाया प्रभा भा',
    not: ['भानु भा', 'निशा भा'], // the Sun's light, and a wrong form of "stars"
  },
  {
    name: 'Rahu and the nodes', search: ['node', 'nodes', 'rahu', 'ketu'],
    forms: 'पात राहु स्वर्भानु',
    notInChapter: '11', // there, पात is the moment when the Sun and Moon have equal declination
  },
  { name: 'Mount Meru', search: ['meru', 'mount meru'], forms: 'मेरु' },
  {
    name: 'the planets', search: ['planet', 'planets', 'graha', 'grahas'],
    forms: 'ग्रह',
    not: ['सकल ग्रह', 'भानु ग्रह', 'प्राक् ग्रह'], // an eclipse
  },
  {
    name: 'Mercury', search: ['mercury', 'budha'],
    forms: 'बुध ज्ञ बौध',
    not: ['बुध शङ्कु', 'बुध अर्क'], // a wise person
  },
  { name: 'Venus', search: ['venus', 'shukra'], forms: 'शुक्र भृगु भार्गव भृगुज सित शौक्र' },
  { name: 'Mars', search: ['mars', 'mangala'], forms: 'कुज भौम भूसुत भूमिपुत्र भूपुत्र अङ्गारक कौज' },
  {
    name: 'Jupiter', search: ['jupiter', 'guru', 'brihaspati'],
    forms: 'गुरु बृहस्पति जीव इज्य इज्या जैव',
    not: ['गुरु उपदेश', 'गुरु मुख', 'त्रि जीव', 'अक्ष जीव'], // a teacher, and a sine
  },
  {
    name: 'Saturn', search: ['saturn', 'shani'],
    forms: 'शनि शनैश्चर आर्कि सूर्यतनय',
    not: ['धन शनि'], // a wrong split of "add and take away"
  },
];

/** Digits by dictionary form, only from verses that we have already explained. */
export const NUMBER_WORDS: Record<string, string> = {
  ख: '0', व्योमन्: '0', शून्य: '0',
  रूप: '1', इन्दु: '1', निशाकर: '1', चन्द्र: '1', एक: '1',
  द्वि: '2', अक्षि: '2', लोचन: '2', दस्र: '2', यम: '2', अश्विन्: '2',
  अग्नि: '3', त्रि: '3', गुण: '3', वह्नि: '3', दहन: '3',
  कृत: '4', वेद: '4', अब्धि: '4', अर्णव: '4', सागर: '4',
  इषु: '5', मार्गण: '5', अर्थ: '5', पञ्चन्: '5', विषय: '5', शर: '5', बाण: '5',
  रस: '6', ऋतु: '6', षष्: '6', षट्क: '6', तर्क: '6',
  सप्तन्: '7', अद्रि: '7', भूधर: '7', मुनि: '7', शैल: '7', नग: '7',
  वसु: '8', अष्टन्: '8', नाग: '8', कुञ्जर: '8', भुजंगम: '8',
  अङ्क: '9', रन्ध्र: '9', नवन्: '9',
  अर्क: '12', रवि: '12', मनु: '14', तिथि: '15', रद: '32', सुर: '33',
};
/** Words that repeat the digit before them, as in ख-त्रय, "three zeros". */
const REPEATS: Record<string, number> = { त्रय: 3, चतुष्क: 4 };

const digitsOf = ([piece, form]: Piece): string | undefined => NUMBER_WORDS[form] ?? NUMBER_WORDS[piece];
/** Inside a compound a word has no ending: it is the dictionary form, or that form without its last न्. */
const hasEnding = ([piece, form]: Piece): boolean => piece !== form && `${piece}न्` !== form && !(piece in NUMBER_WORDS);

export interface SpelledNumber {
  /** Where its words are in the verse: from `start` up to, and not including, `end`. */
  start: number;
  end: number;
  digits: string;
}

/** The numbers spelled by three or more number words in one compound. The first word is the right-hand end of the number. */
export function spelledNumbers(pieces: Piece[]): SpelledNumber[] {
  const found: SpelledNumber[] = [];
  let start = 0;
  let digits: string[] = [];
  const close = (end: number) => {
    if (end - start >= 3) found.push({ start, end, digits: digits.reverse().join('') });
    start = end;
    digits = [];
  };
  pieces.forEach((piece, i) => {
    const repeat = digits.length > 0 ? REPEATS[piece[1]] : undefined;
    const value = repeat ? digits.pop()!.repeat(repeat) : digitsOf(piece);
    if (value === undefined) {
      close(i);
      start = i + 1;
      return;
    }
    digits.push(value);
    if (hasEnding(piece)) close(i + 1);
  });
  close(pieces.length);
  return found;
}

/** Ids of the verses whose text is no longer the text that the pieces were made from. */
export async function staleVerses({ verses }: Analysis, book: Pick<BookVerse, 'id' | 'lines'>[]): Promise<string[]> {
  const made = new Map(verses.map(({ id, text }) => [id, text]));
  const hashes = await Promise.all(book.map(({ lines }) =>
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(lines.join('\n')))));
  const hex = (hash: ArrayBuffer) => [...new Uint8Array(hash, 0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return book.filter(({ id }, i) => made.get(id) !== hex(hashes[i])).map(({ id }) => id);
}

/** The verses that use a word for each term. A word that is part of a spelled number does not count. */
export function findTerms({ verses }: Analysis): VerseTerm[] {
  const words = verses.map(({ id, pieces }) => {
    const numbers = spelledNumbers(pieces);
    return {
      id,
      forms: pieces.map(([, form], i) => ({
        form,
        pairs: [`${pieces[i - 1]?.[1]} ${form}`, `${form} ${pieces[i + 1]?.[1]}`],
      })).filter((_, i) => !numbers.some(({ start, end }) => i >= start && i < end)),
    };
  });
  return TERMS.map(({ name, search, forms, not = [], notInChapter }) => {
    const wanted = new Set(forms.split(' '));
    return {
      name,
      search,
      verses: words
        .filter(({ id, forms }) => id.split('.')[0] !== notInChapter
          && forms.some(({ form, pairs }) => wanted.has(form) && !pairs.some(pair => not.includes(pair))))
        .map(({ id }) => id),
    };
  });
}

/** The numbers that the editor of the copy printed in brackets, in the order of the verse. */
export const editorNumbers = ({ raw }: Pick<BookVerse, 'raw'>): string[] =>
  (raw.join(' ').replace(/[०-९]+\.[०-९]+/g, '').match(/[०-९]+/g) ?? [])
    .map(number => number.replace(/./g, digit => String(digit.charCodeAt(0) - 0x966)));

/** A piece without the small sound changes at the end of a word. */
const loose = (piece: string) => piece
  .replace(/[ङञणनम]्(?=[क-ह])/g, 'ं')
  .replace(/(?:[ःंऽ]|[क-ह]्)$/, '')
  .replace(/ी$/, 'ि').replace(/ू$/, 'ु').replace(/ा$/, '');

const without = (pieces: string[], others: string[]) => {
  const left = others.map(loose);
  return pieces.filter(piece => {
    const at = left.indexOf(loose(piece));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
};

/** Our own split of a verse next to the file's. Our words are not always in verse order, so only the pieces are compared. */
export function compareSplit(words: [string, string][], pieces: Piece[]) {
  const ours = words.flatMap(([word]) => word.split(/[\s-]+/)).filter(Boolean);
  const theirs = pieces.map(([piece]) => piece);
  return { total: ours.length, onlyOurs: without(ours, theirs), onlyTheirs: without(theirs, ours) };
}
