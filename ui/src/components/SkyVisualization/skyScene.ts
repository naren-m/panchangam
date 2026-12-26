// Where things go in the sky picture, and what the Moon looks like. Body positions come from the API;
// the only astronomy here turns points of the ecliptic line into azimuth and altitude.
import type { SkyBody, SkySnapshot } from '../../services/skyViewApi';
import type { Observer } from '../../types/skyVisualization';
import { eclipticToEquatorial, equatorialToHorizontal } from '../../utils/astronomy/coordinateTransforms';
import { grahasOf, type Graha } from '../../utils/jyotishaChart';

export const NAKSHATRA_SPAN = 360 / 27;

/**
 * Flat picture of the whole sky. Azimuth runs left to right (north, east, south, west, north);
 * altitude runs from the zenith at the top, over the horizon in the middle, to the nadir.
 */
export function altAzToScene(azimuth: number, altitude: number, width: number, height: number) {
  return { x: (((azimuth % 360) + 360) % 360) / 360 * width, y: (90 - altitude) / 180 * height };
}

/** A point of the ecliptic (tropical longitude) as seen by the observer. */
export function eclipticPoint(longitude: number, observer: Observer, time: Date) {
  return equatorialToHorizontal(eclipticToEquatorial({ longitude, latitude: 0 }), observer, time);
}

/** Points along nakshatra 1-27, which is a span of sidereal longitude. */
export function nakshatraPoints(number: number, snapshot: SkySnapshot, observer: Observer, steps = 8) {
  const time = new Date(snapshot.timestamp);
  return Array.from({ length: steps + 1 }, (_, i) => eclipticPoint(
    (number - 1 + i / steps) * NAKSHATRA_SPAN + snapshot.ayanamsa.degrees, observer, time));
}

export type SkyObject = Graha & Pick<SkyBody, 'horizontal_coords' | 'is_visible'>;

/** The seven bodies of the sky. Sign and nakshatra come from the same function as the box chart's. */
export function skyObjects(snapshot: SkySnapshot): SkyObject[] {
  return grahasOf(snapshot).flatMap(graha => {
    const body = snapshot.bodies.find(b => b.id === graha.id);
    return body ? [{ ...graha, horizontal_coords: body.horizontal_coords, is_visible: body.is_visible }] : [];
  });
}

/** Degrees the Moon is ahead of the Sun: 0 is new, 180 is full. */
export function elongationOf(snapshot: SkySnapshot): number | undefined {
  const longitude = (id: string) => snapshot.bodies.find(b => b.id === id)?.ecliptic_coords.longitude;
  const sun = longitude('sun');
  const moon = longitude('moon');
  return sun === undefined || moon === undefined ? undefined : (((moon - sun) % 360) + 360) % 360;
}

const QUARTERS = ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter'];
const BETWEEN = ['Waxing Crescent', 'Waxing Gibbous', 'Waning Gibbous', 'Waning Crescent'];
/** How close to a quarter, in degrees of elongation, still takes its name (about half a day). */
const QUARTER_MARGIN = 6;

export function moonPhase(elongation: number): { name: string; illumination: number } {
  const quarter = Math.round(elongation / 90);
  const name = Math.abs(elongation - quarter * 90) <= QUARTER_MARGIN
    ? QUARTERS[quarter % 4]
    : BETWEEN[Math.floor(elongation / 90) % 4];
  return { name, illumination: (1 - Math.cos(elongation * Math.PI / 180)) / 2 };
}

/**
 * Outline of the lit part of a Moon disc of the given radius, centred on 0,0. The waxing Moon is lit
 * on the right seen from the northern hemisphere, on the left from the southern.
 */
export function litOutline(elongation: number, radius: number, southern: boolean, steps = 24): [number, number][] {
  const side = (elongation <= 180 ? 1 : -1) * (southern ? -1 : 1);
  const bulge = Math.cos(elongation * Math.PI / 180);
  const ys = Array.from({ length: steps + 1 }, (_, i) => -radius * Math.cos(Math.PI * i / steps));
  const half = (y: number) => Math.sqrt(Math.max(0, radius * radius - y * y));
  return [
    ...ys.map((y): [number, number] => [side * half(y), y]),
    ...ys.reverse().map((y): [number, number] => [side * bulge * half(y), y]),
  ];
}
