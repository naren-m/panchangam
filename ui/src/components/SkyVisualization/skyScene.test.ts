import { describe, expect, it } from 'vitest';
import { altAzToScene, eclipticPoint, litOutline, moonPhase, nakshatraPoints } from './skyScene';
import { HYDERABAD_DAY } from './skyViewHyderabad.fixture';

const observer = { latitude: 17.385, longitude: 78.4867 };

const area = (points: [number, number][]) => Math.abs(points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length];
  return sum + x * ny - nx * y;
}, 0)) / 2;

describe('sky scene', () => {
  it.each([
    ['north on the horizon', 0, 0, 0, 90],
    ['east on the horizon', 90, 0, 90, 90],
    ['south at the zenith', 180, 90, 180, 0],
    ['west below the horizon', 270, -45, 270, 135],
    ['the nadir', 360, -90, 0, 180],
    ['a negative azimuth', -90, 0, 270, 90],
  ])('puts %s in its place', (_, azimuth, altitude, x, y) => {
    expect(altAzToScene(azimuth, altitude, 360, 180)).toEqual({ x, y });
  });

  it('draws the ecliptic where the API puts the Sun, all day', () => {
    for (const snapshot of HYDERABAD_DAY) {
      const sun = snapshot.bodies.find(b => b.id === 'sun')!;
      const at = eclipticPoint(sun.ecliptic_coords.longitude, observer, new Date(snapshot.timestamp));
      expect(at.altitude).toBeCloseTo(sun.horizontal_coords.altitude, 2);
      expect(at.azimuth).toBeCloseTo(sun.horizontal_coords.azimuth, 2);
    }
  });

  it('starts and ends a nakshatra at its sidereal limits', () => {
    const snapshot = HYDERABAD_DAY[0];
    const points = nakshatraPoints(2, snapshot, observer);
    const at = (sidereal: number) =>
      eclipticPoint(sidereal + snapshot.ayanamsa.degrees, observer, new Date(snapshot.timestamp));
    expect([points[0], points[points.length - 1]]).toEqual([at(360 / 27), at(2 * 360 / 27)]);
  });

  it.each([
    [0, 'New Moon', 0], [45, 'Waxing Crescent', 0.146], [90, 'First Quarter', 0.5], [135, 'Waxing Gibbous', 0.854],
    [180, 'Full Moon', 1], [225, 'Waning Gibbous', 0.854], [270, 'Last Quarter', 0.5], [315, 'Waning Crescent', 0.146],
    [357, 'New Moon', 0.001],
  ])('at %i° of elongation shows a %s', (elongation, name, lit) => {
    const phase = moonPhase(elongation);
    expect(phase.name).toBe(name);
    expect(phase.illumination).toBeCloseTo(lit, 3);
    expect(area(litOutline(elongation, 100, false, 200)) / (Math.PI * 100 * 100)).toBeCloseTo(lit, 2);
  });

  it.each([
    ['waxing, north', 45, false, 1], ['waning, north', 315, false, -1],
    ['waxing, south', 45, true, -1], ['waning, south', 315, true, 1],
  ])('lights the correct side: %s', (_, elongation, southern, side) => {
    const xs = litOutline(elongation, 10, southern).map(([x]) => x);
    expect(Math.sign(xs.reduce((a, b) => a + b, 0))).toBe(side);
  });
});
