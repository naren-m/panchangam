import { describe, expect, it } from 'vitest';
import { PLACES, aimAt, altaz, dirE, frameAt, momentAt, skyColours, type Rgb, type SkyMoment } from './skyMath';

const [milpitas, sydney] = [PLACES[0], PLACES[6]];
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
    ({ ms, sun: angle, moon: angle, moonLatitude: 0, ayanamsa: 24, gast: angle });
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
