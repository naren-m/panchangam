import { describe, expect, it } from 'vitest';
import { bookMoment } from './bookMoment';
import { mod, type SkyMoment } from './skyMath';

/**
 * A sky with the Sun at a sidereal longitude, the Moon `ahead` of it, and Rahu `node`
 * degrees behind the Moon. By default nothing holds but what a row asks for.
 */
const sky = ({ sidSun = 200, ahead = 60, node = 90 }): SkyMoment => {
  const sun = mod(sidSun + 24, 360), moon = mod(sun + ahead, 360);
  return { ms: 0, sun, moon, moonLatitude: 0, ayanamsa: 24, gast: 0, rahu: mod(moon - 24 - node, 360) };
};

/** A moment as /api/v1/sky-view gave it: tropical Sun and Moon, ayanamsa, sidereal Rahu. */
const real = (time: string, sun: number, moon: number, ayanamsa: number, rahu: number): SkyMoment =>
  ({ ms: Date.parse(time), sun, moon, moonLatitude: 0, ayanamsa, gast: 0, rahu });

describe('the verse that speaks about a moment', () => {
  it.each<[string, SkyMoment, string | undefined]>([
    ['Moon 1° past the Sun, on Rahu', sky({ ahead: 1, node: 0 }), '4.06'],
    ['Moon 1° short of the Sun, 10° from Rahu', sky({ ahead: 359, node: 10 }), '4.06'],
    ['Moon 1° short of the opposite point, on Ketu', sky({ ahead: 179, node: 180 }), '4.06'],
    ['Moon 1° past the opposite point, 10° short of Ketu', sky({ ahead: 181, node: 170 }), '4.06'],
    ['Moon over 1° past the Sun, on Rahu', sky({ ahead: 1.01, node: 0 }), '10.01'],
    ['Moon on the Sun, over 10° from Rahu', sky({ ahead: 0, node: 10.01 }), '10.01'],
    ['Moon over 1° from the opposite point, on Ketu', sky({ ahead: 181.01, node: 180 }), undefined],
    ['Sun entering Makara', sky({ sidSun: 270 }), '14.09'],
    ['Sun nearly 1° into Makara', sky({ sidSun: 270.99 }), '14.09'],
    ['Sun not yet in Makara', sky({ sidSun: 269.99 }), undefined],
    ['Sun 1° into Makara', sky({ sidSun: 271 }), undefined],
    ['Sun entering Karka', sky({ sidSun: 90 }), '14.09'],
    ['Sun not yet in Karka', sky({ sidSun: 89.99 }), undefined],
    ['Sun 1° into Karka', sky({ sidSun: 91 }), undefined],
    ['Moon under 12° past the Sun', sky({ ahead: 11.99 }), '10.01'],
    ['Moon 12° past the Sun', sky({ ahead: 12 }), undefined],
    ['Moon under 12° short of the Sun', sky({ ahead: 348.01 }), '10.01'],
    ['tithi 30 begins, Moon 12° short of the Sun', sky({ ahead: 348 }), '14.14'],
    ['just before tithi 30', sky({ ahead: 347.99 }), undefined],
    ['tithi 15 begins', sky({ ahead: 168 }), '14.14'],
    ['just before tithi 15', sky({ ahead: 167.99 }), undefined],
    ['tithi 15 ends', sky({ ahead: 179.99 }), '14.14'],
    ['just after tithi 15', sky({ ahead: 180 }), undefined],
    ['eclipse over the Sun\'s turn, the lost Moon and the paksha', sky({ sidSun: 270, ahead: 359.5, node: 0 }), '4.06'],
    ['the Sun\'s turn over the lost Moon', sky({ sidSun: 270, ahead: 355 }), '14.09'],
    ['the Sun\'s turn over the paksha', sky({ sidSun: 90, ahead: 175 }), '14.09'],
    // The dates: the total solar eclipse of 2027-08-02 and the partial lunar one of
    // 2028-07-06 (astronomy/eclipse_test.go), the full Moon of 2027-02-20 with no eclipse,
    // Makara Sankranti 2027-01-15 and Karka Sankranti 2027-07-17, the new Moon of
    // 2027-01-07 20:24 UTC and the full Moon of 2027-01-22 12:17 UTC.
    ['2027-08-02, the peak of the eclipse', real('2027-08-02T10:06Z', 129.921, 129.926, 24.238, 287.302), '4.06'],
    ['2028-07-06, the peak of an eclipse 8° from Ketu', real('2028-07-06T18:20Z', 105.198, 285.266, 24.251, 269.319), '4.06'],
    ['2027-02-20, a full Moon 11° from Ketu', real('2027-02-20T23:00Z', 332.078, 151.852, 24.232, 295.911), '14.14'],
    ['the day before the eclipse', real('2027-08-01T11:30Z', 129.020, 115.632, 24.238, 287.351), undefined],
    ['2027-01-15, Makara', real('2027-01-15T12:00Z', 295.101, 20.746, 24.230, 297.843), '14.09'],
    ['the day before Makara', real('2027-01-14T12:00Z', 294.083, 7.800, 24.230, 297.896), undefined],
    ['2027-07-17, Karka', real('2027-07-17T12:00Z', 114.712, 282.113, 24.237, 288.145), '14.09'],
    ['the day before Karka', real('2027-07-16T12:00Z', 113.758, 270.174, 24.237, 288.198), undefined],
    ['2027-01-06, the day before new Moon', real('2027-01-06T20:30Z', 286.291, 275.531, 24.230, 298.301), '10.01'],
    ['the day before that', real('2027-01-05T20:30Z', 285.272, 263.682, 24.230, 298.354), undefined],
    ['2027-01-22, full Moon', real('2027-01-22T10:00Z', 302.143, 120.790, 24.231, 297.476), '14.14'],
    ['the day before full Moon', real('2027-01-21T10:00Z', 301.125, 105.568, 24.231, 297.529), undefined],
  ])('%s', (_, moment, verse) => {
    expect(bookMoment(moment)?.id).toBe(verse);
  });
});
