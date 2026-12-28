import { describe, expect, it } from 'vitest';
import {
  NAKSHATRAS, RASHIS, aimAt, altaz, constellationMiddle, dirE, frameAt, momentAt, nakshatraIndex, placeLabels, rashiIndex, skyColours,
  sliderTime, tithiSlice, type Box, type Label, type Rgb, type SkyMoment,
} from './skyMath';

const milpitas = { name: 'Milpitas', latitude: 37.43, longitude: -121.9, timezone: 'America/Los_Angeles' };
const sydney = { name: 'Sydney', latitude: -33.87, longitude: 151.21, timezone: 'Australia/Sydney' };
const hex = (c: Rgb) => c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

describe('directions', () => {
  // The equinox point (longitude 0) is on the equator at right ascension 0, so it
  // crosses a place's meridian when the sidereal time there is 0.
  it.each([
    ['equinox on the meridian, Milpitas', milpitas, 0, 0, 0, 90 - 37.43, 180],
    ['equinox on the meridian, Sydney: it is in the north', sydney, 0, 0, 0, 90 - 33.87, 0],
    ['equinox rising in the east', milpitas, -90, 0, 0, 0, 90],
    ['equinox setting in the west', milpitas, 90, 0, 0, 0, 270],
    ['north celestial pole', milpitas, 40, 90, 90 - 23.436, 37.43, 0],
    ['south celestial pole from Sydney', sydney, 40, 270, -(90 - 23.436), 33.87, 180],
  ])('%s', (_, place, localSidereal, lon, lat, altitude, azimuth) => {
    const found = altaz(dirE(lon, lat), frameAt(place, localSidereal - place.longitude));
    expect(found.alt).toBeCloseTo(altitude, 4);
    expect(Math.abs(((found.az - azimuth + 540) % 360) - 180)).toBeLessThan(1e-4);
  });

  it.each([
    ['a wide stage', 30, 768, 760, 74, 6],
    ['a narrow stage', 30, 390, 506, 92, 2],
    ['a body far below', -60, 768, 760, 64, -12],
  ])('aims the camera on %s', (_, alt, width, height, gfov, pitch) => {
    expect(aimAt({ alt, az: 123 }, width, height)).toEqual({ yaw: 123, gfov, pitch });
  });
});

describe('sky colours', () => {
  it.each([
    ['high Sun', 30, '1c558f', '9dbfd6', 0, 0],
    ['Sun just up: the glow', 1, expect.any(String), expect.any(String), 1, 0],
    ['dusk', -8, '121d35', '48445b', expect.any(Number), expect.any(Number)],
    ['night', -30, '04060c', '0d1420', 0, 1],
  ])('%s', (_, sunAltitude, top, low, glow, night) => {
    const colours = skyColours(sunAltitude);
    expect([hex(colours.top), hex(colours.low), colours.glow, colours.night]).toEqual([top, low, glow, night]);
  });
});

describe('the sky between two moments', () => {
  const at = (ms: number, angle: number): SkyMoment =>
    ({ ms, sun: angle, moon: angle, moonLatitude: 0, ayanamsa: 24, rahu: angle, gast: angle });
  const moments = [at(0, 359), at(1000, 3), at(100_000_000, 10)];

  it.each([
    ['turns through 360 the short way', 500, 1],
    ['is the moment itself at a snapshot', 1000, 3],
    ['is unknown before the first', -1, null],
    ['is unknown after the last', 100_000_001, null],
    ['is unknown where a day is missing', 50_000_000, null],
  ])('%s', (_, ms, angle) => {
    const found = momentAt(moments, ms);
    expect(found && [found.sun, found.moon, found.gast].map(Math.round)).toEqual(angle === null ? null : [angle, angle, angle]);
  });
});

