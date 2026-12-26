// Verses of the Surya Siddhanta for the "Read the book" page.
//
// The Sanskrit is copied from texts/surya-siddhanta/ without the verse marker and the editor's bracketed numbers.
// Every other change is listed in `corrections`. The word splits and the English are our own.
// Every entry starts with `reviewed: false`. Only a person who knows Sanskrit should change that.

import { decodeNumberWords, type NumberWord } from '../utils/numberCode';

export interface Correction {
  /** Text in the Wikisource copy. */
  from: string;
  /** Text shown on the page. */
  to: string;
  note: string;
}

export interface Verse {
  /** Chapter and verse, e.g. "1.30". */
  id: string;
  /** File in texts/surya-siddhanta/. */
  chapterFile: string;
  /** The two half-lines. */
  sanskrit: [string, string];
  /** Sanskrit words split apart, each with what it means here. */
  words: [string, string][];
  meaning: string;
  computes: string;
  source: { url: string; revision: number };
  corrections?: Correction[];
  /** A fault in the copy's verse numbers. */
  numberingNote?: string;
  /** Words that spell a number, in verse order. */
  numberWords?: NumberWord[];
  /** Set to true by a person, after a check by someone who knows Sanskrit. */
  reviewed: boolean;
}

export const WIKISOURCE_URL = 'https://sa.wikisource.org/wiki/सूर्यसिद्धान्तः';
export const LICENCE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';

/** Page revisions, as in texts/surya-siddhanta/source.json. */
const REVISIONS: Record<string, number> = {
  'chapter-01.wiki': 39995,
  'chapter-02.wiki': 29437,
  'chapter-12.wiki': 29447,
};

const verse = (entry: Omit<Verse, 'source' | 'reviewed'>): Verse => {
  const revision = REVISIONS[entry.chapterFile];
  return { ...entry, source: { url: `https://sa.wikisource.org/w/index.php?oldid=${revision}`, revision }, reviewed: false };
};

const avagraha = (from: string, to: string): Correction => ({
  from, to, note: 'The copy writes +अ where a dropped "a" sound is marked with ऽ.',
});

const num = (word: string, value: number, why: string): NumberWord => ({ word, value, why });

const MOON_WORDS: NumberWord[] = [
  num('रस', 6, 'Rasa is a taste. The old books count six tastes: sweet, sour, salty, bitter, sharp and astringent.'),
  num('अग्नि', 3, 'Agni is fire. A traditional household ritual keeps three sacred fires.'),
  num('त्रि', 3, 'Tri is the ordinary word for three.'),
  num('त्रि', 3, 'Tri again: three.'),
  num('इषु', 5, 'Ishu is an arrow. The love god Kama carries five arrows.'),
  num('सप्त', 7, 'Sapta is the ordinary word for seven.'),
  num('भूधर', 7, 'Bhudhara, "holder of the earth", is a mountain. Old geography names seven great mountain ranges.'),
  num('मार्गण', 5, 'Margana is another word for arrow, so it is five, like Kama\'s arrows.'),
];

const DAY_WORDS: NumberWord[] = [
  num('वसु', 8, 'The Vasus are a group of eight gods.'),
  num('द्वि', 2, 'Dvi is the ordinary word for two.'),
  num('अष्ट', 8, 'Ashta is the ordinary word for eight.'),
  num('अद्रि', 7, 'Adri is a mountain. There are seven great mountain ranges.'),
  num('रूप', 1, 'Rupa is a form or shape: a single thing, so one.'),
  num('अङ्क', 9, 'Anka is a digit. There are nine digits from 1 to 9.'),
  num('सप्त', 7, 'Sapta is seven.'),
  num('अद्रि', 7, 'Adri, a mountain, again: seven.'),
  num('तिथि', 15, 'There are fifteen tithis in half a lunar month. This one word gives two digits.'),
];

