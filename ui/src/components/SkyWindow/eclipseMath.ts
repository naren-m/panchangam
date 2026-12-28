// The places of things in the eclipse view, ported from docs/prototypes/eclipse/index.html.
// The Sun, the Moon and Rahu come from /api/v1/sky-view; nothing here computes where they are.
// Lengths are in Earth radii, in the ecliptic frame of skyMath.
import { Vector3 } from 'three';
import type { Eclipse } from '../../services/eclipseApi';
import type { SkySnapshot } from '../../services/skyViewApi';
import { R, clamp, dirE, frameAt, mix, mod, smooth, toMoment, type Place, type SkyMoment } from './skyMath';

export interface EclipseMoment extends SkyMoment {
  /** AU. */
  sunDistance: number;
  moonDistance: number;
  /** Tropical longitude of the Moon's ascending node, degrees. Ketu is opposite. */
  rahu: number;
  /** The Sun and Moon as the place itself has them: the Moon is near enough to shift by up to a degree. */
  sunSeen: Seen;
  moonSeen: Seen;
}

/** A body's direction and its distance in AU. */
export interface Seen {
  at: Vector3;
  distance: number;
}

export function toEclipseMoment(snapshot: SkySnapshot, place: Place): EclipseMoment {
  const body = (id: string) => snapshot.bodies.find(b => b.id === id)!.ecliptic_coords as unknown as { distance: number };
  const moment = toMoment(snapshot, place.longitude);
  const { up, east, north } = frameAt(place, moment.gast);
  const seen = (id: string): Seen => {
    const { topocentric } = snapshot.bodies.find(b => b.id === id) as unknown as { topocentric: { azimuth: number; altitude: number; distance: number } };
    const az = topocentric.azimuth * R, alt = topocentric.altitude * R;
    return {
      at: up.clone().multiplyScalar(Math.sin(alt))
        .addScaledVector(north, Math.cos(alt) * Math.cos(az)).addScaledVector(east, Math.cos(alt) * Math.sin(az)),
      distance: topocentric.distance,
    };
  };
  return {
    ...moment,
    sunSeen: seen('sun'),
    moonSeen: seen('moon'),
    sunDistance: body('sun').distance,
    moonDistance: body('moon').distance,
    rahu: (snapshot.nodes.rahu as unknown as { longitude: number }).longitude,
  };
}

/** Degrees the Earth turns in a day, against the stars. */
const TURN_PER_DAY = 360.98565;
const DAY_MS = 86_400_000;

/**
 * The sky at `ms` between moments of any spacing, held at the first and last.
 * The Earth's turn is not interpolated: it is counted on from the earlier moment.
 */
export function eclipseMomentAt(moments: EclipseMoment[], ms: number): EclipseMoment {
  const next = moments.findIndex(m => m.ms >= ms);
  const b = moments[next < 0 ? moments.length - 1 : Math.max(next, 1)];
  const a = moments[moments.indexOf(b) - 1] ?? b;
  const t = a === b ? 0 : clamp((ms - a.ms) / (b.ms - a.ms), 0, 1);
  const angle = (x: number, y: number) => mod(x + (mod(y - x + 180, 360) - 180) * t, 360);
  const seen = (x: Seen, y: Seen): Seen => ({ at: x.at.clone().lerp(y.at, t).normalize(), distance: mix(x.distance, y.distance, t) });
  return {
    ms,
    sun: angle(a.sun, b.sun),
    moon: angle(a.moon, b.moon),
    moonLatitude: mix(a.moonLatitude, b.moonLatitude, t),
    ayanamsa: mix(a.ayanamsa, b.ayanamsa, t),
    gast: mod(a.gast + TURN_PER_DAY * (ms - a.ms) / DAY_MS, 360),
    sunDistance: mix(a.sunDistance, b.sunDistance, t),
    moonDistance: mix(a.moonDistance, b.moonDistance, t),
    rahu: angle(a.rahu, b.rahu),
    sunSeen: seen(a.sunSeen, b.sunSeen),
    moonSeen: seen(a.moonSeen, b.moonSeen),
  };
}

/**
 * The Earth's turn during the race: held near the time of day of the eclipse's
 * start, so the globe does not spin, and the real turn in the last day and a half.
 */
export function raceGast(start: EclipseMoment, ms: number): number {
  const held = Math.abs(start.ms - ms) < 1.5 * DAY_MS ? ms
    : Math.floor(ms / DAY_MS) * DAY_MS + mod(start.ms, DAY_MS);
  return mod(start.gast + TURN_PER_DAY * (held - start.ms) / DAY_MS, 360);
}

const EARTH_RADII_PER_AU = 23481.07;
export const MOON_RADIUS = .2725;

export interface Shadow {
  /** 0 when the Moon is near new, 180 when near full. */
  syz: 0 | 180;
  /** Degrees the Moon is past that new or full Moon. */
  x: number;
  /** Radii of the Earth's umbra and penumbra at the Moon. */
  ru: number;
  rp: number;
  /** The Moon from the line through the Sun and Earth: east along the ecliptic, and north. */
  ox: number;
  oy: number;
}

