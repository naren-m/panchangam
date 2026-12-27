// "Why is it called that?" content for tithis, nakshatras, weekdays, lunar months, yogas and karanas.
//
// Word meaning, sky and story are separate fields on purpose: the page shows them under separate headings.
// Every entry starts with `reviewed: false`. Only a person who knows Sanskrit should change that.
// Text is written for a ten-year-old. Where an origin or a star match is uncertain, the text says so.

export interface NameExplanation {
  /** Display name, e.g. "Chaturthi". */
  name: string;
  /** 1. What does the word mean? */
  meaning: string;
  /** 2. What is happening in the sky? */
  sky: string;
  /** Traditional story, kept apart from the facts above. */
  story?: string;
  /** Whether the story is about the nakshatra's god or about its stars. */
  storyAbout?: 'god' | 'nakshatra';
  /** The page that backs the story, kept apart from the sources of the meaning. */
  storySource?: { label: string; url: string };
  /** Named works that back the meaning. Empty means "origin not certain". */
  sources: string[];
  /** Set to true by a person, after a check by someone who knows Sanskrit. */
  reviewed: boolean;
  /** A verse quoted from the committed text, with its meaning in our words. */
  verse?: { ref: string; sanskrit: string; gloss: string };
  fact?: string;
}

export interface NakshatraExplanation extends NameExplanation {
  number: number;
  stars: string;
  symbol: string;
  deity: string;
}

export const SOURCE_MW = 'Monier-Williams, A Sanskrit-English Dictionary';
export const SOURCE_SS = 'Surya Siddhanta (Sanskrit astronomy text)';
export const ORIGIN_NOT_CERTAIN = 'origin not certain';

// ---------- Tithis ----------

/** Tithi names in order of the 15 steps of a half-month. Position 15 is Purnima (waxing) or Amavasya (waning). */
export const TITHI_KEYS = [
  'pratipada', 'dwitiya', 'tritiya', 'chaturthi', 'panchami',
  'shashthi', 'saptami', 'ashtami', 'navami', 'dashami',
  'ekadashi', 'dwadashi', 'trayodashi', 'chaturdashi', 'purnima',
] as const;
export type TithiKey = (typeof TITHI_KEYS)[number] | 'amavasya';

const TITHI_SKY =
  'A tithi lasts while the Moon pulls 12° further ahead of the Sun, as we see them from Earth. ' +
  'There are 30 tithis in a lunar month: 15 while the Moon grows and 15 while it shrinks.';

const tithi = (name: string, meaning: string, sky: string, story?: string): NameExplanation => ({
  name, meaning, sky, story, sources: [SOURCE_MW, SOURCE_SS], reviewed: false,
});

