// The panel's words and numbers, ported from docs/prototypes/204-sky-window/index.html.
import { PADA_EXPLANATION, PAKSHA_EXPLANATIONS } from '../../data/nameExplanations';
import { RASHI_TABLE } from '../../data/rashis';
import type { PanchangamData } from '../../types/panchangam';
import { intervalsFor, type LimbKind } from '../../utils/limbs';
import { lookupNakshatra, lookupVara } from '../../utils/nameLookup';
import { buildClock } from '../../utils/placeTime';
import { R, dateAt, mod, moonFromSun, nakshatraIndex, padaOf, type SkyMoment } from './skyMath';

const TITHI = 'Pratipada,Dvitiya,Tritiya,Chaturthi,Panchami,Shashthi,Saptami,Ashtami,Navami,Dashami,Ekadashi,Dvadashi,Trayodashi,Chaturdashi'.split(',');
const NUM = 'first,second,third,fourth,fifth,sixth,seventh,eighth,ninth,tenth,eleventh,twelfth,thirteenth,fourteenth'.split(',');
const VARA = 'Ravivara,Somavara,Mangalavara,Budhavara,Guruvara,Shukravara,Shanivara'.split(',');

/** `i` is 0 to 29, counted from the new Moon. */
export const tithiName = (i: number) => i === 14 ? 'Shukla Paksha Purnima' : i === 29 ? 'Krishna Paksha Amavasya'
  : (i < 15 ? 'Shukla Paksha ' : 'Krishna Paksha ') + TITHI[i % 15];

const ordinal = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

/** The plain line under the tithi name. */
export const tithiWhy = (i: number) =>
  i === 14 ? 'The Moon has grown all the way to full. This is the 15th and last tithi of Shukla Paksha.'
  : i === 29 ? 'The Moon has shrunk all the way to new. This is the 15th and last tithi of Krishna Paksha.'
  : i < 15 ? `The Moon is growing toward full, and this is the ${ordinal(i + 1)} tithi on the way.`
  : `The Moon is shrinking toward new, and this is the ${ordinal(i - 14)} tithi on the way.`;

/** The note for the words that only a birth sky explains: a weekday and "Pada". */
function birthWordMeaning(word: string): string {
  const vara = lookupVara(word);
  const entry = vara ? { ...vara.entry, sky: 'In the panchangam a day runs from sunrise to sunrise.' }
    : word === PADA_EXPLANATION.name ? PADA_EXPLANATION : undefined;
  return entry ? `${entry.meaning} ${entry.sky}${entry.reviewed ? '' : ' Meaning not checked yet by a Sanskrit reader.'}` : '';
}

/** The note shown for a paksha, tithi, nakshatra or rashi name. */
export function wordMeaning(word: string): string {
  const paksha = PAKSHA_EXPLANATIONS.find(entry => entry.name === word);
  if (paksha) return `${paksha.meaning} ${paksha.sky}`;
  if (word === 'Rahu') return 'The point where the Moon crosses the Sun\'s path going north. In the old story, Rahu is the head that swallows the Sun and the Moon.';
  if (word === 'Ketu') return 'The point where the Moon crosses the Sun\'s path going south, always opposite Rahu. In the old story, Ketu is the tail.';
  if (word === 'Purnima') return 'Full. The Moon is opposite the Sun, so we see all of its lit side.';
  if (word === 'Amavasya') return 'Dwelling together. The Sun and Moon are in the same direction, so the lit side faces away from us.';
  const rashi = RASHI_TABLE.find(entry => entry.name === word);
  if (rashi) return `${rashi.meaning}. Its constellation is ${rashi.constellation}.`;
  const i = TITHI.indexOf(word);
  if (i >= 0) return `The ${NUM[i]}. It is tithi number ${i + 1} of its paksha.`;
  const nakshatra = lookupNakshatra(word);
  if (!nakshatra) return birthWordMeaning(word);
  // the entry's own caution about the stars, said the prototype's shorter way
  const stars = nakshatra.stars.split(' Traditions differ')[0];
  return `${nakshatra.meaning} Its stars: ${stars[0].toLowerCase()}${stars.slice(1)} Traditions differ on the stars.`;
}

/** "8:41 PM", with the weekday when `at` is on another day than `now`. */
export function clockText(timeZone: string, at: number, now: number): string {
  const sameDay = dateAt(timeZone, at, 0) === dateAt(timeZone, now, 0);
  return new Intl.DateTimeFormat('en-US', {
    timeZone, hour: 'numeric', minute: '2-digit', ...(sameDay ? {} : { weekday: 'short' }),
  }).format(at);
}

/** The numbers the sums use, from the same moment as the picture. */
export function skyNumbers({ sun, moon, moonLatitude, ayanamsa }: SkyMoment) {
  const diff = moonFromSun(sun, moon);
  return {
    sun,
    moon,
    diff,
    tithi: Math.floor(diff / 12),
    sidereal: mod(moon - ayanamsa, 360),
    nakshatra: nakshatraIndex(moon, ayanamsa),
    pada: padaOf(moon, ayanamsa),
    lit: (1 - Math.cos(diff * R) * Math.cos(moonLatitude * R)) / 2,
  };
}
export type SkyNumbers = ReturnType<typeof skyNumbers>;

/**
 * The list's names and end times at `now`, from the day's panchangam, as the day view
 * has them. `day` is the sky day, sunrise to sunrise, that holds `now`.
 */
export function panelDay(day: PanchangamData, now: number) {
  const clock = buildClock(day);
  const at = (kind: LimbKind, ms: number) => intervalsFor(day, kind, clock)
    .find(i => ms >= Date.parse(i.start) && ms < Date.parse(i.end));
  const limb = (kind: LimbKind) => {
    const found = at(kind, now);
    return found && { name: found.name, number: found.number!, end: Date.parse(found.end) };
  };
  return {
    tithi: limb('tithi'),
    nakshatra: limb('nakshatra'),
    yoga: limb('yoga'),
    karana: limb('karana'),
    vara: VARA[new Date(day.date).getUTCDay()],
    sunriseTithi: at('tithi', Date.parse(day.muhurtas![0].start))?.number,
  };
}
