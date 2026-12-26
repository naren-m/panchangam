// Where a fixed star stands for the observer. Only for stars: the Sun, Moon and planets come from the API.
import { dateToJulianDay } from '../../utils/astronomy/coordinateTransforms';

const RAD = Math.PI / 180;

/**
 * Azimuth (from north through east) and altitude, in degrees, of a J2000 position.
 * `siderealTime` is the local sidereal time in degrees at `time`.
 */
export function starHorizontal(
  { ra, dec }: { ra: number; dec: number }, siderealTime: number, latitude: number, time: Date,
): { azimuth: number; altitude: number } {
  // Precession from J2000 to the date (Meeus, "Astronomical Algorithms", chapter 21).
  const t = (dateToJulianDay(time) - 2451545) / 36525;
  const arcseconds = (a: number, b: number, c: number) => (a * t + b * t * t + c * t * t * t) / 3600 * RAD;
  const zeta = arcseconds(2306.2181, 0.30188, 0.017998);
  const z = arcseconds(2306.2181, 1.09468, 0.018203);
  const theta = arcseconds(2004.3109, -0.42665, -0.041833);
  const d0 = dec * RAD;
  const a0 = ra * RAD + zeta;
  const a = Math.cos(d0) * Math.sin(a0);
  const b = Math.cos(theta) * Math.cos(d0) * Math.cos(a0) - Math.sin(theta) * Math.sin(d0);
  const c = Math.sin(theta) * Math.cos(d0) * Math.cos(a0) + Math.cos(theta) * Math.sin(d0);
  const rightAscension = Math.atan2(a, b) + z;
  const declination = Math.asin(c);

  const hourAngle = siderealTime * RAD - rightAscension;
  const phi = latitude * RAD;
  const altitude = Math.asin(
    Math.sin(declination) * Math.sin(phi) + Math.cos(declination) * Math.cos(phi) * Math.cos(hourAngle));
  const azimuth = Math.atan2(
    -Math.cos(declination) * Math.sin(hourAngle),
    Math.sin(declination) * Math.cos(phi) - Math.cos(declination) * Math.sin(phi) * Math.cos(hourAngle));
  return { azimuth: (azimuth / RAD + 360) % 360, altitude: altitude / RAD };
}
