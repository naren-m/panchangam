// The sky somebody was born under (#246): which moment and place to show, and where the Moon was that day.
import type { SavedPerson } from '../../services/birthdayStorage';
import { instantsAt, startOfDay } from '../../utils/placeTime';
import { NAKSHATRAS, RASHIS, dateAt, mod, momentAt, type Place, type SkyMoment } from './skyMath';

const HALF_DAY_MS = 43_200_000;

export interface BirthSky {
  person: SavedPerson;
  place: Place;
  /** The birth moment. Two when the clocks went back over that time; none when it is missing or was skipped. */
  moments: number[];
  /** From midnight to midnight at the birth place. */
  day: { start: number; end: number };
}

export function birthSky(person: SavedPerson): BirthSky {
  const { birthDate, birthTime, place: { name, latitude, longitude, timezone } } = person;
  const start = startOfDay(timezone, birthDate);
  return {
    person,
    place: { name: name.split(',')[0], label: name, latitude, longitude, timezone, personal: true },
    moments: birthTime ? instantsAt(timezone, birthDate, birthTime) : [],
    day: { start, end: startOfDay(timezone, dateAt(timezone, start + HALF_DAY_MS, 1)) },
  };
}

/** Where the time slider starts. With no birth moment this only says which day to load. */
export const birthBase = ({ moments, day }: BirthSky, second = false) =>
  moments[second ? 1 : 0] ?? day.start + HALF_DAY_MS;

export interface Stay {
  name: string;
  from: number;
  to: number;
}

const sidereal = ({ moon, ayanamsa }: SkyMoment) => mod(moon - ayanamsa, 360);

/** The equal parts of the circle that the Moon was in from `start` to `end`, and when it moved on. */
function stays(moments: SkyMoment[], names: string[]): Stay[] {
  const width = 360 / names.length;
  const part = (m: SkyMoment) => Math.floor(sidereal(m) / width);
  const found: Stay[] = [{ name: names[part(moments[0])], from: moments[0].ms, to: moments[moments.length - 1].ms }];
  for (let i = 1; i < moments.length; i++) {
    const a = moments[i - 1], b = moments[i];
    if (part(a) === part(b)) continue;
    const share = (width - sidereal(a) % width) / mod(sidereal(b) - sidereal(a), 360);
    const change = a.ms + share * (b.ms - a.ms);
    found[found.length - 1].to = change;
    found.push({ name: names[part(b)], from: change, to: moments[moments.length - 1].ms });
  }
  return found;
}

/** The nakshatras and rashis the Moon was in on that day; null while the day is not loaded. */
export function moonDay(moments: SkyMoment[], { start, end }: BirthSky['day']) {
  const first = momentAt(moments, start), last = momentAt(moments, end);
  if (!first || !last) return null;
  const all = [first, ...moments.filter(({ ms }) => ms > start && ms < end), last];
  return { nakshatras: stays(all, NAKSHATRAS), rashis: stays(all, RASHIS) };
}
