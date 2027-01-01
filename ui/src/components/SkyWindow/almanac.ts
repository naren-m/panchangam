// What the widget and the Month tab need and the API does not send: when the lagna ends, the lunar
// month's own start and end, the year's name, and the Sun's next change of rashi. Tested against the
// app's engine in almanac.test.ts. The Sun and the Moon are the main terms of Meeus, Astronomical
// Algorithms, chapters 25 and 47: good to about a minute of time for the Sun's and the Moon's meetings.
import type { LunarMonth } from '../../types/panchangam';
import { R, dateAt, mod, type Place, type SkyMoment } from './skyMath';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const J2000 = Date.parse('2000-01-01T12:00:00Z');
/** The obliquity and the ayanamsa are the engine's own: services/skyview and astronomy/sidereal.go. */
const OBLIQUITY = 23.43929111;
/** How far the Moon moves from the Sun in a day, on average, in degrees. */
const MOON_GAIN = 360 / 29.530588;
/** How far the Earth turns in a day, in degrees. */
const TURN = 360.98564736629;

const sin = (degrees: number) => Math.sin(degrees * R);
const cos = (degrees: number) => Math.cos(degrees * R);
/** An angle from -180 to 180. */
const signed = (degrees: number) => mod(degrees + 180, 360) - 180;
/** Centuries since J2000; 70 s is how far clocks are behind the time that the formulas use. */
const centuries = (ms: number) => (ms - J2000 + 70_000) / DAY / 36525;
const nutation = (T: number) => -.00478 * sin(125.04 - 1934.136 * T);

/** The Sun's tropical longitude, degrees. */
export function sunLongitude(ms: number): number {
  const T = centuries(ms), M = 357.52911 + 35999.05029 * T;
  return mod(280.46646 + 36000.76983 * T + .0003032 * T * T
    + (1.914602 - .004817 * T) * sin(M) + .019993 * sin(2 * M) + .000289 * sin(3 * M) - .00569 + nutation(T), 360);
}

/** Meeus, table 47.A: multiples of D, M, M' and F, and the size in millionths of a degree. */
const MOON_TERMS = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116],
  [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758],
  [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528],
  [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036], [2, 0, 2, 0, 3994],
  [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048],
];

/** The Moon's tropical longitude, degrees. */
export function moonLongitude(ms: number): number {
  const T = centuries(ms);
  const L = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
  const m = 134.9633964 + 477198.8675055 * T + .0087414 * T * T, F = 93.272095 + 483202.0175233 * T;
  const sum = MOON_TERMS.reduce(
    (total, [d, a, b, f, size]) => total + size * (1 - .002516 * T) ** Math.abs(a) * sin(d * D + a * M + b * m + f * F),
    3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F),
  );
  return mod(L + sum / 1e6 + nutation(T), 360);
}

const ayanamsaAt = (ms: number) => 23.852778 + (ms - J2000) / DAY / 365.25 * .013969;
const siderealSun = (ms: number) => mod(sunLongitude(ms) - ayanamsaAt(ms), 360);

/** How high the Sun's centre is at a place, in degrees. */
export function sunAltitude({ latitude, longitude }: Place, ms: number): number {
  const sun = sunLongitude(ms);
  const ascension = Math.atan2(cos(OBLIQUITY) * sin(sun), cos(sun)) / R;
  const declination = Math.asin(sin(OBLIQUITY) * sin(sun)) / R;
  const west = 280.46061837 + TURN * (ms - J2000) / DAY + longitude - ascension;
  return Math.asin(sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(west)) / R;
}

/**
 * The rashi that is rising, 0 to 11, and when the next one starts to rise. The formula and the Earth's
 * turn are the engine's. Undefined inside the polar circles, where the engine has no lagna either.
 */
export function lagnaAt({ latitude, longitude }: Place, { ms, gast, ayanamsa }: SkyMoment) {
  if (Math.abs(latitude) >= 90 - OBLIQUITY) return undefined;
  const rashi = (at: number) => {
    const sidereal = gast + longitude + TURN * (at - ms) / DAY;
    const rising = Math.atan2(cos(sidereal), -(sin(sidereal) * cos(OBLIQUITY) + Math.tan(latitude * R) * sin(OBLIQUITY))) / R;
    return Math.floor(mod(rising - ayanamsa, 360) / 30);
  };
  const now = rashi(ms);
  let before = ms, after = ms;
  while (rashi(after) === now) {
    before = after;
    after += 60_000;
  }
  while (after - before > 500) {
    const middle = (before + after) / 2;
    if (rashi(middle) === now) before = middle;
    else after = middle;
  }
  return { rashi: now, end: after };
}

/** The new Moon nearest to a guess that is within a few days of it. */
function newMoonNear(guess: number): number {
  let ms = guess;
  for (let i = 0; i < 8; i++) ms -= signed(moonLongitude(ms) - sunLongitude(ms)) / MOON_GAIN * DAY;
  return ms;
}

/** The months as the engine spells them, from Chaitra. Each starts after Amavasya. */
export const MASAS = 'Chaitra,Vaishakha,Jyeshtha,Ashadha,Shravana,Bhadrapada,Ashwin,Kartik,Margashirsha,Pausha,Magha,Phalguna'.split(',');

