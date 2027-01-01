// Directions, sky colours and time lookup for the sky window, ported from
// docs/prototypes/204-sky-window/index.html. The frame is ecliptic: y is the
// ecliptic north pole. No Sun or Moon position is computed here; they come
// from /api/v1/sky-view.
import { Quaternion, Vector3 } from 'three';
import { RASHI_TABLE } from '../../data/rashis';
import { ZLINES, ZODIAC_LINES } from '../../data/sky/zodiacLines';
import { popularLocations } from '../../services/locationData';
import type { SkySnapshot } from '../../services/skyViewApi';
import { zoneOffset } from '../../utils/placeTime';

export const R = Math.PI / 180;
export const mod = (x: number, m: number) => ((x % m) + m) % m;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export interface Place {
  /** The words for the place in the picture and the panel. */
  name: string;
  /** How the place list names it. */
  label?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  /** A birth place: its name is not sent, and nothing asked about it is kept on the device. */
  personal?: boolean;
}

/** The app's own places. The picture and the panel say the city; the list says the full name. */
export const PLACES: Place[] = popularLocations.map(({ name, latitude, longitude, timezone }) =>
  ({ name: name.split(',')[0], label: name, latitude, longitude, timezone }));

/** Two cities may share a name, and "your location" moves, so loaded skies are kept by position. */
export const placeKey = ({ latitude, longitude }: Place) => `${latitude}|${longitude}`;

/** Unit vector of an ecliptic longitude and latitude, degrees. */
export const dirE = (lon: number, lat = 0) =>
  new Vector3(Math.cos(lat * R) * Math.cos(lon * R), Math.sin(lat * R), -Math.cos(lat * R) * Math.sin(lon * R));

const EPS = 23.436;
/** Turns the equator frame into the ecliptic frame. */
export const TILT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -EPS * R);

/** A star's J2000 right ascension and declination as a direction in the sky frame of the date. */
export const starDirection = (ra: number, dec: number, ms: number) => dirE(ra, dec).applyQuaternion(TILT)
  .applyAxisAngle(new Vector3(0, 1, 0), precession(ms) * R);
/** How far the equinox has moved since J2000, degrees. */
export const precession = (ms: number) => .0139666 * (ms - 946728e6) / 31557600000;

/** The stars along one of the star lines, as directions. */
const lineStars = (line: number, ms: number) => {
  const flat = ZLINES[line];
  return Array.from({ length: flat.length / 2 }, (_, i) => starDirection(flat[2 * i], flat[2 * i + 1], ms));
};
/** The corners of the star lines of a rashi's constellation, as directions. */
export const constellationStars = (rashi: number, ms: number) => ZODIAC_LINES[rashi].flatMap(line => lineStars(line, ms));
/** Directions along the lines of a rashi's constellation, close enough together to measure from. */
export const constellationLines = (rashi: number, ms: number) => ZODIAC_LINES[rashi].flatMap(line => {
  const stars = lineStars(line, ms);
  return stars.slice(1).flatMap((star, i) => [0, .25, .5, .75, 1].map(part => stars[i].clone().lerp(star, part)));
});
/** The middle of a rashi's constellation. */
export const constellationMiddle = (rashi: number, ms: number) =>
  constellationStars(rashi, ms).reduce((sum, star) => sum.add(star), new Vector3()).normalize();

export interface Frame {
  up: Vector3;
  east: Vector3;
  north: Vector3;
}

/** Up, east and north at a place, for a Greenwich sidereal time in degrees. */
export function frameAt(place: Place, gast: number): Frame {
  const turn = TILT.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), gast * R));
  const up = dirE(place.longitude, place.latitude).applyQuaternion(turn);
  const pole = new Vector3(0, 1, 0).applyQuaternion(TILT);
  const east = pole.cross(up).normalize();
  return { up, east, north: up.clone().cross(east) };
}

/** Altitude, and azimuth from north through east, in degrees. */
export function altaz(v: Vector3, { up, east, north }: Frame) {
  return {
    alt: Math.asin(clamp(v.dot(up), -1, 1)) / R,
    az: mod(Math.atan2(v.dot(east), v.dot(north)) / R, 360),
  };
}

/** Camera heading, tilt and field of view that put a body in a stage of this size. An eclipse sits lower in it. */
export function aimAt({ alt, az }: { alt: number; az: number }, width: number, height: number, eclipse = false) {
  const narrow = width / height < 1 && width < 560;
  const gfov = clamp(alt + (narrow ? 62 : 44), narrow ? 80 : 64, 108);
  const above = eclipse ? (narrow ? 27 : 22) : narrow ? 18 : 13;
  return { yaw: az, pitch: clamp(alt + above - gfov / 2, -12, eclipse ? 55 : 40), gfov };
}

