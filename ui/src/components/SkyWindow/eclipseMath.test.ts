// The eclipse view's sums, against what the API itself says of three eclipses:
// eclipses.fixture.json holds answers of /api/v1/eclipses and /api/v1/sky-view.
import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchComingEclipses, type Eclipse } from '../../services/eclipseApi';
import type { SkySnapshot } from '../../services/skyViewApi';
import {
  MOON_RADIUS, RING, TILT_DRAWN, covered, drawnMoon, eclipseMomentAt, eclipseName, inUmbra, limitOrbit, nearNode,
  nodePlaces, offsetVector, pathPlace, raceGast, shadowAt, sliderReach, toEclipseMoment, type EclipseMoment,
} from './eclipseMath';
import fixture from './eclipses.fixture.json';
import { PLACES, R, dirE, frameAt, mod } from './skyMath';

const moment = (snapshot: unknown) => toEclipseMoment(snapshot as SkySnapshot, PLACES[0]);
const eclipses = fixture.eclipses as Eclipse[];
const skies = fixture.skies as Record<string, unknown[]>;
const latitude = (v: Vector3) => Math.asin(v.y / v.length()) / R;
const longitude = (v: Vector3) => mod(Math.atan2(-v.z, v.x) / R, 360);
/** How far a place is from the line through the Sun and Earth. */
const offLine = (v: Vector3, sun: number) => v.clone().addScaledVector(dirE(sun), -v.dot(dirE(sun))).length();

afterEach(() => { vi.unstubAllGlobals(); });

describe('the shadows', () => {
  it.each(eclipses.map(e => [e.middle.slice(0, 10), e] as const))('fall where the API says on %s', (day, eclipse) => {
    const [start, middle, end] = skies[day].map(moment);
    const shadows = [start, middle, end].map(shadowAt);
    const [off0, off1, off2] = shadows.map(s => Math.hypot(s.ox, s.oy));
    if (eclipse.body === 'moon') {
      // first and last touch: the Moon's edge is on the umbra's
      expect(off0).toBeCloseTo(shadows[0].ru + MOON_RADIUS, 1);
      expect(off2).toBeCloseTo(shadows[2].ru + MOON_RADIUS, 1);
      expect(inUmbra(shadows[0])).toBeLessThan(.02);
      expect(inUmbra(shadows[2])).toBeLessThan(.02);
      // total: all of it is in, lit copper, at the middle
      expect(off1 + MOON_RADIUS).toBeLessThan(shadows[1].ru);
      expect(inUmbra(shadows[1])).toBe(1);
      expect(shadows.map(s => s.syz)).toEqual([180, 180, 180]);
      return;
    }
    // first and last touch: the Moon's penumbra, about .55 of the Earth's radius, is on the edge of the globe
    expect(off0).toBeGreaterThan(1.5);
    expect(off0).toBeLessThan(1.6);
    expect(off2).toBeGreaterThan(1.5);
    expect(off2).toBeLessThan(1.6);
    expect(shadows.map(s => s.syz)).toEqual([0, 0, 0]);
    // and in the middle the shadow is over the place the API names
    const s = shadows[1];
    const onGlobe = offsetVector(middle.sun, s.ox, s.oy).addScaledVector(dirE(middle.sun), Math.sqrt(1 - off1 * off1));
    const { latitude: lat, longitude: lng } = eclipse.deepest!;
    const place = frameAt({ name: '', latitude: lat, longitude: lng, timezone: 'UTC' }, middle.gast).up;
    expect(onGlobe.angleTo(place) / R).toBeLessThan(2);
  });

  it.each(fixture.clear.map(s => [s.timestamp.slice(0, 10), s] as const))('are clear of the Moon on %s, with no eclipse', (_, snapshot) => {
    const sky = moment(snapshot);
    const s = shadowAt(sky);
    // full Moon: the umbra; new Moon: the Moon's own shadow, at the Earth
    const clear = s.syz ? s.ru + MOON_RADIUS : 1 + .54;
    expect(Math.hypot(s.ox, s.oy)).toBeGreaterThan(clear);
    expect(offLine(drawnMoon(sky, s), sky.sun)).toBeGreaterThan(s.syz ? clear : 1);
    expect(inUmbra(s)).toBe(0);
  });

  it('draws the Moon at its true offset when it is close to the shadow', () => {
    for (const eclipse of eclipses) {
      const sky = moment(skies[eclipse.middle.slice(0, 10)][1]);
      const s = shadowAt(sky);
      const drawn = drawnMoon(sky, s);
      expect(offLine(drawn, sky.sun)).toBeCloseTo(Math.hypot(s.ox, s.oy), 2);
      // behind the Earth at full Moon, on the Sun's side at new
      expect(drawn.dot(dirE(sky.sun))).toBeCloseTo(eclipse.body === 'sun' ? RING : -RING, 1);
    }
  });

  it.each([
    [2, 1, .5, 0], [.4, 1, 1.5, 1], [0, 1, .5, .25], [1, 1, 1, .391],
  ])('covered(%s, %s, %s) is %s', (apart, a, b, part) => {
    expect(covered(apart, a, b)).toBeCloseTo(part, 3);
  });
});

