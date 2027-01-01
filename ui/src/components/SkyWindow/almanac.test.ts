import { describe, expect, it } from 'vitest';
import engine from './almanac.fixture.json';
import { lagnaAt, masaAt, masaName, masaOfDay, nextSankranti, punyaKala, seasonOf, sunAltitude, yearAt } from './almanac';
import { PLACES, mod, type Place, type SkyMoment } from './skyMath';

const MINUTE = 60_000, DAY = 86_400_000;
const place = (name: string) => PLACES.find(p => p.name === name)!;
const at = (iso: string) => Date.parse(iso);
const CALIFORNIA = 'America/Los_Angeles';
/** How far apart two times are, in minutes. */
const apart = (a: number, b: number) => Math.abs(a - b) / MINUTE;
const masa = (iso: string) => masaAt(at(iso));

describe('the almanac, against the engine', () => {
  it.each(engine.lagna.map(row => [`${row.place} on ${row.at}`, row] as const))('lagna through a day in %s', (_, row) => {
    const here = place(row.place);
    const start = at(row.at);
    const moment = (ms: number) => ({
      ms, ayanamsa: row.ayanamsa, gast: mod(row.sidereal - here.longitude + 360.98564736629 * (ms - start) / DAY, 360),
    }) as SkyMoment;
    expect(lagnaAt(here, moment(start))!.rashi).toBe(row.rashi);
    let ms = start;
    for (const [time, rashi] of row.changes as [string, number][]) {
      const { end } = lagnaAt(here, moment(ms))!;
      // the engine was asked once a minute
      expect(apart(end, at(time))).toBeLessThan(1.1);
      ms = at(time) + 2000;
      expect(lagnaAt(here, moment(ms))!.rashi).toBe(rashi);
    }
  });

  it('has no lagna inside the polar circles, like the engine', () => {
    expect(lagnaAt({ ...PLACES[0], latitude: 69 }, { ms: 0, gast: 0, ayanamsa: 24 } as SkyMoment)).toBeUndefined();
  });

  it('starts each of fifty months within two minutes of the end of Amavasya, with the same name', () => {
    const months = engine.months as [string, string][];
    months.forEach(([newMoon, name], i) => {
      const start = at(newMoon), month = masaAt(start + 4 * DAY);
      expect([newMoon, masaName(month)]).toEqual([newMoon, name]);
      expect(apart(month.start, start)).toBeLessThan(2);
      if (i + 1 < months.length) expect(apart(month.end, at(months[i + 1][0]))).toBeLessThan(2);
      // and right up to its last hours
      expect(masaName(masaAt(month.end - 3 * MINUTE))).toBe(name);
      expect(masaAt(month.end + 3 * MINUTE).start).toBeCloseTo(month.end, -3);
    });
  });

  it('finds each sankranti of two years within ten minutes', () => {
    for (const [time, rashi] of engine.sankrantis as [string, number][]) {
      const found = nextSankranti(at(time) - 20 * DAY);
      expect(found.rashi).toBe(rashi);
      expect([time, apart(found.at, at(time)) < 10]).toEqual([time, true]);
    }
  });

  it('starts the year at the engine\'s Ugadi, also after an extra Chaitra', () => {
    for (const [, sunrise] of engine.ugadi) {
      const ms = at(sunrise), year = Number(sunrise.slice(0, 4));
      expect(yearAt(CALIFORNIA, ms, masaAt(ms)).shaka).toBe(year - 78);
      const before = ms - 2 * DAY;
      expect(yearAt(CALIFORNIA, before, masaAt(before)).shaka).toBe(year - 79);
    }
  });

  it('has the Sun at the horizon at the engine\'s sunrise', () => {
    for (const [, sunrise] of engine.ugadi) expect(sunAltitude(PLACES[0], at(sunrise))).toBeCloseTo(-.83, 0);
  });
});

describe('the almanac\'s names and spans', () => {
  it.each([
    ['2026-12-31T20:00:00Z', 1948, 'Parabhava'],
    ['2027-06-01T20:00:00Z', 1949, 'Plavanga'],
    ['1987-04-10T20:00:00Z', 1909, 'Prabhava'],
  ])('names the year of %s', (iso, shaka, name) => {
    expect(yearAt(CALIFORNIA, at(iso), masa(iso))).toEqual({ shaka, name });
  });

  it('takes the day\'s own month name, and turns to the next one when Amavasya ends', () => {
    const sunrise = at('2027-01-07T15:22:00Z'), end = at('2027-01-07T20:24:31Z');
    const month = { amanta: 'Margashirsha', purnimanta: 'Pausha' };
    expect(masaOfDay(end - MINUTE, sunrise, month, end)).toMatchObject({ index: 8, adhika: false, end });
    expect(masaOfDay(end, sunrise, month, end)).toMatchObject({ index: 9, adhika: false, start: end });
    // with Amavasya over before sunrise, the day is all in its own month
    expect(masaOfDay(sunrise + MINUTE, sunrise, { amanta: 'Pausha', purnimanta: 'Pausha' }, undefined).index).toBe(9);
    expect(masaOfDay(at('2026-05-20T20:00:00Z'), at('2026-05-20T13:00:00Z'), { amanta: 'Adhika Jyeshtha', purnimanta: 'Adhika Jyeshtha' }))
      .toMatchObject({ index: 2, adhika: true });
    // an older API sends no month
    expect(masaOfDay(at('2026-05-20T20:00:00Z'), at('2026-05-20T13:00:00Z'))).toMatchObject({ index: 2, adhika: true });
  });

  it('gives a sankranti its holy time, half before and half after', () => {
    const { at: enters, rashi } = nextSankranti(at('2027-01-01T00:00:00Z'));
    const [from, to] = punyaKala(enters);
    expect(rashi).toBe(9);
    expect(enters - from).toBe(to - enters);
    // near perihelion the Sun moves 61′ a day: 32.4 × 60 ÷ 61 is about 32 nadis, or 12.7 hours
    expect((to - from) / 3_600_000).toBeCloseTo(12.7, 1);
  });

  it('runs a season over two months, and over an extra one between them', () => {
    const winter = seasonOf(masa('2026-12-31T20:00:00Z'));
    expect(winter.index).toBe(4);
    expect(apart(winter.end, at('2027-02-06T15:56:18Z'))).toBeLessThan(2);
    const summer = seasonOf(masa('2026-05-20T20:00:00Z'));
    expect(summer.index).toBe(1);
    expect(apart(summer.end, at('2026-08-12T17:36:35Z'))).toBeLessThan(2);
  });

  it('puts the Sun high at noon and under the ground at midnight', () => {
    const bangalore: Place = place('Bangalore');
    expect(sunAltitude(bangalore, at('2026-12-31T06:53:00Z'))).toBeCloseTo(90 - 12.97 - 23.07, 0);
    expect(sunAltitude(bangalore, at('2026-12-31T18:53:00Z'))).toBeLessThan(-60);
  });
});