export type Rgb = [number, number, number];

const rgb = (colour: number) => [16, 8, 0].map(k => ((colour >> k) & 255) / 255) as Rgb;
const lerp3 = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The Sun is up while its centre is above this: refraction plus its radius, as in astronomy/eclipse.go. */
export const SUN_UP = -.833;

/** The orange and violet of a low Sun. */
const SUNSET_LOW = rgb(0xc2603f);
const SUNSET_TOP = rgb(0x2a2757);

/**
 * The colours of the day, from the Sun's altitude in degrees. A covered Sun dims it:
 * `light` is 1 for the open Sun and 0 for a covered one, `total` how far a total eclipse is on.
 */
export function skyColours(sunAltitude: number, light = 1, total = 0) {
  const day = smooth(-8, 4, sunAltitude) * mix(total > .5 ? 0 : .12, 1, light);
  const dusk = smooth(-18, -4, sunAltitude) * mix(.42, 1, light);
  const sunset = smooth(-9, -1, sunAltitude) * (1 - smooth(3, 14, sunAltitude));
  // the tint goes on before a covered Sun dims the sky, so an eclipse at sunset is still darker
  const low = (colour: number) => lerp3(rgb(colour), SUNSET_LOW, sunset * .85);
  const top = (colour: number) => lerp3(rgb(colour), SUNSET_TOP, sunset * .55);
  return {
    day,
    night: Math.max(1 - smooth(-14, -3, sunAltitude), total * .75),
    top: lerp3(lerp3(rgb(0x04060c), top(0x16233f), dusk), top(0x1c558f), day),
    low: lerp3(lerp3(rgb(0x0d1420), low(0x57506a), dusk), low(0x9dbfd6), day),
    glow: smooth(-12, -2, sunAltitude) * (1 - smooth(4, 16, sunAltitude)),
  };
}

export interface SkyMoment {
  ms: number;
  /** Tropical longitudes, degrees. */
  sun: number;
  moon: number;
  moonLatitude: number;
  ayanamsa: number;
  /** Sidereal longitude of Rahu, degrees. */
  rahu: number;
  /** Greenwich sidereal time, degrees. */
  gast: number;
}

export function toMoment(snapshot: SkySnapshot, longitude: number): SkyMoment {
  const body = (id: string) => snapshot.bodies.find(b => b.id === id)!.ecliptic_coords;
  // The API always sends it. SkySnapshot declares it from #232 on.
  const { local_sidereal_time: sidereal } = snapshot as SkySnapshot & { local_sidereal_time: number };
  return {
    ms: Date.parse(snapshot.timestamp),
    sun: body('sun').longitude,
    moon: body('moon').longitude,
    moonLatitude: body('moon').latitude,
    ayanamsa: snapshot.ayanamsa.degrees,
    rahu: snapshot.nodes.rahu.sidereal_longitude,
    gast: mod(sidereal - longitude, 360),
  };
}

// Snapshots of a day are minutes apart; a wider gap means a day is missing.
const MAX_GAP_MS = 2 * 3_600_000;

/** The sky at `ms`, between the two nearest moments; null when they do not cover it. */
export function momentAt(moments: SkyMoment[], ms: number): SkyMoment | null {
  const next = moments.findIndex(m => m.ms >= ms);
  if (next < 0) return null;
  const b = moments[next];
  if (b.ms === ms) return b;
  const a = moments[next - 1];
  if (!a || b.ms - a.ms > MAX_GAP_MS) return null;
  const t = (ms - a.ms) / (b.ms - a.ms);
  const angle = (x: number, y: number) => mod(x + (mod(y - x + 180, 360) - 180) * t, 360);
  return {
    ms,
    sun: angle(a.sun, b.sun),
    moon: angle(a.moon, b.moon),
    moonLatitude: mix(a.moonLatitude, b.moonLatitude, t),
    ayanamsa: mix(a.ayanamsa, b.ayanamsa, t),
    rahu: angle(a.rahu, b.rahu),
    gast: angle(a.gast, b.gast),
  };
}

export const NAKSHATRAS = 'Ashwini,Bharani,Krittika,Rohini,Mrigashira,Ardra,Punarvasu,Pushya,Ashlesha,Magha,Purva Phalguni,Uttara Phalguni,Hasta,Chitra,Swati,Vishakha,Anuradha,Jyeshtha,Mula,Purva Ashadha,Uttara Ashadha,Shravana,Dhanishta,Shatabhisha,Purva Bhadrapada,Uttara Bhadrapada,Revati'.split(',');
export const RASHIS = RASHI_TABLE.map(rashi => rashi.name);