export function shadowAt({ sun, moon, moonLatitude, sunDistance, moonDistance }: EclipseMoment): Shadow {
  const diff = mod(moon - sun, 360);
  const syz = Math.abs(mod(diff + 180, 360) - 180) < 90 ? 0 : 180;
  const x = mod(diff - syz + 180, 360) - 180;
  const near = moonDistance * EARTH_RADII_PER_AU, far = sunDistance * EARTH_RADII_PER_AU;
  return {
    syz, x,
    ru: 1.01 - 108.1 * near / far,
    rp: 1.01 + 110.1 * near / far,
    ox: near * Math.sin(x * R) * Math.cos(moonLatitude * R),
    oy: near * Math.sin(moonLatitude * R),
  };
}

/** The part of a disc of radius `a` that a disc of radius `b` hides when their centres are `s` apart. */
export function covered(s: number, a: number, b: number): number {
  if (s >= a + b) return 0;
  if (s <= Math.abs(b - a)) return b >= a ? 1 : b * b / a / a;
  const p = Math.acos((s * s + a * a - b * b) / (2 * s * a)), q = Math.acos((s * s + b * b - a * a) / (2 * s * b));
  return (a * a * (p - Math.sin(2 * p) / 2) + b * b * (q - Math.sin(2 * q) / 2)) / (Math.PI * a * a);
}

/** How much of the Moon is in the Earth's umbra, 0 to 1. */
export const inUmbra = (s: Shadow) => s.syz ? covered(Math.hypot(s.ox, s.oy), MOON_RADIUS, s.ru) : 0;

const NORTH = new Vector3(0, 1, 0);

/** East across the Sun's direction, and north: the plane `ox` and `oy` are measured in. */
export const offsetVector = (sun: number, ox: number, oy: number) => dirE(sun + 90).multiplyScalar(ox).addScaledVector(NORTH, oy);

/** The radius the two paths are drawn at, and how steep the Moon's is drawn: its real tilt is about 5°. */
export const RING = 7.35;
export const TILT_DRAWN = 36;

/** Rahu (first) and Ketu, on both paths. */
export const nodePlaces = (rahu: number): [Vector3, Vector3] =>
  [dirE(rahu).multiplyScalar(RING), dirE(rahu).multiplyScalar(-RING)];

/** A place on the Moon's drawn path: it crosses the Sun's path at Rahu going north. */
export const pathPlace = (longitude: number, rahu: number) =>
  dirE(longitude, Math.atan(Math.tan(TILT_DRAWN * R) * Math.sin((longitude - rahu) * R)) / R).multiplyScalar(RING);

/**
 * Where the Moon is drawn: on its tilted path, with the time near new and full
 * Moon stretched out, and at its true offset from the shadow when it is close.
 */
export function drawnMoon(moment: EclipseMoment, s: Shadow): Vector3 {
  const stretched = s.x + 12 * Math.tanh(s.x / 1.7) * (1 - Math.abs(s.x) / 90);
  const onPath = pathPlace(moment.sun + s.syz + stretched, moment.rahu);
  const side = s.syz ? -1 : 1;
  const truly = dirE(moment.sun).multiplyScalar(side * RING).add(offsetVector(moment.sun, side * s.ox, s.oy));
  return onPath.lerp(truly, 1 - smooth(1.3, 3.5, Math.hypot(s.x, moment.moonLatitude)));
}

/** The node the Sun is nearer, and how many degrees away. */
export function nearNode({ sun, rahu }: EclipseMoment): { name: 'Rahu' | 'Ketu'; degrees: number } {
  const away = Math.abs(mod(sun - rahu + 180, 360) - 180);
  return away <= 90 ? { name: 'Rahu', degrees: away } : { name: 'Ketu', degrees: 180 - away };
}

export const eclipseName = (e: Eclipse) =>
  `${{ total: 'Total', annular: 'Ring', partial: 'Partial' }[e.kind]} eclipse of the ${e.body === 'sun' ? 'Sun' : 'Moon'}`;

/** Minutes the slider reaches each way from the middle: the whole eclipse, and some time around it. */
export function sliderReach(e: Eclipse): number {
  const middle = Date.parse(e.middle);
  const half = Math.ceil(Math.max(middle - Date.parse(e.start), Date.parse(e.end) - middle) / 60_000);
  return e.body === 'sun' ? Math.max(165, half) : half + 55;
}

/** The person's own turning and zooming, on top of the camera's place. */
export interface Orbit {
  /** Degrees round and up. */
  ua: number;
  ue: number;
  /** Zoom, as a power of e. */
  uz: number;
}

/**
 * Keeps the view from getting lost: never past the poles, and never too near or
 * far. `elevation` is the camera's own, degrees; `zoom` its own distance, 1 is the whole picture.
 */
export function limitOrbit(orbit: Orbit, elevation: number, zoom: number): void {
  orbit.ue = clamp(elevation + orbit.ue, -80, 86) - elevation;
  orbit.uz = clamp(orbit.uz, Math.log(zoom / 1.6), Math.log(zoom / .09));
}