describe('the paths and the nodes', () => {
  it('puts Rahu and Ketu opposite, where the tilted path crosses the flat one', () => {
    const [rahu, ketu] = nodePlaces(320);
    expect(longitude(rahu)).toBeCloseTo(320, 6);
    expect(longitude(ketu)).toBeCloseTo(140, 6);
    expect([rahu.length(), ketu.length()]).toEqual([expect.closeTo(RING), expect.closeTo(RING)]);
    expect(pathPlace(320, 320).distanceTo(rahu)).toBeLessThan(1e-9);
    expect(pathPlace(140, 320).distanceTo(ketu)).toBeLessThan(1e-9);
    // north after Rahu, south before it, steepest a quarter turn on
    expect(latitude(pathPlace(321, 320))).toBeGreaterThan(0);
    expect(latitude(pathPlace(319, 320))).toBeLessThan(0);
    expect(latitude(pathPlace(410, 320))).toBeCloseTo(TILT_DRAWN, 6);
  });

  it.each([
    [325, 320, 'Rahu', 5], [130, 320, 'Ketu', 10], [2, 350, 'Rahu', 12],
  ])('with the Sun at %s and Rahu at %s, %s is %s° away', (sun, rahu, name, degrees) => {
    expect(nearNode({ sun, rahu } as EclipseMoment)).toEqual({ name, degrees });
  });
});

describe('time', () => {
  const at = (hours: number, more: Partial<EclipseMoment>): EclipseMoment => ({
    ms: hours * 3_600_000, sun: 0, moon: 0, moonLatitude: 0, ayanamsa: 24, gast: 0, sunDistance: 1, moonDistance: .0025, rahu: 0,
    sunSeen: { at: dirE(0), distance: 1 }, moonSeen: { at: dirE(0), distance: .0025 }, ...more,
  });

  it('interpolates across 360°, turns the Earth, and holds at the ends', () => {
    const moments = [at(0, { moon: 350, gast: 100, moonSeen: { at: dirE(350), distance: .002 } }), at(24, { moon: 4, moonLatitude: 2 }), at(48, { moon: 18 })];
    expect(eclipseMomentAt(moments, 12 * 3_600_000)).toMatchObject({ moon: 357, moonLatitude: 1 });
    expect(eclipseMomentAt(moments, 12 * 3_600_000).gast).toBeCloseTo(100 + 360.98565 / 2, 6);
    const { at: seen, distance } = eclipseMomentAt(moments, 12 * 3_600_000).moonSeen;
    expect([longitude(seen), seen.length(), distance]).toEqual([expect.closeTo(355, 6), expect.closeTo(1, 9), expect.closeTo(.00225, 9)]);
    expect(eclipseMomentAt(moments, 36 * 3_600_000).moon).toBe(11);
    expect(eclipseMomentAt(moments, -1).moon).toBe(350);
    expect(eclipseMomentAt(moments, 99 * 3_600_000).moon).toBe(18);
    expect(eclipseMomentAt([moments[0]], 5).moon).toBe(350);
  });

  it('holds the globe still during the race, and turns it truly at the end', () => {
    const start = at(24 * 100 + 6, { gast: 50 });
    // ten days before, at another hour: the eclipse's own hour, ten days of drift back
    expect(raceGast(start, at(24 * 90 + 17, {}).ms)).toBeCloseTo(mod(50 - 10 * .98565, 360), 5);
    expect(raceGast(start, at(24 * 100, {}).ms)).toBeCloseTo(mod(50 - 360.98565 / 4, 360), 5);
  });

  it.each([
    ['sun', 'annular', 100, 200, 'Ring eclipse of the Sun', 200],
    ['sun', 'partial', 90, 90, 'Partial eclipse of the Sun', 165],
    ['moon', 'total', 100, 105, 'Total eclipse of the Moon', 160],
  ] as const)('names the %s %s eclipse, and the slider covers it', (body, kind, before, after, name, reach) => {
    const middle = Date.parse('2027-02-06T16:00:00Z');
    const eclipse: Eclipse = {
      body, kind, deepest: null, middle: new Date(middle).toISOString(),
      start: new Date(middle - before * 60_000).toISOString(), end: new Date(middle + after * 60_000).toISOString(),
    };
    expect(eclipseName(eclipse)).toBe(name);
    expect(sliderReach(eclipse)).toBe(reach);
  });

  it.each([
    ['past the top', { ua: 400, ue: 90, uz: 0 }, { ua: 400, ue: 41, uz: 0 }],
    ['past the bottom', { ua: 0, ue: -200, uz: 0 }, { ua: 0, ue: -125, uz: 0 }],
    ['too near', { ua: 0, ue: 0, uz: 9 }, { ua: 0, ue: 0, uz: Math.log(1 / .09) }],
    ['too far', { ua: 0, ue: 0, uz: -9 }, { ua: 0, ue: 0, uz: Math.log(1 / 1.6) }],
  ])('keeps the view from getting lost %s', (_, orbit, limited) => {
    limitOrbit(orbit, 45, 1);
    expect(orbit).toEqual(limited);
  });
});

describe('the eclipse API', () => {
  it.each([
    ['gives the eclipses after a time, as the place has them', { ok: true, json: async () => ({ eclipses: [eclipses[0]] }) }, undefined],
    ['says when the answer holds none', { ok: true, json: async () => ({ eclipses: [] }) }, 'unreadable answer'],
    ['says what the service says', { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid after' } }) }, 'Invalid after'],
  ])('%s', async (_, response, error) => {
    const fetched = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetched);
    const asked = fetchComingEclipses(Date.parse('2026-12-26T20:00:00.500Z'), PLACES[0]);
    if (error) await expect(asked).rejects.toThrow(error);
    else await expect(asked).resolves.toEqual([eclipses[0]]);
    expect(fetched.mock.calls[0][0]).toContain('/api/v1/eclipses?after=2026-12-26T20%3A00%3A00Z&count=8&lat=37.4323&lng=-121.9066');
  });
});