/** Degrees the Moon is ahead of the Sun, 0 to 360. */
export const moonFromSun = (sun: number, moon: number) => mod(moon - sun, 360);
/** 0 to 29: the slice of 12° that the Moon is in, counted from the Sun. */
export const tithiSlice = (sun: number, moon: number) => Math.floor(moonFromSun(sun, moon) / 12);
/** 0 to 26, from the Moon's tropical longitude. */
export const nakshatraIndex = (moon: number, ayanamsa: number) => Math.floor(mod(moon - ayanamsa, 360) * 60 / 800);
/** 1 to 4: the quarter of its nakshatra that the Moon is in, 3°20′ each. */
export const padaOf = (moon: number, ayanamsa: number) => Math.floor(mod(moon - ayanamsa, 360) * 60 / 200) % 4 + 1;
/** 0 to 11, from the Moon's tropical longitude. */
export const rashiIndex = (moon: number, ayanamsa: number) => Math.floor(mod(moon - ayanamsa, 360) / 30);

/**
 * The moment `minutes` from `base`. With `sameClock`, whole days keep the place's
 * clock time when the clocks change in between.
 */
export function sliderTime(timeZone: string, base: number, minutes: number, sameClock: boolean): number {
  const ms = base + minutes * 60_000;
  return sameClock ? ms + zoneOffset(timeZone, base) - zoneOffset(timeZone, ms) : ms;
}

/** The zone's calendar date at `ms`, moved by whole days, as YYYY-MM-DD. */
export function dateAt(timeZone: string, ms: number, shift: number): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
  return new Date(Date.parse(day) + shift * 86_400_000).toISOString().slice(0, 10);
}

// Where each name in the picture goes, so that names cover neither each other nor what is kept clear.

/** Left, top, right and bottom, in pixels. */
export type Box = [number, number, number, number];

export interface Label {
  width: number;
  height: number;
  /** The centres to try, the best first. */
  at: [number, number][];
  /** Whether a centre is one to use only when no other has room. */
  avoid?: (x: number, y: number) => boolean;
  /** Leaves the name out instead of writing it at a place to avoid. */
  strict?: boolean;
  /** A lower rank is placed first, so a higher one gives way when there is no room. */
  rank: number;
}

/** The left and top of each label, in the order given; null where there is no room. */
export function placeLabels(
  labels: Label[], keepClear: Box[], width: number, height: number,
): ({ left: number; top: number } | null)[] {
  const taken = [...keepClear];
  const placed: ({ left: number; top: number } | null)[] = labels.map(() => null);
  for (const i of labels.map((_, n) => n).sort((a, b) => labels[a].rank - labels[b].rank)) {
    const label = labels[i];
    let spare: { left: number; top: number } | null = null;
    for (const [x, y] of label.at) {
      if (x < -20 || x > width + 20 || y < 0 || y > height) continue;
      const left = clamp(x - label.width / 2, 4, width - label.width - 4);
      const top = clamp(y - label.height / 2, 4, height - label.height - 4);
      const right = left + label.width, bottom = top + label.height;
      if (taken.some(b => left < b[2] && right > b[0] && top < b[3] && bottom > b[1])) continue;
      spare ??= { left, top };
      if (label.avoid?.(left + label.width / 2, top + label.height / 2)) continue;
      placed[i] = { left, top };
      break;
    }
    if (!label.strict) placed[i] ??= spare;
    const spot = placed[i];
    if (spot) taken.push([spot.left - 3, spot.top - 1, spot.left + label.width + 3, spot.top + label.height + 1]);
  }
  return placed;
}

/** Something in the picture that a tap can open: a verse, or a word's meaning. */
export interface Hit {
  x: number;
  y: number;
  verse?: 'you' | 'tithi' | 'nak' | 'moon';
  word?: string;
}

/** The nearest thing within 46 px of a tap. */
export function hitAt(hits: Hit[], x: number, y: number): Hit | undefined {
  let found: Hit | undefined, nearest = 46;
  for (const hit of hits) {
    const distance = Math.hypot(hit.x - x, hit.y - y);
    if (distance < nearest) {
      nearest = distance;
      found = hit;
    }
  }
  return found;
}

/** The word under a mouse. */
export const wordAt = (hits: Hit[], x: number, y: number): Hit | undefined =>
  hits.find(hit => hit.word && Math.abs(hit.x - x) < 36 && Math.abs(hit.y - y) < 24);

/** Where "Find the Moon" looks when stars show: between the Moon and its rashi's constellation, so both are in view. */
export const moonAndRashi = ({ moon, moonLatitude, ayanamsa, ms }: SkyMoment) =>
  dirE(moon, moonLatitude).add(constellationMiddle(rashiIndex(moon, ayanamsa), ms)).normalize();