describe('the edges of the slices, the rings and the slider', () => {
  const nakshatra = (sidereal: number) => NAKSHATRAS[nakshatraIndex(sidereal + 24, 24)];
  const rashi = (sidereal: number) => RASHIS[rashiIndex(sidereal + 24, 24)];
  const iso = (ms: number) => new Date(ms).toISOString();
  // Clocks in Los Angeles go forward on 2027-03-14.
  const slid = (days: number, sameClock: boolean) =>
    iso(sliderTime('America/Los_Angeles', Date.parse('2027-03-13T20:00:00Z'), days * 1440, sameClock));

  // every third of a degree: 40 steps to a nakshatra, 90 to a rashi
  const steps = Array.from({ length: 1080 }, (_, i) => (i + .5) / 3 + 24);
  const nakshatrasInEachRashi = () => RASHIS.map((_, r) =>
    steps.filter(x => rashiIndex(x, 24) === r).length / steps.filter(x => nakshatraIndex(x, 24) === 0).length);
  // the rashis whose constellation is drawn far from their own 30°: none, when the lines are grouped rightly
  const misplaced = () => RASHIS.filter((_, r) => {
    const v = constellationMiddle(r, Date.parse('2026-12-26T00:00:00Z'));
    const sidereal = Math.atan2(-v.z, v.x) * 180 / Math.PI - 24.2;
    return Math.abs(((sidereal - (r * 30 + 15) + 900) % 360) - 180) > 20;
  });
  const label = (rank: number, ...at: [number, number][]): Label => ({ width: 40, height: 10, at, rank });
  // where each label went, on a stage of 400 by 300
  const placed = (keepClear: Box[], ...labels: Label[]) =>
    placeLabels(labels, keepClear, 400, 300).map(p => p && [p.left, p.top]);

  it.each<[string, () => unknown, unknown]>([
    ...RASHIS.flatMap((name, i) => [
      [`just before the end of ${name}`, () => rashi(i * 30 + 29.999), name],
      [`just after the end of ${name}`, () => rashi(i * 30 + 30.001), RASHIS[(i + 1) % 12]],
    ] as [string, () => unknown, unknown][]),
    ['two and a quarter nakshatras in each rashi', nakshatrasInEachRashi, Array(12).fill(2.25)],
    ['each constellation near its rashi', misplaced, []],
    ['a faint name gives way, though listed first', () => placed([], label(4, [100, 100]), label(2, [110, 100])), [null, [90, 95]]],
    ['a kept-clear place takes no name', () => placed([[80, 80, 120, 120]], label(2, [100, 100])), [null]],
    ['a name moves to its next place', () => placed([[80, 80, 120, 120]], label(2, [100, 100], [100, 150])), [[80, 145]]],
    ['a place off the stage is passed over', () => placed([], label(2, [500, 100], [200, 100])), [[180, 95]]],
    ['a place to avoid gives way to a later one', () => placed([], { ...label(2, [100, 100], [200, 100]), avoid: x => x < 150 }), [[180, 95]]],
    ['a place to avoid is still better than none', () => placed([[180, 80, 220, 120]], { ...label(2, [100, 100], [200, 100]), avoid: x => x < 150 }), [[80, 95]]],
    ['a strict name is left out rather than put where it is to be avoided', () => placed([[180, 80, 220, 120]], { ...label(2, [100, 100], [200, 100]), avoid: x => x < 150, strict: true }), [null]],
    ['a name at an edge is written whole', () => placed([], label(2, [100, 2]), label(2, [200, 299])), [[80, 4], [180, 286]]],
    ['just before 12°', () => tithiSlice(100, 111.999), 0],
    ['just after 12°', () => tithiSlice(100, 112.001), 1],
    ['just before full Moon', () => tithiSlice(10, 189.999), 14],
    ['just after full Moon', () => tithiSlice(10, 190.001), 15],
    ['just before new Moon, across 0°', () => tithiSlice(5, 4.999), 29],
    ['just after new Moon', () => tithiSlice(5, 5.001), 0],
    ['just before Bharani', () => nakshatra(13.333), 'Ashwini'],
    ['just after Ashwini', () => nakshatra(13.334), 'Bharani'],
    ['the end of Revati', () => nakshatra(359.999), 'Revati'],
    ['just after Revati', () => nakshatra(.001), 'Ashwini'],
    ['a day later, the same clock time', () => slid(1, true), '2027-03-14T19:00:00.000Z'],
    ['a day later, 24 hours on', () => slid(1, false), '2027-03-14T20:00:00.000Z'],
  ])('%s', (_, found, expected) => {
    expect(found()).toEqual(expected);
  });
});
