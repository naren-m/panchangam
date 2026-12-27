import { describe, expect, it } from 'vitest';
import { NAKSHATRA_EXPLANATIONS } from '../../data/nameExplanations';
import { NAKSHATRA_STARS } from '../../data/stars';
import { skyColor } from './skyColor';
import { SIZE, overlaps, place, skyLayout, square } from './skyLayout';
import { starHorizontal } from './starPosition';
import { MILPITAS_DAY } from './skyViewMilpitas.fixture';

const hyderabad = { latitude: 17.385, longitude: 78.4867 };
const milpitas = { latitude: 37.4323, longitude: -121.8996 };

describe('stars in the sky', () => {
  it('lists one star for each of the 27 nakshatras, in order', () => {
    expect(NAKSHATRA_STARS.map(star => [star.number, star.nakshatra]))
      .toEqual(NAKSHATRA_EXPLANATIONS.map((entry, i) => [i + 1, entry.name]));
  });

  // 2026-12-26 14:30 UTC at Hyderabad, where the local sidereal time is 31.09°.
  it.each([
    ['Aldebaran', 68.980, 16.509, 53.4, 85.5],
    ['Betelgeuse', 88.793, 7.407, 32.6, 92.3],
    ['Pollux', 116.329, 28.026, 11.8, 64.1],
    ['Alcyone', 56.871, 24.105, 64.6, 70.0],
    ['Algenib', 3.309, 15.184, 63.6, 269.6],
    ['Markab', 346.190, 15.205, 47.3, 274.0],
    ['Capella', 79.17, 46.00, 40.8, 43.5],
    ['Sirius', 101.29, -16.72, 12.6, 112.3],
  ])('puts %s where it stands', (_, ra, dec, altitude, azimuth) => {
    const at = starHorizontal({ ra, dec }, 31.09, hyderabad.latitude, new Date('2026-12-26T14:30:00Z'));
    expect(Math.abs(at.altitude - altitude)).toBeLessThan(0.5);
    expect(Math.abs(at.azimuth - azimuth)).toBeLessThan(0.5);
  });
});

describe('sky through the day', () => {
  const DAY = 0x2f6fbd;
  const NIGHT = 0x0b1026;
  // The Sun's altitude is the one in the recorded snapshot nearest the local time.
  it.each([
    ['11:00', '2026-12-26T19:02:19Z', 'day'],
    ['17:15', '2026-12-27T01:14:19Z', 'dusk'],
    ['22:00', '2026-12-27T06:02:19Z', 'night'],
  ])('at %s in Milpitas is %s', (_, timestamp, kind) => {
    const { sunAltitude, stars } = skyLayout(MILPITAS_DAY.find(s => s.timestamp === timestamp)!, milpitas);
    const color = skyColor(sunAltitude);
    expect(color === DAY ? 'day' : color === NIGHT ? 'night' : 'dusk').toBe(kind);
    expect(stars.length > 0).toBe(kind !== 'day');
  });

  it.each([
    [45, DAY], [0, DAY], [-3, 0x425da2], [-6, 0x544a86], [-12, 0x242a55], [-18, NIGHT], [-60, NIGHT],
  ])('blends the color with the Sun at %i°', (altitude, color) => {
    expect(skyColor(altitude)).toBe(color);
  });
});

describe('sky layout', () => {
  it.each([
    ['north of the equator', false, 180],
    ['south of the equator', true, 0],
  ])('has its middle toward the other side, %s', (_, southern, azimuth) => {
    expect(place({ azimuth, altitude: 0 }, southern).x).toBe(SIZE / 2);
  });

  it('keeps every label off the Moon and off each other at every slider step of a day', () => {
    for (const snapshot of MILPITAS_DAY) {
      const { bodies, labels, moonStar } = skyLayout(snapshot, milpitas);
      const moon = bodies.find(body => body.id === 'moon')!;
      const covering = labels.filter((label, i) =>
        overlaps(label, square(moon.x, moon.y, moon.radius)) || labels.slice(i + 1).some(other => overlaps(label, other)));
      expect({ at: snapshot.timestamp, covering }).toEqual({ at: snapshot.timestamp, covering: [] });
      // Leaving a label out would also pass the check above, so the important ones must be there.
      expect(labels.map(label => label.key)).toEqual(expect.arrayContaining(
        [...bodies.map(body => body.id), `nakshatra-${moon.nakshatra}`, ...(moonStar ? ['moon-star'] : [])]));
    }
  });
});