export const VERSES: Verse[] = [
  verse({
    id: '1.29',
    chapterFile: 'chapter-01.wiki',
    sanskrit: ['युगे सूर्यज्ञशुक्राणां खचतुष्करदार्णवाः ।', 'कुजार्किगुरुशीघ्राणां भगणाः पूर्वयायिनाम् ॥'],
    words: [
      ['युगे', 'in one great age'], ['सूर्य-ज्ञ-शुक्राणाम्', 'of the Sun, Mercury and Venus'],
      ['ख-चतुष्क', 'four zeros'], ['रद', 'teeth: 32'], ['अर्णवाः', 'oceans: 4'],
      ['कुज-आर्कि-गुरु-शीघ्राणाम्', 'of the fast points of Mars, Saturn and Jupiter'], ['भगणाः', 'full trips around the sky'],
      ['पूर्व-यायिनाम्', 'of those moving east'],
    ],
    meaning: 'In one great age, the Sun, Mercury and Venus, all moving east, go around the sky 4,320,000 times. So do the "fast points" used to work out Mars, Saturn and Jupiter.',
    computes: 'The number of years in a great age: one trip of the Sun is one year.',
  }),
  verse({
    id: '1.30',
    chapterFile: 'chapter-01.wiki',
    sanskrit: ['इन्दो रसाग्नित्रित्रीषुसप्तभूधरमार्गणाः ।', 'दस्रत्र्यष्टरसाङ्काक्षिलोचनानि कुजस्य तु ॥'],
    words: [
      ['इन्दोः', 'of the Moon'], ['रस-अग्नि-त्रि-त्रि-इषु-सप्त-भूधर-मार्गणाः', 'number words for the Moon\'s trips'],
      ['दस्र-त्रि-अष्ट-रस-अङ्क-अक्षि-लोचनानि', 'number words: 2,296,832'], ['कुजस्य', 'of Mars'], ['तु', 'and'],
    ],
    meaning: 'The Moon goes around the sky the number of times spelled by the first set of number words: solve the puzzle below to find it. Mars goes around 2,296,832 times.',
    computes: 'How often the Moon and Mars go around in one great age.',
    corrections: [{ from: ' छेच्केद्', to: '', note: 'A stray word after the second half-line, not part of the verse, is left out.' }],
    numberWords: MOON_WORDS,
  }),
  verse({
    id: '1.36',
    chapterFile: 'chapter-01.wiki',
    sanskrit: ['सावहाहानि चान्द्रेभ्यो द्युभ्यः प्रोज्झ्य तिथिक्षयाः ।', 'उदयादुदयं भानोर्भूमिसावनवासरः ॥'],
    words: [
      ['सावहाहानि', 'civil days (the usual spelling would be सावन-अहानि)'], ['चान्द्रेभ्यः द्युभ्यः', 'from the lunar days (tithis)'],
      ['प्रोज्झ्य', 'taking away'], ['तिथि-क्षयाः', 'the lost tithis'], ['उदयात् उदयम्', 'from one rising to the next'],
      ['भानोः', 'of the Sun'], ['भूमि-सावन-वासरः', 'is a civil day on Earth'],
    ],
    meaning: 'Take the civil days away from the tithis, and what is left are the lost tithis. A civil day on Earth runs from one sunrise to the next.',
    computes: 'How many tithis are skipped: a tithi can be shorter than a day, so there are more tithis than days.',
  }),
  verse({
    id: '1.37',
    chapterFile: 'chapter-01.wiki',
    sanskrit: ['वसुद्व्यष्टाद्रिरूपाङ्कसप्ताद्रितिथयो युगे ।', 'चान्द्राः खाष्टखखव्योमखाग्निखर्तुनिशाकराः ॥'],
    words: [
      ['वसु-द्वि-अष्ट-अद्रि-रूप-अङ्क-सप्त-अद्रि-तिथयः', 'number words: 1,577,917,828'], ['युगे', 'in one great age'],
      ['चान्द्राः', 'the lunar days'], ['ख-अष्ट-ख-ख-व्योम-ख-अग्नि-ख-ऋतु-निशाकराः', 'number words: 1,603,000,080'],
    ],
    meaning: 'One great age has 1,577,917,828 civil days and 1,603,000,080 lunar days (tithis).',
    computes: 'The length of a great age in days. Divide it by a number of trips to get the length of one trip.',
    numberWords: DAY_WORDS,
  }),
  verse({
    id: '2.34',
    chapterFile: 'chapter-02.wiki',
    sanskrit: ['रवेर्मन्दपरिध्यंशा मनवः शीतगो रदाः ।', 'युग्मान्ते विषमान्ते तु नखलिप्तोनितास्तयोः ।।'],
    words: [
      ['रवेः', 'of the Sun'], ['मन्द-परिधि-अंशाः', 'degrees of the slow correction circle'], ['मनवः', 'the Manus: 14'],
      ['शीत-गोः', 'of the cool-rayed one, the Moon'], ['रदाः', 'teeth: 32'], ['युग्म-अन्ते', 'at the end of an even quarter'],
      ['विषम-अन्ते तु', 'but at the end of an odd quarter'], ['नख-लिप्ता-ऊनिताः', 'less by nails: 20 minutes of arc'],
      ['तयोः', 'for those two'],
    ],
    meaning: 'The Sun\'s correction circle measures 14 degrees and the Moon\'s 32 degrees at the end of the even quarters. At the end of the odd quarters each is 20 minutes of arc smaller.',
    computes: 'The size of the circles used to correct the average places of the Sun and Moon to where they are really seen.',
    numberingNote: 'The copy numbers the first half-line 2.34 and the second 3.34. We read them as one verse, 2.34.',
  }),
  verse({
    id: '2.64',
    chapterFile: 'chapter-02.wiki',
    sanskrit: ['भभोगोऽष्टशतीलिप्ताः खाश्विशैलास्तथा तिथेः ।', 'ग्रहलिप्ताभभोगाप्ता भानि भुक्त्या दिनादिकम् ।।'],
    words: [
      ['भ-भोगः', 'the stretch of one nakshatra'], ['अष्टशती-लिप्ताः', 'is 800 minutes of arc'],
      ['ख-अश्वि-शैलाः', 'zero, two, seven: 720'], ['तथा', 'and likewise'], ['तिथेः', 'for a tithi'],
      ['ग्रह-लिप्ताः', 'a planet\'s place in minutes'], ['भ-भोग-आप्ताः', 'divided by the nakshatra stretch'],
      ['भानि', 'gives the nakshatras'], ['भुक्त्या', 'using the daily motion'], ['दिन-आदिकम्', 'gives days and smaller parts'],
    ],
    meaning: 'One nakshatra covers 800 minutes of arc, and one tithi covers 720. Divide a planet\'s place, in minutes, by 800 to count the nakshatras passed. Use its daily motion to turn what is left into time.',
    computes: 'Which nakshatra the Moon (or a planet) is in, and for how long.',
    corrections: [avagraha('भभोगो +अ', 'भभोगोऽ')],
  }),
  verse({
    id: '2.65',
    chapterFile: 'chapter-02.wiki',
    sanskrit: ['रवीन्दुयोगलिप्ताभ्यो योगा भभोगभाजिताः ।', 'गता गम्याश्च षष्टिघ्न्यो भुक्तियोगाप्तनाडिकाः ।।'],
    words: [
      ['रवि-इन्दु-योग-लिप्ताभ्यः', 'from the Sun\'s and Moon\'s places added, in minutes'], ['योगाः', 'the yogas'],
      ['भ-भोग-भाजिताः', 'divided by 800'], ['गताः गम्याः च', 'the part gone and the part to come'],
      ['षष्टिघ्न्यः', 'times sixty'], ['भुक्ति-योग-आप्त', 'divided by the two daily motions added'],
      ['नाडिकाः', 'give nadikas (24 minutes each)'],
    ],
    meaning: 'Add the places of the Sun and Moon and divide by 800 minutes to count the yogas. Multiply the part gone, or still to come, by sixty and divide by the sum of their daily motions to get the time in nadikas.',
    computes: 'The yoga of the day, and when it starts and ends.',
  }),
  verse({
    id: '2.66',
    chapterFile: 'chapter-02.wiki',
    sanskrit: ['अर्कोनचन्द्रलिप्ताभ्यस्तिथयो भोगभाजिताः ।', 'गता गम्याश्च षष्टिघ्न्यो नाड्यो भुक्त्यन्तरोद्धृताः ।।'],
    words: [
      ['अर्क-ऊन-चन्द्र-लिप्ताभ्यः', 'from the Moon\'s place minus the Sun\'s, in minutes'], ['तिथयः', 'the tithis'],
      ['भोग-भाजिताः', 'divided by the tithi stretch'], ['गताः गम्याः च', 'the part gone and the part to come'],
      ['षष्टिघ्न्यः', 'times sixty'], ['नाड्यः', 'give nadikas'], ['भुक्ति-अन्तर-उद्धृताः', 'divided by the difference of the daily motions'],
    ],
    meaning: 'Take the Sun\'s place away from the Moon\'s and divide by 720 minutes to count the tithis. Multiply the part gone, or still to come, by sixty and divide by the difference of their daily motions to get the time in nadikas.',
    computes: 'The tithi, and when it starts and ends.',
  }),
  verse({
    id: '2.69',
    chapterFile: 'chapter-02.wiki',
    sanskrit: ['तिथ्यर्धभोगं सर्वेषां करणानां प्रकल्पयेत् ।', 'एषा स्फुटगतिः प्रोक्ता सूर्यादीनां खचारिणाम् ।।'],
    words: [
      ['तिथि-अर्ध-भोगम्', 'the stretch of half a tithi'], ['सर्वेषाम् करणानाम्', 'for all the karanas'],
      ['प्रकल्पयेत्', 'one should assign'], ['एषा', 'this'], ['स्फुट-गतिः', 'true motion'], ['प्रोक्ता', 'has been told'],
      ['सूर्य-आदीनाम् खचारिणाम्', 'of the Sun and the other sky travellers'],
    ],
    meaning: 'Give every karana half a tithi. This ends the account of the true motion of the Sun and the other planets.',
    computes: 'The length of a karana: half a tithi.',
    corrections: [{ from: 'स्फुतगतिः', to: 'स्फुटगतिः', note: 'A typing error in the copy.' }],
  }),
  verse({
    id: '12.53',
    chapterFile: 'chapter-12.wiki',
    sanskrit: ['सर्वत्रैव महीगोले स्वस्थानं उपरि स्थितम् ।', 'मन्यन्ते खे यतो गोलस्तस्य क्वोर्ध्वं क्व वाधः ।।'],
    words: [
      ['सर्वत्र एव', 'everywhere'], ['मही-गोले', 'on the globe of the Earth'], ['स्व-स्थानम्', 'their own place'],
      ['उपरि स्थितम्', 'to be on top'], ['मन्यन्ते', 'people think'], ['खे', 'in space'], ['यतः', 'since'],
      ['गोलः', 'the globe is'], ['तस्य', 'for it'], ['क्व ऊर्ध्वम्', 'where is up'], ['क्व वा अधः', 'and where is down'],
    ],
    meaning: 'Everywhere on the round Earth, people think their own place is on top. But the globe is in space, so where is its up, and where is its down?',
    computes: 'Nothing to work out: it says the Earth is a ball in space, with no special up or down.',
    corrections: [{ from: 'क्वोर्धवं', to: 'क्वोर्ध्वं', note: 'A typing error in the copy.' }],
  }),
];

const verseById = (id: string): Verse => VERSES.find(v => v.id === id)!;

export const MOON_VERSE = verseById('1.30');
export const DAYS_VERSE = verseById('1.37');

export const MOON_TRIPS = decodeNumberWords(MOON_VERSE.numberWords!);
export const AGE_DAYS = decodeNumberWords(DAYS_VERSE.numberWords!);
/** Days for one trip of the Moon around the sky. */
export const MOON_MONTH_DAYS = AGE_DAYS / MOON_TRIPS;
/** Today's value of the same (the sidereal month). */
export const MODERN_MOON_MONTH_DAYS = 27.32166;