export const TITHI_EXPLANATIONS: Record<TithiKey, NameExplanation> = {
  pratipada: tithi('Pratipada',
    'The first one: the first step after the new moon or the full moon. The word comes from "prati" (towards) and "pad" (step); the exact link to "first" is explained in different ways.',
    `${TITHI_SKY} Pratipada is the first step: the Moon has just started to move away from the Sun, or from the full moon.`),
  dwitiya: tithi('Dwitiya',
    'The second one. "Dwi" means two. You will also see it spelled Dvitiya or Dvithiya.',
    `${TITHI_SKY} Dwitiya is the second step of the half-month.`),
  tritiya: tithi('Tritiya',
    'The third one. "Tri" means three.',
    `${TITHI_SKY} Tritiya is the third step of the half-month.`),
  chaturthi: tithi('Chaturthi',
    'The fourth one. "Chatur" means four.',
    `${TITHI_SKY} Chaturthi is the fourth step of the half-month.`),
  panchami: tithi('Panchami',
    'The fifth one. "Pancha" means five.',
    `${TITHI_SKY} Panchami is the fifth step of the half-month.`),
  shashthi: tithi('Shashthi',
    'The sixth one. "Shash" means six.',
    `${TITHI_SKY} Shashthi is the sixth step of the half-month.`),
  saptami: tithi('Saptami',
    'The seventh one. "Sapta" means seven.',
    `${TITHI_SKY} Saptami is the seventh step of the half-month.`),
  ashtami: tithi('Ashtami',
    'The eighth one. "Ashta" means eight.',
    `${TITHI_SKY} Ashtami is the eighth step. The Moon looks like a half circle.`),
  navami: tithi('Navami',
    'The ninth one. "Nava" means nine here. (The same word also means "new", but the number is meant in a tithi name.)',
    `${TITHI_SKY} Navami is the ninth step of the half-month.`),
  dashami: tithi('Dashami',
    'The tenth one. "Dasha" means ten.',
    `${TITHI_SKY} Dashami is the tenth step of the half-month.`),
  ekadashi: tithi('Ekadashi',
    'The eleventh one. "Eka" means one and "dasha" means ten, so one-and-ten.',
    `${TITHI_SKY} Ekadashi is the eleventh step of the half-month.`),
  dwadashi: tithi('Dwadashi',
    'The twelfth one. "Dwa" means two, so two-and-ten.',
    `${TITHI_SKY} Dwadashi is the twelfth step of the half-month.`),
  trayodashi: tithi('Trayodashi',
    'The thirteenth one. "Trayas" means three, so three-and-ten.',
    `${TITHI_SKY} Trayodashi is the thirteenth step of the half-month.`),
  chaturdashi: tithi('Chaturdashi',
    'The fourteenth one. "Chatur" means four, so four-and-ten.',
    `${TITHI_SKY} Chaturdashi is the fourteenth step. The Moon is almost full, or almost gone.`),
  purnima: tithi('Purnima',
    'The full one. "Purna" means full or complete. You will also see it spelled Pournima or Poornima.',
    `${TITHI_SKY} Purnima ends the growing half: the Moon is about 180° ahead of the Sun, on the opposite side of the sky from it. We see the whole bright face.`),
  amavasya: tithi('Amavasya',
    'Most books explain it as "ama" (together) and "vasya" (living): the day the Moon and Sun "live together". Some scholars suggest other roots, so this is not fully settled.',
    `${TITHI_SKY} Amavasya ends the shrinking half: the Moon has come back round to the Sun's side of the sky, so its lit side faces away from us. This is the new moon.`),
};

// ---------- Paksha ----------

const paksha = (name: string, meaning: string, sky: string): NameExplanation => ({
  name, meaning, sky, sources: [], reviewed: false,
});

/** The two halves of the lunar month, and the words in their names. Wording from the sky window prototype (#204). */
export const PAKSHA_EXPLANATIONS: NameExplanation[] = [
  paksha('Shukla', 'White, bright.', 'The lit part of the Moon grows each night.'),
  paksha('Krishna', 'Black, dark.', 'The dark part of the Moon grows each night.'),
  paksha('Paksha', 'A side, or a wing.', 'The month has two: one going toward the bright full Moon, one going toward the dark new Moon.'),
  paksha('Shukla Paksha', 'Shukla is white, bright. Paksha is a side, or a wing.', 'In this half of the month the Moon goes toward full.'),
  paksha('Krishna Paksha', 'Krishna is black, dark. Paksha is a side, or a wing.', 'In this half of the month the Moon goes toward new.'),
];

// ---------- Weekdays ----------

export const VARA_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
export type VaraKey = (typeof VARA_KEYS)[number];

const vara = (name: string, meaning: string, body: string): NameExplanation => ({
  name,
  meaning: `${meaning} "Vara" (or "vasara") means "day".`,
  sky: `The seven days of the week are named after the seven bright things that move across the sky against the stars: the Sun, the Moon and five planets you can see without a telescope. ${body}`,
  sources: [SOURCE_MW],
  reviewed: false,
});

