import { describe, expect, it } from 'vitest';
import {
  grahasOf, northIndianHouse, seriesSteps, snapshotIndexAt, southIndianCell, tithiName, tithiNumber,
} from './jyotishaChart';
import type { SkySnapshot } from '../services/skyViewApi';

// Sidereal longitudes and signs from services/skyview (issue #162), Hyderabad observer.
type Row = [string, number, number];
const snapshot = (rows: Row[], lagna: number): SkySnapshot => {
  const position = ([, longitude, sign]: Row) =>
    ({ sidereal_longitude: longitude, sign, nakshatra: 1, pada: 1, retrograde: false });
  const find = (id: string) => position(rows.find(r => r[0] === id)!);
  return {
    timestamp: '',
    local_sidereal_time: 0,
    ayanamsa: { name: 'Lahiri', degrees: 0 },
    bodies: rows.filter(r => r[0] !== 'rahu' && r[0] !== 'ketu').map(r => ({
      id: r[0], ...position(r),
      ecliptic_coords: { longitude: r[1], latitude: 0 }, horizontal_coords: { azimuth: 0, altitude: 0 }, is_visible: false,
    })),
    nodes: { rahu: find('rahu'), ketu: find('ketu') },
    lagna: { sidereal_longitude: 0, sign: lagna },
  };
};

const august = snapshot([
  ['sun', 130.76, 5], ['moon', 311.83, 11], ['mercury', 131.32, 5], ['venus', 175.88, 6], ['mars', 76.79, 3],
  ['jupiter', 108.71, 4], ['saturn', 349.73, 12], ['uranus', 41.87, 2], ['rahu', 305.27, 11], ['ketu', 125.27, 5],
], 8);
const december = snapshot([
  ['sun', 250.83, 9], ['moon', 109.91, 4], ['mercury', 247.46, 9], ['venus', 204.2, 7], ['mars', 134.9, 5],
  ['jupiter', 122.51, 5], ['saturn', 344.0, 12], ['neptune', 338.15, 12], ['rahu', 298.88, 10], ['ketu', 118.88, 4],
], 6);

// Grid cells as [row, column] of the 4x4 South Indian chart; North Indian house numbers.
const cases: [string, SkySnapshot, Record<string, [number, number, number]>, string][] = [
  ['2026-08-28 06:30 UTC', august, {
    sun: [3, 4, 10], moon: [2, 1, 4], mercury: [3, 4, 10], venus: [4, 4, 11], mars: [1, 4, 8],
    jupiter: [2, 4, 9], saturn: [1, 1, 5], rahu: [2, 1, 4], ketu: [3, 4, 10],
  }, 'Krishna Pratipada'],
  ['2026-12-26 20:00 UTC', december, {
    sun: [4, 1, 4], moon: [2, 4, 11], mercury: [4, 1, 4], venus: [4, 3, 2], mars: [3, 4, 12],
    jupiter: [3, 4, 12], saturn: [1, 1, 7], rahu: [3, 1, 5], ketu: [2, 4, 11],
  }, 'Krishna Chaturthi'],
];

describe('jyotishaChart', () => {
  it.each(cases)('puts every graha in its box for %s', (_, sky, want, tithi) => {
    const lagna = sky.lagna!.sign;
    const got = Object.fromEntries(grahasOf(sky).map(g => {
      const { row, column } = southIndianCell(g.sign);
      return [g.id, [row, column, northIndianHouse(g.sign, lagna)]];
    }));
    expect(got).toEqual(want);
    const [sun, moon] = grahasOf(sky);
    expect(tithiName(tithiNumber(sun.longitude, moon.longitude))).toBe(tithi);
  });

  it('names the full and new moon without a half', () => {
    expect([tithiName(tithiNumber(0, 170)), tithiName(tithiNumber(10, 5))]).toEqual(['Purnima', 'Amavasya']);
  });

  it('picks the snapshot in force at a time', () => {
    const series = ['00:00', '00:06', '00:12'].map(t => ({ timestamp: `2026-08-28T${t}:00Z` }));
    const at = (t: string) => snapshotIndexAt(series, Date.parse(`2026-08-28T${t}Z`));
    expect(['00:00:00', '00:05:59', '00:06:00', '03:00:00'].map(at)).toEqual([0, 0, 1, 2]);
    expect(snapshotIndexAt(series, 0)).toBe(0);
  });

  it.each([1380, 1436, 1440, 1441, 1500])('covers a %i minute day within 288 snapshots', minutes => {
    const { count, stepMinutes } = seriesSteps(0, minutes * 60_000);
    expect(count).toBeLessThanOrEqual(288);
    expect((count - 1) * stepMinutes).toBeGreaterThanOrEqual(minutes);
    expect((count - 2) * stepMinutes).toBeLessThan(minutes);
  });
});
