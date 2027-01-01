// What tradition asks of each part of the day and of each month, for the sky window's Day and Month tabs.
// The verses are in ashtangaHridaya.json. The observances are common custom and still need a source (#301).
import text from './ashtangaHridaya.json';

export interface OldVerse {
  /** Chapter, verse and half-line in the Sutrasthana. */
  verse: string;
  deva: string;
  /** Ours, and not checked yet by a Sanskrit reader. */
  meaning: string;
  /** Names a medicine, a treatment, meat or alcohol: shown with all the verses, not among the first lines. */
  treatment?: boolean;
}

export const ASHTANGA = text as {
  source: { text: string; edition: string; licence: string; url: string; changes: string };
  day: Record<string, OldVerse[]>;
  seasons: Record<string, OldVerse[]>;
  seasonRule: OldVerse[];
  rituSandhi: OldVerse[];
  namedMonths: OldVerse;
};

/** One stretch of the panchangam day, by how many of its 30 muhurtas are over when it starts and ends. */
export interface DayPart {
  name: string;
  when: string;
  from: number;
  to: number;
  duty: string;
  /** The verse shown under the list while this part runs. */
  verse: string;
}

/** Duties: Hindu Dharma, Kanchi Kamakoti Peetham, part 19, chapter 10. */
export const DUTIES_SOURCE = 'https://kamakoti.org/hindudharma/part19/chap10.htm';
export const DAY_PARTS: readonly DayPart[] = [
  { name: 'Pratah', when: 'morning', from: 0, to: 3, duty: 'Morning sandhya, japa, homa', verse: '2.10ab' },
  { name: 'Sangava', when: 'mid-morning', from: 3, to: 6, duty: 'Study, and gather flowers for puja', verse: '2.20cd' },
  { name: 'Madhyahna', when: 'midday', from: 6, to: 9, duty: 'Tarpana, puja, feed guests, then eat', verse: '2.19ab' },
  { name: 'Aparahna', when: 'afternoon', from: 9, to: 12, duty: 'The time for shraddha', verse: '2.24ab' },
  { name: 'Sayahna', when: 'late day', from: 12, to: 15, duty: 'Finish work, get ready for sandhya', verse: '2.26ab' },
  { name: 'Pradosha', when: 'nightfall', from: 15, to: 18, duty: 'Evening sandhya, homa, light the lamp', verse: '2.42cd' },
  { name: 'Ratri', when: 'night', from: 18, to: 28, duty: 'Rest', verse: '2.47ab' },
  { name: 'Brahma Muhurta', when: 'before dawn', from: 28, to: 29, duty: 'Wake, remember God, study', verse: '2.1ab' },
  { name: 'Usha', when: 'dawn', from: 29, to: 30, duty: 'Bathe and begin morning sandhya', verse: '2.3cd' },
];

/** The Sun's twelve names, by lunar month from Chaitra, with the verse of Bhagavata Purana 12.11 for each. */
export const ADITYAS: readonly { name: string; verse: number }[] = [
  { name: 'Dhata', verse: 33 }, { name: 'Aryama', verse: 34 }, { name: 'Mitra', verse: 35 }, { name: 'Varuna', verse: 36 },
  { name: 'Indra', verse: 37 }, { name: 'Vivasvan', verse: 38 }, { name: 'Tvashta', verse: 43 }, { name: 'Vishnu', verse: 44 },
  { name: 'Amshu', verse: 41 }, { name: 'Bhaga', verse: 42 }, { name: 'Pusha', verse: 39 }, { name: 'Parjanya', verse: 40 },
];
export const ADITYAS_SOURCE = 'https://vedabase.net/sb/12/11/index.htm';

/** By two lunar months from Chaitra, as Ashtanga Hridayam, Sutrasthana 3.1 counts them. */
export const SEASONS: readonly { name: string; means: string }[] = [
  { name: 'Vasanta', means: 'spring' }, { name: 'Grishma', means: 'summer' }, { name: 'Varsha', means: 'rains' },
  { name: 'Sharad', means: 'autumn' }, { name: 'Hemanta', means: 'early winter' }, { name: 'Shishira', means: 'late winter' },
];

/** By lunar month from Chaitra, each month counted from new Moon to new Moon. */
export const OBSERVANCES: readonly (readonly string[])[] = [
  ['Ugadi, the new year, on the 1st', 'Rama Navami on the 9th'],
  ['Akshaya Tritiya on the 3rd', 'Vaishakha snana, bathing at dawn'],
  ['Ganga Dussehra on the 10th', 'Vata Savitri vrata'],
  ['Shayani Ekadashi on the 11th', 'Guru Purnima on the full Moon'],
  ['Varalakshmi vrata on a Friday', 'Upakarma and Raksha Bandhan near the full Moon', 'Krishna Janmashtami on the 8th of the dark half'],
  ['Ganesha Chaturthi on the 4th', 'Pitru Paksha through the dark half'],
  ['Navaratri, then Vijaya Dashami on the 10th', 'Deepavali at the new Moon'],
  ['Lighting lamps each evening', 'Tulasi Vivaha on the 12th'],
  ['Gita Jayanti on the 11th', 'Dhanurmasa dawn puja, while the Sun is in Dhanu'],
  ['Makara Sankranti often falls here', 'Pushya Purnima bathing'],
  ['Ratha Saptami on the 7th, for Surya', 'Maha Shivaratri on the 14th of the dark half'],
  ['Holi on the full Moon'],
];
export const EXTRA_MONTH = ['An extra month. Most festivals wait for the regular month.'];