export const VARA_EXPLANATIONS: Record<VaraKey, NameExplanation> = {
  sunday: vara('Ravivara', 'Day of Ravi, a name of the Sun.', 'This day belongs to the Sun.'),
  monday: vara('Somavara', 'Day of Soma, a name of the Moon.', 'This day belongs to the Moon.'),
  tuesday: vara('Mangalavara', 'Day of Mangala, the name for the planet Mars.', 'This day belongs to Mars, the red planet.'),
  wednesday: vara('Budhavara', 'Day of Budha, the name for the planet Mercury.', 'This day belongs to Mercury, the planet closest to the Sun.'),
  thursday: vara('Guruvara', 'Day of Guru ("teacher"), a name for the planet Jupiter. Brihaspati is another name for it.', 'This day belongs to Jupiter, the biggest planet.'),
  friday: vara('Shukravara', 'Day of Shukra, the name for the planet Venus. "Shukra" means "bright".', 'This day belongs to Venus, the brightest planet in our sky.'),
  saturday: vara('Shanivara', 'Day of Shani, the name for the planet Saturn.', 'This day belongs to Saturn, the planet with the famous rings.'),
};

// ---------- Nakshatras ----------

const FULL_CIRCLE_NOTE =
  'The Moon goes once round the sky in about 27 days. Old astronomers cut that path into 27 equal parts of 13°20′, ' +
  'and gave each part the name of a star group near it. ';

const nak = (
  number: number,
  name: string,
  meaning: string,
  stars: string,
  symbol: string,
  deity: string,
  sources: string[],
  story?: Pick<NameExplanation, 'story' | 'storyAbout' | 'storySource'>,
): NakshatraExplanation => ({
  number,
  name,
  meaning,
  sky: `${FULL_CIRCLE_NOTE}${name} is part ${number} of 27.`,
  ...story,
  stars,
  symbol,
  deity,
  sources,
  reviewed: false,
});

const godStory = (story: string, label: string, url: string) =>
  ({ story, storyAbout: 'god' as const, storySource: { label, url } });
const starStory = (story: string, label: string, url: string) =>
  ({ story, storyAbout: 'nakshatra' as const, storySource: { label, url } });

const WIKISOURCE = 'https://en.wikisource.org/wiki';
const RIG = `${WIKISOURCE}/The_Hymns_of_the_Rigveda`;
const WISDOMLIB = 'https://www.wisdomlib.org/hinduism/book';
const VISHNU_PURANA = `${WISDOMLIB}/vishnu-purana-wilson/d`;
const BRIHAT_SAMHITA = `${WISDOMLIB}/brihat-samhita/d/doc229361.html`;

const MW = [SOURCE_MW];
// Only for meanings that someone has checked on that page.
const mwPage = (page: number) => [`${SOURCE_MW}, p. ${page}`];
const UNSURE = 'Traditions differ on which stars mark it, so treat this as one common choice.';

