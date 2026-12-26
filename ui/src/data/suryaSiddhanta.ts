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
  /** A few words on what the verse is about. */
  topic: string;
  /** The two half-lines. */
  sanskrit: [string, string];
  /** Sanskrit words split apart, each with what it means here. */
  words: [string, string][];
  meaning: string;
  computes: string;
  /** What we know today, so nobody takes the book for modern science. */
  modernNote?: string;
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
  'chapter-03.wiki': 29438,
  'chapter-10.wiki': 29445,
  'chapter-12.wiki': 29447,
  'chapter-13.wiki': 39996,
  'chapter-14.wiki': 29449,
};

const verse = (entry: Omit<Verse, 'source' | 'reviewed'>): Verse => {
  const revision = REVISIONS[entry.chapterFile];
  return { ...entry, source: { url: `https://sa.wikisource.org/w/index.php?oldid=${revision}`, revision }, reviewed: false };
};

const avagraha = (from: string, to: string): Correction => ({
  from, to, note: 'The copy writes +अ where a dropped "a" sound is marked with ऽ.',
});

const num = (word: string, value: number, why: string): NumberWord => ({ word, value, why });

const DRIFT_NOTE = 'The book has the sky swing back and forth, up to 27°, by 54″ a year. Today we know that it drifts steadily one way, by about 50.3″ a year.';