export interface Masa {
  /** 0 is Chaitra. */
  index: number;
  /** An extra month: the Sun stays in one rashi from its new Moon to the next. */
  adhika: boolean;
  /** The new Moons that it runs between. */
  start: number;
  end: number;
}

export const masaName = ({ index, adhika }: Pick<Masa, 'index' | 'adhika'>) => (adhika ? 'Adhika ' : '') + MASAS[index];

/** The lunar month at a moment, counted from new Moon to new Moon. */
export function masaAt(ms: number): Masa {
  const sinceNew = (at: number) => mod(moonLongitude(at) - sunLongitude(at), 360) / MOON_GAIN * DAY;
  let start = newMoonNear(ms - sinceNew(ms));
  if (start > ms) start = newMoonNear(start - 29.53 * DAY);
  let end = newMoonNear(start + 29.53 * DAY);
  if (end <= ms) [start, end] = [end, newMoonNear(end + 29.53 * DAY)];
  const [first, second] = [start, end].map(at => Math.floor(siderealSun(at) / 30));
  return { index: (first + 1) % 12, adhika: first === second, start, end };
}

/**
 * The same, with the name that the day's own data gives while that month lasts: the engine names it at
 * sunrise. `amavasyaEnd` is the day's own end of Amavasya, if it has one, so that the month changes with the tithi.
 */
export function masaOfDay(ms: number, sunrise: number, month?: LunarMonth, amavasyaEnd?: number): Masa {
  const turned = amavasyaEnd !== undefined && amavasyaEnd > sunrise && ms >= amavasyaEnd;
  // six hours are far more than these new Moons and the engine's can differ by
  const clear = amavasyaEnd === undefined ? ms : turned ? Math.max(ms, amavasyaEnd + 6 * HOUR) : Math.min(ms, amavasyaEnd - 6 * HOUR);
  const masa = masaAt(clear);
  if (turned) return { ...masa, start: amavasyaEnd };
  const index = MASAS.indexOf(month?.amanta.replace('Adhika ', '') ?? '');
  return {
    ...masa,
    ...(index >= 0 && { index, adhika: month!.amanta.startsWith('Adhika ') }),
    ...(amavasyaEnd !== undefined && { end: amavasyaEnd }),
  };
}

const YEARS = ('Prabhava,Vibhava,Shukla,Pramoda,Prajapati,Angirasa,Shrimukha,Bhava,Yuva,Dhata,Ishvara,Bahudhanya,Pramathi,Vikrama,Vrisha,'
  + 'Chitrabhanu,Svabhanu,Tarana,Parthiva,Vyaya,Sarvajit,Sarvadhari,Virodhi,Vikriti,Khara,Nandana,Vijaya,Jaya,Manmatha,Durmukha,Hevilambi,'
  + 'Vilambi,Vikari,Sharvari,Plava,Shubhakrit,Shobhakrit,Krodhi,Vishvavasu,Parabhava,Plavanga,Kilaka,Saumya,Sadharana,Virodhikrit,'
  + 'Paridhavi,Pramadi,Ananda,Rakshasa,Nala,Pingala,Kalayukta,Siddharthi,Raudra,Durmati,Dundubhi,Rudhirodgari,Raktakshi,Krodhana,Akshaya').split(',');

/** The Shaka year and its name among the sixty, as in the south. It starts at Ugadi, so an extra Chaitra is still the old year. */
export function yearAt(timeZone: string, ms: number, masa: Masa) {
  const [year, month] = dateAt(timeZone, ms, 0).split('-').map(Number);
  // from January until Ugadi
  const old = month <= 5 && (masa.index >= 8 || (masa.index === 0 && masa.adhika));
  const shaka = year - 78 - (old ? 1 : 0);
  return { shaka, name: YEARS[mod(shaka + 11, 60)] };
}

/** When the Sun next enters a rashi, and which, 0 to 11. */
export function nextSankranti(ms: number) {
  const rashi = (Math.floor(siderealSun(ms) / 30) + 1) % 12;
  let at = ms + mod(rashi * 30 - siderealSun(ms), 360) / .9856 * DAY;
  for (let i = 0; i < 6; i++) at -= signed(siderealSun(at) - rashi * 30) / .9856 * DAY;
  return { at, rashi };
}

/** The Sun's width in minutes of arc; the book's own mean value is 32′24″. */
const SUN_WIDTH = 32.4;

/** The holy time of Surya Siddhanta 14.11: the Sun's width times 60, over its daily motion, in nadis of 24 minutes, half before and half after. */
export function punyaKala(at: number): [number, number] {
  const motion = mod(sunLongitude(at + DAY / 2) - sunLongitude(at - DAY / 2), 360) * 60;
  const half = SUN_WIDTH * 60 / motion / 2 * 24 * 60_000;
  return [at - half, at + half];
}

/** The season of two lunar months that a month is in, 0 for Vasanta, and when that season ends. */
export function seasonOf(masa: Masa) {
  const index = masa.index >> 1;
  let { end } = masa;
  for (let next = masaAt(end + 2 * DAY); next.index >> 1 === index; next = masaAt(end + 2 * DAY)) ({ end } = next);
  return { index, end };
}
