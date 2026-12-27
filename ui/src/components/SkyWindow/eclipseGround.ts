// The eclipse from the ground, ported from docs/prototypes/eclipse/index.html: where to stand and
// when, and how the Sun and Moon look from there. The times, the places and the positions come from
// /api/v1/eclipses and /api/v1/sky-view.
import type { ComingEclipse, LocalEclipse } from '../../services/eclipseApi';
import { covered, type Seen } from './eclipseMath';
import { PLACES, R, clamp, type Place } from './skyMath';

/** Radii in AU. */
const SUN_RADIUS = .00465047;
const MOON_RADIUS = 1.16138e-5;

/** Degrees the Sun's radius is drawn at, on the ground. */
export const SUN_DRAWN = 6.2;

/** The Sun and Moon beside each other, in degrees. */
export function sunAndMoon(sun: Seen, moon: Seen) {
  const apart = 2 * Math.asin(Math.min(1, sun.at.distanceTo(moon.at) / 2)) / R;
  const sunRadius = Math.asin(SUN_RADIUS / sun.distance) / R, moonRadius = Math.asin(MOON_RADIUS / moon.distance) / R;
  return {
    apart, sunRadius, moonRadius,
    /** The part of the Sun that the Moon covers, 0 to 1. */
    covered: covered(apart, sunRadius, moonRadius),
    /** 1 while no Sun is left, with a quick change at the edge. */
    total: clamp((moonRadius - sunRadius - apart) / .004 + .5, 0, 1),
  };
}

/**
 * How far apart the two are drawn. Near each other the gap grows as much as the
 * discs do, so that the Moon covers the right part; far away it is the real one.
 * The bend is 1.6 and not the prototype's 1.4, which showed up to 2.2 points too much covered.
 */
const BEND = 1.6;
export function drawnApart(apart: number, sunRadius: number): number {
  return Math.min(apart + (SUN_DRAWN / sunRadius - 1) * BEND * Math.tanh(apart / BEND) * Math.exp(-((apart / 22) ** 2)), 175);
}

/** Time zones of the API's cities that are not in the app's own list of places. The API does not send them. */
const ZONES: Record<string, string> = {
  Santiago: 'America/Santiago',
  'Buenos Aires': 'America/Argentina/Buenos_Aires',
  Cayenne: 'America/Cayenne',
  Madrid: 'Europe/Madrid',
  Accra: 'Africa/Accra',
  Luxor: 'Africa/Cairo',
  'Cape Town': 'Africa/Johannesburg',
  Tokyo: 'Asia/Tokyo',
};

export interface StandingPlace extends Place {
  /** Whose clock the times are in, when the place's own is not known. */
  clock?: string;
}

/**
 * The API's city as a place to stand: the app's own place when it is one, so that it can be told from home.
 * A city with no known time zone keeps the home clock, and says so.
 */
export function cityPlace({ name, latitude, longitude }: NonNullable<ComingEclipse['best_place']>, home: Place): StandingPlace {
  const known = PLACES.find(p => p.name === name && Math.abs(p.latitude - latitude) < 1 && Math.abs(p.longitude - longitude) < 1);
  if (known) return known;
  const timezone = ZONES[name];
  return { name, latitude, longitude, ...(timezone ? { timezone } : { timezone: home.timezone, clock: home.name }) };
}

/** Home when the eclipse is well seen from there, or else the API's place. `moonAltitude` is the Moon's at home, at the middle. */
export function whereToStand({ body, local, best_place: city }: ComingEclipse, home: Place, moonAltitude: number): StandingPlace | null {
  const well = local.visible && (body === 'moon' ? moonAltitude > 5 : local.fraction > .3);
  if (!well && city) return cityPlace(city, home);
  return local.visible ? home : null;
}

const MINUTE = 60_000;

/** The slider on the ground: the place's own eclipse with a little time around it. */
export function standingRange({ body, start, middle, end }: ComingEclipse, local: LocalEclipse): { middle: number; reach: number } {
  const range = (from: string, at: string, to: string, around: number) => {
    const ms = Date.parse(at);
    return { middle: ms, reach: Math.ceil(Math.max(ms - Date.parse(from), Date.parse(to) - ms) / MINUTE) + around };
  };
  if (body === 'moon') return range(start, middle, end, 40);
  return local.visible ? range(local.start!, local.middle!, local.end!, 4) : { middle: Date.parse(middle), reach: 80 };
}