// Symbols and deities follow astronomy/nakshatra.go (NakshatraData) so the page and the API agree.
export const NAKSHATRA_EXPLANATIONS: NakshatraExplanation[] = [
  nak(1, 'Ashwini', 'Having horses ("ashva" means horse).',
    `Usually two stars in the head of Aries, Beta and Gamma Arietis. ${UNSURE}`, "Horse's Head", 'Ashwini Kumaras', mwPage(116),
    { story: 'The Ashwini Kumaras are twin horse-headed healers in old stories.', storyAbout: 'god' }),
  nak(2, 'Bharani', 'Often explained as "the bearer", one who carries. The origin is not certain.',
    `Often a small triangle of faint stars in Aries, around 35, 39 and 41 Arietis. ${UNSURE}`, 'Womb (yoni)', 'Yama', [],
    godStory("A boy named Nachiketas waited three nights at Yama's house with nothing to eat. When Yama came home, he offered the boy three wishes.",
      'Katha Upanishad 1.1.9, Sacred Books of the East 15', `${WIKISOURCE}/Sacred_Books_of_the_East/Volume_15/Katha-upanishad`)),
  nak(3, 'Krittika', 'The origin of this word is not certain. It is also the old name for a group of stars.',
    `Usually the Pleiades, a tight cluster of stars in Taurus. ${UNSURE}`, 'Razor/Knife', 'Agni', [],
    { story: 'In one traditional story, the six Krittikas are the foster mothers of the war god Kartikeya.', storyAbout: 'nakshatra' }),
  nak(4, 'Rohini', 'The growing or rising one (from "ruh", to grow). It is also read as "the red one", from the related word "rohita" (red).',
    `Usually Aldebaran, the bright orange-red star in Taurus. ${UNSURE}`, 'Cart/Chariot', 'Brahma', mwPage(890),
    { story: 'In a well-known story the Moon is married to the 27 nakshatras, and loves Rohini most.', storyAbout: 'nakshatra' }),
  nak(5, 'Mrigashira', 'Deer\'s head ("mriga" is deer, "shiras" is head).',
    `Usually a small group of faint stars in the head of Orion, such as Lambda Orionis. ${UNSURE}`, "Deer's Head", 'Soma', mwPage(828),
    godStory('Soma is the Moon. An old book says the Moon rides a three-wheeled chariot past the star groups, pulled by ten horses as white as jasmine.',
      'Vishnu Purana 2.12, Wilson', `${VISHNU_PURANA}/doc115972.html`)),
  nak(6, 'Ardra', 'Wet or moist.',
    `Usually Betelgeuse, the red star at Orion's shoulder. ${UNSURE}`, 'Teardrop/Diamond', 'Rudra', mwPage(152),
    godStory('A newly made boy ran about crying and asked Brahma for a name. Brahma called him Rudra and told him to stop his tears.',
      'Vishnu Purana 1.8, Wilson', `${VISHNU_PURANA}/doc115943.html`)),
  nak(7, 'Punarvasu', 'Good things returning again ("punar" is again, "vasu" is good or wealth).',
    `Usually Castor and Pollux, the twin bright stars of Gemini. ${UNSURE}`, 'Bow and Quiver', 'Aditi', mwPage(634),
    godStory('A very old hymn calls Aditi the Mother. It says she is the sky, the air between, and everything that has been or will be born.',
      'Rig Veda 1.89.10, Griffith', `${RIG}/Book_1/Hymn_89`)),
  nak(8, 'Pushya', 'Nourishing, the one that feeds and helps things grow.',
    `Usually stars in Cancer, such as Delta Cancri. ${UNSURE}`, "Cow's Udder", 'Brihaspati', mwPage(640),
    godStory('Brihaspati is also the planet Jupiter. He rides a golden chariot with eight pale horses and takes a year to cross each sign of the zodiac.',
      'Vishnu Purana 2.12, Wilson', `${VISHNU_PURANA}/doc115972.html`)),
  nak(9, 'Ashlesha', 'Embracing or clinging.',
    `Usually a curl of stars in Hydra, the water snake. ${UNSURE}`, 'Serpent', 'Nagas', mwPage(159),
    godStory('Shesha is a giant serpent with a thousand heads who holds up the world. The wise man Garga learned astronomy from him.',
      'Vishnu Purana 2.5, Wilson', `${VISHNU_PURANA}/doc115965.html`)),
  nak(10, 'Magha', 'The origin of this word is not certain. It is often linked to ideas of "great" or "gift".',
    `Usually Regulus, the bright star in the heart of Leo. ${UNSURE}`, 'Throne', 'Pitrs (Ancestors)', [],
    godStory('The Pitris are the ancestors. An old hymn says they decorated the night sky with stars, like a dark horse dressed in pearls.',
      'Rig Veda 10.68.11, Griffith', `${RIG}/Book_10/Hymn_68`)),
  nak(11, 'Purva Phalguni', '"Purva" means earlier. Phalguni is the name of a pair of nakshatras. What Phalguni itself means is not certain.',
    `Usually stars in the back of Leo, such as Delta Leonis. ${UNSURE}`, 'Front Legs of Bed', 'Bhaga', MW,
    godStory('Bhaga is a giver of good things. A morning hymn says everyone asks him for a share, from poor people to the king.',
      'Rig Veda 7.41.2, Griffith', `${RIG}/Book_7/Hymn_41`)),
  nak(12, 'Uttara Phalguni', '"Uttara" means later. It is the second of the Phalguni pair. What Phalguni itself means is not certain.',
    `Usually Denebola, the star at the tail of Leo. ${UNSURE}`, 'Back Legs of Bed', 'Aryaman', MW,
    starStory('The hero Arjuna had ten names. One was Phalguna, because he was born in the Himalaya while the stars of Uttara Phalguni were rising.',
      'Mahabharata, Virata Parva 44, Ganguli', `${WISDOMLIB}/the-mahabharata-mohan/d/doc116961.html`)),
  nak(13, 'Hasta', 'Hand. The word names the hand, and the five stars are pictured as its fingers.',
    `Usually five stars in Corvus, the crow, that look a bit like fingers. ${UNSURE}`, 'Hand', 'Savitar', MW,
    godStory('Hasta means "hand", and its god Savitr has golden hands. He travels between earth and sky in a golden chariot.',
      'Rig Veda 1.35, Griffith', `${RIG}/Book_1/Hymn_35`)),
  nak(14, 'Chitra', 'Bright, shining, or wonderful.',
    `Usually Spica, the bright blue-white star in Virgo. ${UNSURE}`, 'Bright Jewel', 'Tvashtar', MW,
    godStory('Tvashtar was the craftsman of the gods. An old hymn says he made the thunderbolt that Indra carries.',
      'Rig Veda 1.32.2, Griffith', `${RIG}/Book_1/Hymn_32`)),
  nak(15, 'Swati', 'The origin of this word is not certain. Some explain it as a young plant shoot swaying in the wind.',
    `Usually Arcturus, the bright orange star in Bootes. ${UNSURE}`, 'Young Shoot of Plant', 'Vayu', [],
    godStory('Vayu is the wind. An old hymn says he never stops to rest, and you can hear his voice but never see his shape.',
      'Rig Veda 10.168.3-4, Griffith', `${RIG}/Book_10/Hymn_168`)),
  nak(16, 'Vishakha', 'Forked or branching ("vi" is apart, "shakha" is branch).',
    `Usually the bright stars of Libra, around Alpha and Beta Librae. ${UNSURE}`, 'Triumphal Arch', 'Indra-Agni', MW,
    godStory('Vishakha has two gods, Indra and Agni. An old hymn calls them twin brothers with the same father.',
      'Rig Veda 6.59.2, Griffith', `${RIG}/Book_6/Hymn_59`)),
  nak(17, 'Anuradha', 'Often explained as "following success" ("anu" is after, "radha" is success). The exact reading is debated.',
    `Usually stars in the head of Scorpius, such as Delta Scorpii. ${UNSURE}`, 'Lotus', 'Mitra', MW,
    godStory('Mitra watches over people with eyes that never close. An old hymn says he holds up both the earth and the sky.',
      'Rig Veda 3.59.1, Griffith', `${RIG}/Book_3/Hymn_59`)),
  nak(18, 'Jyeshtha', 'The eldest, or the most senior.',
    `Usually Antares, the red star at the heart of Scorpius. ${UNSURE}`, 'Circular Amulet', 'Indra', MW,
    godStory('A dragon had shut away all the water. Indra beat it with his thunderbolt and set seven rivers flowing.',
      'Rig Veda 1.32, Griffith', `${RIG}/Book_1/Hymn_32`)),
  nak(19, 'Mula', 'Root, like the root of a plant.',
    `Usually stars in the tail of Scorpius, such as Lambda Scorpii. ${UNSURE}`, 'Bunch of Roots', 'Nirriti', MW,
    starStory('About 1,500 years ago, the astronomer Varahamihira wrote down how many stars are in each nakshatra. In his list, Mula has eleven.',
      'Brihat Samhita 98.1-2, Iyer', BRIHAT_SAMHITA)),
  nak(20, 'Purva Ashadha', '"Purva" means earlier. "Ashadha" means unconquered.',
    `Usually stars in Sagittarius, such as Delta Sagittarii. ${UNSURE}`, 'Elephant Tusk', 'Apas', MW,
    godStory('The Apas are the Waters, who are goddesses. An old hymn says that every healing medicine lives inside them.',
      'Rig Veda 10.9.6, Griffith', `${RIG}/Book_10/Hymn_9`)),
  nak(21, 'Uttara Ashadha', '"Uttara" means later. "Ashadha" means unconquered.',
    `Usually stars in Sagittarius, such as Sigma Sagittarii. ${UNSURE}`, 'Elephant Tusk', 'Vishve Devas', MW,
    godStory('The Vishvedevas are all the gods together. An old hymn to the gods says that not one of them is small, because all of them are great.',
      'Rig Veda 8.30.1, Griffith', `${RIG}/Book_8/Hymn_30`)),
  nak(22, 'Shravana', 'Hearing, from "shru", to hear.',
    `Usually Altair and two stars beside it in Aquila, the eagle. ${UNSURE}`, 'Ear/Three Footprints', 'Vishnu', MW,
    godStory('Vishnu came to earth as Vamana, the son of Aditi. With just three steps he covered all the worlds, then gave them to Indra.',
      'Vishnu Purana 3.1, Wilson', `${VISHNU_PURANA}/doc115978.html`)),
  nak(23, 'Dhanishta', 'Often explained as "most wealthy" (from "dhana", wealth). The origin is not certain, because scholars explain it in different ways.',
    `Usually a few stars in Delphinus, the small dolphin-shaped group. ${UNSURE}`, 'Drum', 'Vasus', [],
    godStory('The Vasus are eight shining gods. Their names include fire, wind, daybreak and light.',
      'Vishnu Purana 1.15, Wilson', `${VISHNU_PURANA}/doc115951.html`)),
  nak(24, 'Shatabhisha', 'A hundred healers ("shata" is hundred, "bhishaj" is healer).',
    `Usually faint stars in Aquarius, around Lambda Aquarii. ${UNSURE}`, 'Empty Circle', 'Varuna', MW,
    starStory('An old star list by Varahamihira gives Shatabhisha one hundred stars. That is more than any other nakshatra in his list.',
      'Brihat Samhita 98.1-2, Iyer', BRIHAT_SAMHITA)),
  nak(25, 'Purva Bhadrapada', '"Purva" means earlier. "Bhadra-pada" is usually read as "lucky feet".',
    `Usually Markab and Scheat, two stars of the Great Square of Pegasus. ${UNSURE}`, 'Front Legs of Funeral Cot', 'Aja Ekapada', MW,
    godStory('Aja Ekapada is a mysterious god whose name can mean "the one-footed goat". An old hymn says he holds up the sky.',
      'Rig Veda 10.65.13, Griffith. Name: Macdonell, Vedic Mythology, section 27', `${RIG}/Book_10/Hymn_65`)),
  nak(26, 'Uttara Bhadrapada', '"Uttara" means later. "Bhadra-pada" is usually read as "lucky feet".',
    `Usually Algenib and Alpheratz, two more stars of the Great Square of Pegasus. ${UNSURE}`, 'Back Legs of Funeral Cot', 'Ahir Budhnya', MW,
    godStory('Ahirbudhnya is the Serpent of the Deep. An old hymn says he sits beneath the streams, high in the air.',
      'Rig Veda 7.34.16-17, Griffith', `${RIG}/Book_7/Hymn_34`)),
  nak(27, 'Revati', 'The origin of this word is not certain. It is often read as "wealthy".',
    `Usually Zeta Piscium, a faint star in Pisces. ${UNSURE}`, 'Fish/Pair of Fish', 'Pushan', [],
    starStory("In one story, the stars of Revati fell from the sky onto a mountain and lit up its woods. Later a wise man put them back on the Moon's path.",
      'Markandeya Purana 75, Pargiter', `${WISDOMLIB}/the-markandeya-purana/d/doc117143.html`)),
];