const CITIES_NOTE = 'The four cities are an ideal picture on the equator, a quarter turn apart. Meru is the north pole of this picture.';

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
    topic: 'Trips in a great age',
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
    topic: 'Trips of the Moon and Mars',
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
    topic: 'Lost tithis',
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
    topic: 'Days in a great age',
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
    topic: 'Correction circles',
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
    topic: 'Nakshatra',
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
    topic: 'Yoga',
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
    topic: 'Tithi',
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
    topic: 'Karana',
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
    id: '3.09',
    chapterFile: 'chapter-03.wiki',
    topic: 'Drift of the sky',
    sanskrit: ['त्रिंशत्कृत्यो युगे भानां चक्रं प्राक्परिलम्बते ।', 'तद्गुणाद्भूदिनैर्भक्ताद्द्युगणाद्यदवाप्यते ।।'],
    words: [
      ['त्रिंशत्-कृत्यः', 'thirty twenties: 600 times'], ['युगे', 'in one great age'],
      ['भानाम् चक्रम्', 'the circle of the stars'], ['प्राक्', 'eastward'], ['परिलम्बते', 'swings'],
      ['तत्-गुणात्', 'multiplied by that number'],
      ['भू-दिनैः भक्तात्', 'and divided by the civil days in a great age'],
      ['द्यु-गणात्', 'from the count of days so far'], ['यत् अवाप्यते', 'what is obtained'],
    ],
    meaning: 'In one great age the circle of the stars swings eastward 30 times 20, which is 600 times. Multiply the days so far by that number and divide by the civil days in a great age.',
    computes: 'How far along its swing the circle of the stars is today. The next verse turns this into degrees.',
    modernNote: DRIFT_NOTE,
  }),
  verse({
    id: '3.10',
    chapterFile: 'chapter-03.wiki',
    topic: 'Drift of the sky',
    sanskrit: ['तद्दोस्त्रिघ्ना दशाप्तांशा विज्ञेया अयनाभिधाः ।', 'तत्संस्कृताद्ग्रहात्क्रान्तिच्छायाचरदलादिकम् ।।'],
    words: [
      ['तत्-दोः', 'the arc made from that result'], ['त्रिघ्नाः', 'times three'], ['दश-आप्त', 'divided by ten'],
      ['अंशाः', 'degrees'], ['विज्ञेयाः', 'are to be known as'],
      ['अयन-अभिधाः', 'what is called the ayana, the drift'],
      ['तत्-संस्कृतात् ग्रहात्', 'from a planet\'s place corrected by it'],
      ['क्रान्ति', 'distance north or south of the equator'], ['छाया', 'shadow'],
      ['चर-दल', 'half the change in the length of day'], ['आदिकम्', 'and the rest'],
    ],
    meaning: 'Turn the result into an arc, multiply by three and divide by ten. These degrees are called the ayana, the drift. Correct a planet\'s place by it before working out how far north or south the planet is, the shadow, half the change in the length of day, and the rest.',
    computes: 'The drift of the sky in degrees.',
    modernNote: DRIFT_NOTE,
  }),
  verse({
    id: '10.01',
    chapterFile: 'chapter-10.wiki',
    topic: 'The Moon near the Sun',
    sanskrit: ['उदयास्तविधिः प्राग्वत्कर्तव्यः शीतगोरपि ।', 'भागैर्द्वादशभिः पश्चाद्दृश्यः प्राग्यात्यदृश्यताम् ।।'],
    words: [
      ['उदय-अस्त-विधिः', 'the method for coming into sight and going out of it'], ['प्राक्-वत्', 'as before'],
      ['कर्तव्यः', 'is to be followed'], ['शीत-गोः अपि', 'for the cool-rayed one, the Moon, too'],
      ['भागैः द्वादशभिः', 'at twelve degrees'], ['पश्चात् दृश्यः', 'it is seen in the west'],
      ['प्राक्', 'in the east'], ['याति अदृश्यताम्', 'it goes out of sight'],
    ],
    meaning: 'Work out when the Moon comes into sight and goes out of it in the same way as before. At twelve degrees from the Sun it becomes visible in the west, and in the east it is lost from sight.',
    computes: 'When the Moon is first seen after the new moon, and when it is last seen before it.',
    modernNote: '12° is a rule of thumb. The first sight of the Moon also depends on the season, the place and the air.',
  }),
  verse({
    id: '10.15',
    chapterFile: 'chapter-10.wiki',
    topic: 'The Moon\'s dark part',
    sanskrit: ['कृष्णे षड्भयुतं सूर्यं विशोध्येन्दोस्तथासितम् ।', 'दद्याद्वामं भुजं तत्र पश्चिमं मण्डलं विधोः ।।'],
    words: [
      ['कृष्णे', 'in the dark half of the month'], ['षट्-भ-युतम्', 'with six signs added'], ['सूर्यम्', 'the Sun'],
      ['विशोध्य', 'taking away'], ['इन्दोः', 'from the Moon'], ['तथा', 'in the same way'],
      ['असितम्', 'the dark part'], ['दद्यात्', 'one should lay out'], ['वामम्', 'the other way'],
      ['भुजम्', 'the base'], ['तत्र', 'there'], ['पश्चिमम्', 'western'], ['मण्डलम्', 'side of the disc'],
      ['विधोः', 'of the Moon'],
    ],
    meaning: 'In the dark half, add six signs to the Sun, take that from the Moon, and work out the dark part in the same way. There, lay the base out the other way, and use the western side of the Moon\'s disc.',
    computes: 'The size and side of the Moon\'s dark part after the full moon.',
  }),
  verse({
    id: '12.32',
    chapterFile: 'chapter-12.wiki',
    topic: 'The globe',
    sanskrit: ['मध्ये समन्तादण्डस्य भूगोलो व्योम्नि तिष्ठति ।', 'बिभ्रानः परमां शक्तिं ब्रह्मणो धारणात्मकाम् ।।'],
    words: [
      ['मध्ये', 'in the middle'], ['समन्तात्', 'from every side'], ['अण्डस्य', 'of the egg of the universe'],
      ['भू-गोलः', 'the globe of the Earth'], ['व्योम्नि', 'in space'], ['तिष्ठति', 'stands'], ['बिभ्रानः', 'bearing'],
      ['परमाम् शक्तिम्', 'the supreme power'], ['ब्रह्मणः', 'of Brahman'],
      ['धारण-आत्मकाम्', 'whose nature is to hold up'],
    ],
    meaning: 'In the very middle of the egg of the universe, the globe of the Earth stands in space, bearing the supreme power of Brahman, the power that holds things up.',
    computes: 'Nothing to work out: it says where the Earth is, and that nothing solid holds it.',
    modernNote: 'The Earth unsupported in space is right. The Earth at the centre of everything is the old view.',
  }),
  verse({
    id: '12.38',
    chapterFile: 'chapter-12.wiki',
    topic: 'Four cities',
    sanskrit: ['भूवृत्तपादे पूर्वस्यां यमकोटीति विश्रुता ।', 'भद्राश्ववर्षे नगरी स्वर्णप्राकारतोरणा ।।'],
    words: [
      ['भू-वृत्त-पादे', 'at a quarter of the Earth\'s circle'], ['पूर्वस्याम्', 'to the east'],
      ['यमकोटी इति', 'by the name Yamakoti'], ['विश्रुता', 'famous'], ['भद्राश्व-वर्षे', 'in the land of Bhadrashva'],
      ['नगरी', 'a city'], ['स्वर्ण-प्राकार-तोरणा', 'with walls and gates of gold'],
    ],
    meaning: 'A quarter of the Earth\'s circle to the east, in the land of Bhadrashva, is the famous city Yamakoti, with walls and gates of gold.',
    computes: 'Where the eastern of the four cities is.',
    modernNote: CITIES_NOTE,
  }),
  verse({
    id: '12.39',
    chapterFile: 'chapter-12.wiki',
    topic: 'Four cities',
    sanskrit: ['याम्यायां भारते वर्षे लङ्का तद्वन्महापुरी ।', 'पश्चिमे केतुमालाख्ये रोमकाख्या प्रकीर्तिता ।।'],
    words: [
      ['याम्यायाम्', 'to the south'], ['भारते वर्षे', 'in the land of Bharata'], ['लङ्का', 'Lanka'],
      ['तद्वत्', 'likewise'], ['महा-पुरी', 'the great city'], ['पश्चिमे', 'to the west'],
      ['केतुमाल-आख्ये', 'in the land called Ketumala'], ['रोमक-आख्या', 'the city named Romaka'],
      ['प्रकीर्तिता', 'is told of'],
    ],
    meaning: 'To the south, in the land of Bharata, is the great city Lanka. To the west, in the land called Ketumala, is the city named Romaka.',
    computes: 'Where the southern and western cities are.',
    modernNote: CITIES_NOTE,
  }),
  verse({
    id: '12.40',
    chapterFile: 'chapter-12.wiki',
    topic: 'Four cities',
    sanskrit: ['उदक्सिद्धपुरी नाम कुरुवर्षे प्रकीर्तिता ।', 'तस्यां सिद्धा महात्मानो निवसन्ति गतव्यथाः ।।'],
    words: [
      ['उदक्', 'to the north'], ['सिद्धपुरी नाम', 'the city named Siddhapuri'], ['कुरु-वर्षे', 'in the land of Kuru'],
      ['प्रकीर्तिता', 'is told of'], ['तस्याम्', 'in it'], ['सिद्धाः', 'perfected ones'],
      ['महा-आत्मानः', 'great souls'], ['निवसन्ति', 'live'], ['गत-व्यथाः', 'free of pain'],
    ],
    meaning: 'To the north, in the land of Kuru, is the city named Siddhapuri, where great perfected souls live free of pain.',
    computes: 'Where the northern city is.',
    modernNote: CITIES_NOTE,
  }),
  verse({
    id: '12.41',
    chapterFile: 'chapter-12.wiki',
    topic: 'Four cities',
    sanskrit: ['भूवृत्तपादविवरास्ताश्चान्योन्यं प्रतिष्ठिताः ।', 'ताभ्यश्चोत्तरगो मेरुस्तावानेव सुराश्रयः ।।'],
    words: [
      ['भू-वृत्त-पाद-विवराः', 'a quarter of the Earth\'s circle apart'], ['ताः', 'those cities'], ['च', 'and'],
      ['अन्योन्यम्', 'from one another'], ['प्रतिष्ठिताः', 'stand'], ['ताभ्यः च', 'and from them'],
      ['उत्तर-गः', 'lying to the north'], ['मेरुः', 'is Meru'], ['तावान् एव', 'just as far'],
      ['सुर-आश्रयः', 'the home of the gods'],
    ],
    meaning: 'These cities stand a quarter of the Earth\'s circle from one another. Meru, home of the gods, is as far again to the north of them.',
    computes: 'The spacing of the four cities and Meru: a quarter of a circle, or 90°.',
    modernNote: CITIES_NOTE,
  }),
  verse({
    id: '12.53',
    chapterFile: 'chapter-12.wiki',
    topic: 'No up or down',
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
  verse({
    id: '12.54',
    chapterFile: 'chapter-12.wiki',
    topic: 'Why the Earth looks flat',
    sanskrit: ['अल्पकायतया लोकाः स्वस्थानात्सर्वतो मुखम् ।', 'पश्यन्ति वृत्तां अप्येतां चक्राकारां वसुन्धराम् ।।'],
    words: [
      ['अल्प-कायतया', 'because their bodies are small'], ['लोकाः', 'people'],
      ['स्व-स्थानात्', 'from their own place'], ['सर्वतः मुखम्', 'facing every way'], ['पश्यन्ति', 'see'],
      ['वृत्ताम् अपि', 'although it is round'], ['एताम्', 'this'], ['चक्र-आकाराम्', 'as shaped like a wheel'],
      ['वसुन्धराम्', 'Earth'],
    ],
    meaning: 'People are so small that, looking every way from where they stand, they see this Earth as a flat wheel, although it is round.',
    computes: 'Nothing to work out: it says why a round Earth looks flat.',
  }),
  verse({
    id: '12.55',
    chapterFile: 'chapter-12.wiki',
    topic: 'The sky turns',
    sanskrit: ['सव्यं भ्रमति देवानां अपसव्यं सुरद्विषाम् ।', 'उपरिष्टाद्भगोलोऽयं व्यक्षे पश्चान्मुखः सदा ।।'],
    words: [
      ['सव्यम्', 'one way, here to the right'], ['भ्रमति', 'turns'], ['देवानाम्', 'for the gods'],
      ['अपसव्यम्', 'the other way, to the left'], ['सुर-द्विषाम्', 'for the enemies of the gods, the demons'],
      ['उपरिष्टात्', 'overhead'], ['भ-गोलः', 'sphere of the stars'], ['अयम्', 'this'],
      ['व्यक्षे', 'where there is no latitude: the equator'], ['पश्चात्-मुखः', 'moving toward the west'],
      ['सदा', 'always'],
    ],
    meaning: 'The sphere of the stars turns to the right for the gods and to the left for the demons. At the equator it passes overhead, always toward the west.',
    computes: 'Which way the sky is seen to turn from the two poles and from the equator.',
    corrections: [avagraha('भगोलो +अयं', 'भगोलोऽयं')],
  }),
  verse({
    id: '12.70',
    chapterFile: 'chapter-12.wiki',
    topic: 'Noon here, sunrise there',
    sanskrit: ['भद्राश्वोपरिगः कुर्याद्भारते तूदयं रविः ।', 'रात्र्यर्धं केतुमाले तु कुरावस्तमयं तदा ।।'],
    words: [
      ['भद्राश्व-उपरि-गः', 'being over Bhadrashva'], ['कुर्यात्', 'makes'], ['भारते', 'in Bharata'], ['तु', 'and'],
      ['उदयम्', 'sunrise'], ['रविः', 'the Sun'], ['रात्रि-अर्धम्', 'midnight'], ['केतुमाले तु', 'and in Ketumala'],
      ['कुरौ', 'in Kuru'], ['अस्तमयम्', 'sunset'], ['तदा', 'at that time'],
    ],
    meaning: 'When the Sun is overhead in Bhadrashva, it is rising in Bharata. It is then midnight in Ketumala and sunset in Kuru.',
    computes: 'The time of day at places a quarter turn apart.',
  }),
  verse({
    id: '12.71',
    chapterFile: 'chapter-12.wiki',
    topic: 'Noon here, sunrise there',
    sanskrit: ['भारतादिषु वर्षेषु तद्वदेव परिभ्रमन् ।', 'मध्योदयार्धरात्र्यस्तकालान्कुर्यात्प्रदक्षिणम् ।।'],
    words: [
      ['भारत-आदिषु वर्षेषु', 'in Bharata and the other lands'], ['तद्वत् एव', 'in just the same way'],
      ['परिभ्रमन्', 'going around'],
      ['मध्य-उदय-अर्धरात्रि-अस्त-कालान्', 'the times of noon, sunrise, midnight and sunset'],
      ['कुर्यात्', 'it makes'], ['प्रदक्षिणम्', 'in turn, keeping to the right'],
    ],
    meaning: 'In the same way, as it goes around, the Sun makes noon, sunrise, midnight and sunset in turn in Bharata and the other lands, keeping to the right.',
    computes: 'How the times of day pass from land to land.',
  }),
  verse({
    id: '12.72',
    chapterFile: 'chapter-12.wiki',
    topic: 'The pole star climbs',
    sanskrit: ['ध्रुवोन्नतिर्भचक्रस्य नतिर्मेरुं प्रयास्यतः ।', 'निरक्षाभिमुखं यातुर्विपरीते नतोन्नते ।।'],
    words: [
      ['ध्रुव-उन्नतिः', 'the pole star rises'], ['भ-चक्रस्य नतिः', 'and the circle of the stars sinks'],
      ['मेरुम् प्रयास्यतः', 'for one going toward Meru'], ['निरक्ष-अभिमुखम्', 'toward the equator'],
      ['यातुः', 'for one who goes'], ['विपरीते', 'are the other way around'],
      ['नत-उन्नते', 'the sinking and the rising'],
    ],
    meaning: 'For someone walking toward Meru, the pole star climbs and the circle of the stars sinks. For someone walking toward the equator, it is the other way around.',
    computes: 'How the height of the pole star changes with latitude.',
  }),
  verse({
    id: '13.03',
    chapterFile: 'chapter-13.wiki',
    topic: 'Building the model',
    sanskrit: ['भूभगोलस्य रचनां कुर्यादाश्चर्यकारिणीम् ।', 'अभीष्टं पृथिवीगोलं कारयित्वा तु दारवम् ॥'],
    words: [
      ['भू-भ-गोलस्य', 'of the spheres of the Earth and the stars'], ['रचनाम्', 'a model'],
      ['कुर्यात्', 'one should make'], ['आश्चर्य-कारिणीम्', 'that causes wonder'], ['अभीष्टम्', 'of the wanted size'],
      ['पृथिवी-गोलम्', 'a globe of the Earth'], ['कारयित्वा', 'having had made'], ['तु', 'and'], ['दारवम्', 'wooden'],
    ],
    meaning: 'Make a model of the Earth and the sky, one that causes wonder. First have a wooden globe of the Earth made, of the size you want.',
    computes: 'Nothing to work out: it starts the instructions for building the model.',
  }),
  verse({
    id: '13.15',
    chapterFile: 'chapter-13.wiki',
    topic: 'You on top',
    sanskrit: ['ज्ञेया चरदलज्या च विषुवत्क्षितिजान्तरम् ।', 'कृत्वोपरि स्वकं स्थानं मध्ये क्षितिजमण्डलम् ॥'],
    words: [
      ['ज्ञेया', 'is to be known as'], ['चर-दल-ज्या', 'the sine of half the change in the length of day'],
      ['च', 'and'], ['विषुवत्-क्षितिज-अन्तरम्', 'the gap between the equator and the horizon'],
      ['कृत्वा', 'having put'], ['उपरि', 'on top'], ['स्वकम् स्थानम्', 'your own place'],
      ['मध्ये', 'around the middle'], ['क्षितिज-मण्डलम्', 'the circle of the horizon'],
    ],
    meaning: 'On the model, the gap between the equator and the horizon is to be known as the sine of half the change in the length of day. Put your own place on top, and the circle of the horizon around the middle.',
    computes: 'Where to read half the change in the length of day on the model, and how to set the model for your own place.',
  }),
  verse({
    id: '14.09',
    chapterFile: 'chapter-14.wiki',
    topic: 'The Sun\'s two halves',
    sanskrit: ['भानोर्मकरसङ्क्रान्तेः षण्मासा उत्तरायणम् ।', 'कर्क्यादेस्तु तथैव स्यात्षण्मासा दक्षिणायनम् ।।'],
    words: [
      ['भानोः', 'of the Sun'], ['मकर-सङ्क्रान्तेः', 'from the entry into Makara'], ['षट्-मासाः', 'six months'],
      ['उत्तर-अयनम्', 'are the northern course'], ['कर्कि-आदेः', 'from the start of Karka'], ['तु', 'and'],
      ['तथा एव', 'in the same way'], ['स्यात्', 'there are'], ['षट् मासाः', 'another six months'],
      ['दक्षिण-अयनम्', 'of the southern course'],
    ],
    meaning: 'From the Sun\'s entry into Makara, six months are its northern course. In the same way, from its entry into Karka, six months are its southern course.',
    computes: 'The two halves of the year: uttarayana and dakshinayana.',
  }),
  verse({
    id: '14.12',
    chapterFile: 'chapter-14.wiki',
    topic: 'Every 12 degrees is a tithi',
    sanskrit: ['अर्काद्विनिःसृतः प्राचीं यद्यात्यहरहः शशी ।', 'तच्चान्द्रमानं अंशैस्तु ज्ञेया द्वादशभिस्तिथिः ।।'],
    words: [
      ['अर्कात्', 'from the Sun'], ['विनिःसृतः', 'having left'], ['प्राचीम्', 'to the east'],
      ['यत् याति', 'the way it goes'], ['अहः-अहः', 'day by day'], ['शशी', 'the Moon'], ['तत्', 'that is'],
      ['चान्द्र-मानम्', 'the lunar measure'], ['अंशैः द्वादशभिः', 'by every twelve degrees'], ['तु', 'and'],
      ['ज्ञेया', 'is to be known'], ['तिथिः', 'a tithi'],
    ],
    meaning: 'The Moon leaves the Sun and moves east day by day. That is the lunar measure, and every twelve degrees of it is to be known as a tithi.',
    computes: 'The tithi: each 12° the Moon gains on the Sun.',
  }),
  verse({
    id: '14.14',
    chapterFile: 'chapter-14.wiki',
    topic: 'Thirty tithis',
    sanskrit: ['त्रिंशता तिथिभिर्मासश्चान्द्रः पित्र्यं अहः स्मृतम् ।', 'निशा च मासपक्षान्तौ तयोर्मध्ये विभागतः ।।'],
    words: [
      ['त्रिंशता तिथिभिः', 'with thirty tithis'], ['मासः चान्द्रः', 'is a lunar month'],
      ['पित्र्यम्', 'of the ancestors'], ['अहः', 'a day'], ['स्मृतम्', 'it is called'], ['निशा च', 'and a night'],
      ['मास-पक्ष-अन्तौ', 'the end of the month and the end of the half month'],
      ['तयोः मध्ये', 'in the middle of those two'], ['विभागतः', 'one each'],
    ],
    meaning: 'Thirty tithis make a lunar month, which is called one day and night of the ancestors. The end of the month falls in the middle of their day, and the end of the bright half in the middle of their night.',
    computes: 'The length of a lunar month in tithis.',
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
