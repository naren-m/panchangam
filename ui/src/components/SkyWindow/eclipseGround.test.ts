// The eclipse from the ground, against what the API itself says of each place:
// `ground` in eclipses.fixture.json holds the API's covered part beside its sky, from start to end.
import { describe, expect, it } from 'vitest';
import type { ComingEclipse, LocalEclipse } from '../../services/eclipseApi';
import type { SkySnapshot } from '../../services/skyViewApi';
import { SUN_DRAWN, cityPlace, drawnApart, standingRange, sunAndMoon, whereToStand } from './eclipseGround';
import { covered, toEclipseMoment } from './eclipseMath';
import fixture from './eclipses.fixture.json';
import { PLACES } from './skyMath';

const [api] = Object.values(import.meta.glob<string>('../../../../astronomy/eclipse.go', { query: '?raw', import: 'default', eager: true }));
const [home] = PLACES;
const coming = fixture.coming.Milpitas as ComingEclipse[];
const on = (day: string) => coming.find(e => e.middle.startsWith(day))!;

describe('the Sun and Moon from a place', () => {
  it.each(fixture.ground.flatMap(({ name, latitude, longitude, steps }) => steps.map(({ covered: part, sky }) =>
    [name, sky.timestamp, part, { name, latitude, longitude, timezone: 'UTC' }, sky] as const)),
  )('over %s at %s cover %s of the Sun, in words and in the picture', (_, __, part, place, sky) => {
    const { sunSeen, moonSeen } = toEclipseMoment(sky as unknown as SkySnapshot, place);
    const { covered: said, apart, sunRadius, moonRadius, total } = sunAndMoon(sunSeen, moonSeen);
    expect(Math.abs(said - part)).toBeLessThan(.005);
    const drawn = covered(drawnApart(apart, sunRadius), SUN_DRAWN, SUN_DRAWN * moonRadius / sunRadius);
    expect(Math.abs(drawn - part)).toBeLessThan(.02);
    expect(total).toBe(part === 1 ? 1 : 0);
  });

  it('are drawn within 2 points of the true part at every distance and size', () => {
    let worst = 0;
    for (const sun of [.262, .267, .272]) for (const moon of [.245, .26, .284]) for (let apart = 0; apart < .6; apart += .005) {
      worst = Math.max(worst, Math.abs(covered(apart, sun, moon) - covered(drawnApart(apart, sun), SUN_DRAWN, SUN_DRAWN * moon / sun)));
    }
    expect(worst).toBeLessThan(.02);
  });

  it('are drawn at their true places when they are far apart', () => {
    expect(drawnApart(90, .267)).toBeCloseTo(90, 3);
    expect(drawnApart(178, .267)).toBe(175);
  });
});

describe('where to stand', () => {
  const [ring, total, , , , , redMoon, partial] = coming;
  it.each([
    ['the best place when home does not see it', ring, 0, 'Accra'],
    ['the best place when home sees little of the Sun', { ...partial, local: { visible: true, fraction: .3 }, best_place: total.best_place! }, 0, 'Luxor'],
    ['home when it sees enough of the Sun', partial, 0, 'Milpitas'],
    ['home when the Moon is well up', redMoon, 6, 'Milpitas'],
    ['the best place when the Moon is low at home', redMoon, 5, 'Hyderabad'],
    ['home when it is the only place we know', { ...redMoon, best_place: undefined }, 5, 'Milpitas'],
    ['nowhere when no place we know sees it', { ...ring, best_place: undefined }, 0, undefined],
  ])('is %s', (_, eclipse, moonAltitude, name) => {
    expect(whereToStand(eclipse, home, moonAltitude)?.name).toBe(name);
  });

  const cities = [...api.matchAll(/\{"([^"]+)", GeoPoint\{(-?[\d.]+), (-?[\d.]+)\}\}/g)].map(([, name, lat, lng]) => ({ name, latitude: Number(lat), longitude: Number(lng) }));
  it('has a time zone for every city the API can name', () => {
    expect(cities).toHaveLength(16);
    expect(cities.filter(city => cityPlace(city, home).clock)).toEqual([]);
  });

  it.each([
    ['Hyderabad', 17.385, 78.4867, 'Asia/Kolkata', undefined],
    ['Luxor', 25.69, 32.64, 'Africa/Cairo', undefined],
    ['Quito', -.18, -78.47, home.timezone, 'Milpitas'],
    // a place of ours with the same name, but somewhere else
    ['Sydney', 46.14, -60.19, home.timezone, 'Milpitas'],
  ])('gives %s its own clock, or home\'s and says so', (name, latitude, longitude, timezone, clock) => {
    const place = cityPlace({ name, latitude, longitude }, home);
    expect(place).toMatchObject({ name, timezone });
    expect(PLACES.includes(place)).toBe(name === 'Hyderabad');
    expect(place.clock).toBe(clock);
  });

  const local = (start: string, middle: string, end: string): LocalEclipse => ({
    visible: true, fraction: 1, start: `2027-08-02T${start}Z`, middle: `2027-08-02T${middle}Z`, end: `2027-08-02T${end}Z`,
  });
  it.each([
    ['the Sun: the place\'s own eclipse', on('2027-08-02'), local('08:40:00', '10:05:00', '11:31:00'), '2027-08-02T10:05:00Z', 90],
    ['the Moon: all of it, with time around', on('2028-12-31'), { visible: true, fraction: 1 }, on('2028-12-31').middle, 145],
    ['a Sun that the place does not see', on('2027-08-02'), { visible: false, fraction: 0 }, on('2027-08-02').middle, 80],
  ])('gives the slider for %s', (_, eclipse, seen, middle, reach) => {
    expect(standingRange(eclipse, seen)).toEqual({ middle: Date.parse(middle), reach });
  });
});