// ---------- Lunar months ----------

export interface MonthExplanation extends NameExplanation {
  /** Nakshatra numbers (1-27) the month is named after. */
  namedAfter: number[];
}

const MONTH_VERSE = {
  ref: 'Surya Siddhanta 14.15, second half',
  sanskrit: 'नक्षत्रनाम्ना मासास्तु ज्ञेयाः पर्वान्तयोगतः',
  gloss: 'Know the months by the name of the nakshatra they meet at the end of the fortnight.',
};

const andList = (items: string[]) => `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** `fullMoons`: share of full moons from 2000 to 2049 by nakshatra, in percent (PyEphem, Lahiri; issue #226). */
const month = (name: string, namedAfter: number[], after: string, fullMoons: [string, number][]): MonthExplanation => {
  const [[first, share], ...rest] = fullMoons;
  return {
    name,
    namedAfter,
    meaning: `Named after ${after}, the ${namedAfter.length > 1 ? 'nakshatras' : 'nakshatra'} near the Moon at this month's full moon.`,
    sky: 'The Moon is full once in each lunar month, and the month is named for where among the 27 nakshatras that happens.',
    verse: MONTH_VERSE,
    fact: `In the 50 years from 2000 to 2049, the full moon of ${name} was in ${andList(
      [`${first} ${share}% of the time`, ...rest.map(([n, p]) => `${n} ${p}%`)])} (PyEphem, Lahiri).`,
    sources: [`${SOURCE_SS}, 14.15`],
    reviewed: false,
  };
};

// Spellings follow astronomy/lunar_month.go (amantaMonthNames).
export const MONTH_EXPLANATIONS: MonthExplanation[] = [
  month('Chaitra', [14], 'Chitra', [['Chitra', 52], ['Swati', 26], ['Hasta', 22]]),
  month('Vaishakha', [16], 'Vishakha', [['Vishakha', 48], ['Anuradha', 38], ['Swati', 14]]),
  month('Jyeshtha', [18], 'Jyeshtha', [['Mula', 48], ['Jyeshtha', 46], ['Purva Ashadha', 6]]),
  month('Ashadha', [20, 21], 'Purva and Uttara Ashadha', [['Uttara Ashadha', 50], ['Purva Ashadha', 36], ['Shravana', 14]]),
  month('Shravana', [22], 'Shravana', [['Dhanishta', 48], ['Shravana', 26], ['Shatabhisha', 26]]),
  month('Bhadrapada', [25, 26], 'Purva and Uttara Bhadrapada',
    [['Purva Bhadrapada', 48], ['Uttara Bhadrapada', 36], ['Shatabhisha', 16]]),
  month('Ashwin', [1], 'Ashwini', [['Revati', 46], ['Ashwini', 46], ['Bharani', 6], ['Uttara Bhadrapada', 2]]),
  month('Kartik', [3], 'Krittika', [['Krittika', 46], ['Bharani', 38], ['Rohini', 16]]),
  month('Margashirsha', [5], 'Mrigashira', [['Mrigashira', 44], ['Ardra', 28], ['Rohini', 28]]),
  month('Pausha', [8], 'Pushya', [['Punarvasu', 43], ['Pushya', 41], ['Ardra', 16]]),
  month('Magha', [10], 'Magha', [['Ashlesha', 44], ['Magha', 42], ['Purva Phalguni', 8], ['Pushya', 6]]),
  month('Phalguna', [11, 12], 'Purva and Uttara Phalguni', [['Uttara Phalguni', 48], ['Purva Phalguni', 36], ['Hasta', 16]]),
];

// ---------- Yogas ----------

export interface NumberedExplanation extends NameExplanation {
  number: number;
}

const means = (words: string) => `It means "${words}".`;

// Spellings follow astronomy/yoga.go. No dictionary page was opened for these, so there are no sources.
export const YOGA_EXPLANATIONS: NumberedExplanation[] = ([
  ['Vishkambha', means('a prop or support')], ['Priti', means('affection')], ['Ayushman', means('long-lived')],
  ['Saubhagya', means('good fortune')], ['Shobhana', means('splendid')], ['Atiganda', means('a great knot')],
  ['Sukarma', means('good deeds')], ['Dhriti', means('steadiness')], ['Shula', means('a spear')],
  ['Ganda', means('a knot')], ['Vriddhi', means('growth')], ['Dhruva', means('fixed, steady')],
  ['Vyaghata', means('a blow')], ['Harshana', means('thrilling')], ['Vajra', means('thunderbolt or diamond')],
  ['Siddhi', means('success')], ['Vyatipata', means('a great fall')], ['Variyana', means('excellent')],
  ['Parigha', means('an iron bar')], ['Shiva', means('kind')], ['Siddha', means('accomplished')],
  ['Sadhya', means('can be done')], ['Shubha', means('bright and good')], ['Shukla', means('white')],
  ['Brahma', 'It is named after Brahma.'], ['Indra', 'It is named after Indra.'], ['Vaidhriti', means('holding apart')],
] as const).map(([name, meaning], i) => ({
  number: i + 1,
  name,
  meaning,
  sky: 'A yoga is the longitudes of the Sun and the Moon added together, counted in steps of 13°20′. ' +
    `There are 27 (Surya Siddhanta 2.65). ${name} is number ${i + 1}.`,
  sources: [],
  reviewed: false,
}));

// ---------- Karanas ----------

const NOT_CERTAIN_MEANING = 'What this name means: origin not certain.';
const KARANA_SKY = 'A karana is half a tithi: the time the Moon takes to pull 6° further ahead of the Sun ' +
  '(Surya Siddhanta 2.69). Seven karanas repeat through the month, and four come once a month.';

const karana = (name: string, repeats: boolean, meaning = NOT_CERTAIN_MEANING): NameExplanation => ({
  name,
  meaning,
  sky: `${KARANA_SKY} ${name} is one of the ${repeats ? 'seven that repeat' : 'four that come once a month'}.`,
  sources: [],
  reviewed: false,
});

// Spellings follow astronomy/karana.go: the seven that repeat, then the four that come once.
export const KARANA_EXPLANATIONS: NameExplanation[] = [
  karana('Bava', true), karana('Balava', true), karana('Kaulava', true), karana('Taitila', true),
  karana('Gara', true), karana('Vanija', true, means('a merchant')), karana('Vishti', true),
  karana('Shakuni', false, means('a bird')), karana('Chatushpada', false, means('four-footed')),
  karana('Naga', false, means('a snake')), karana('Kintughna', false),
];

// ---------- Rashis and padas ----------

const rashi = (name: string, meaning: string): NameExplanation => ({
  name,
  meaning,
  sky: 'A rashi is one of 12 equal parts of the Moon\'s path, 30° each.',
  sources: [],
  reviewed: false,
});

/** In order from 0° of the sidereal circle. */
export const RASHI_EXPLANATIONS: NameExplanation[] = [
  rashi('Mesha', 'A ram.'), rashi('Vrishabha', 'A bull.'), rashi('Mithuna', 'A pair.'), rashi('Karka', 'A crab.'),
  rashi('Simha', 'A lion.'), rashi('Kanya', 'A girl.'), rashi('Tula', 'Scales.'), rashi('Vrischika', 'A scorpion.'),
  rashi('Dhanu', 'A bow.'), rashi('Makara', 'A sea creature.'), rashi('Kumbha', 'A water pot.'), rashi('Meena', 'A fish.'),
];

export const PADA_EXPLANATION: NameExplanation = {
  name: 'Pada',
  meaning: 'A quarter.',
  sky: 'Each nakshatra is cut into four equal padas of 3°20′. The Moon crosses one in about six hours.',
  sources: [],
  reviewed: false,
};
