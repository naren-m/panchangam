// Everything the "right now" widget and the Day and Month tabs say about one moment (#301). The day's own
// data comes first; almanac.ts adds only what the API does not send.
import type { PanchangamData } from '../../types/panchangam';
import { lagnaAt, masaAt, masaOfDay, nextSankranti, punyaKala, seasonOf, yearAt } from './almanac';
import { dayTimes, partAt, runningAt } from './dayTimes';
import { panelDay, tithiName } from './panelText';
import { PLACES, R, tithiSlice, type Place, type SkyMoment } from './skyMath';

const HOUR = 3_600_000;
/** More than half of any holy time. */
const HALF_PUNYA = 8 * HOUR;
const AMAVASYA = 30;

/** The Sun's change of rashi that is coming, or whose holy time is not over yet. */
function sankrantiFor(ms: number) {
  const recent = nextSankranti(ms - HALF_PUNYA);
  const change = punyaKala(recent.at)[1] >= ms ? recent : nextSankranti(ms);
  return { ...change, holy: punyaKala(change.at) };
}

export function rightNow(place: Place, now: number, moment: SkyMoment | null, day: PanchangamData | undefined) {
  const times = day ? dayTimes(day) : null;
  const amavasya = day?.limb_intervals?.find(({ kind, number }) => kind.toLowerCase() === 'tithi' && number === AMAVASYA);
  const masa = times
    ? masaOfDay(now, times.sunrise, day!.lunar_month, amavasya && Date.parse(amavasya.end))
    : masaAt(now);
  const tithi = (times && panelDay(day!, now).tithi?.number) ?? (moment ? tithiSlice(moment.sun, moment.moon) + 1 : undefined);
  const [paksha, , name] = tithi === undefined ? [] : tithiName(tithi - 1).split(' ');
  return {
    times,
    part: times ? partAt(times, now) : undefined,
    running: times ? runningAt(times.times, now) : [],
    masa,
    year: yearAt(place.timezone, now, masa),
    paksha,
    tithi: name,
    lagna: moment ? lagnaAt(place, moment) : undefined,
  };
}
export type RightNow = ReturnType<typeof rightNow>;

/** What only the Month tab shows. */
export const monthAhead = (masa: RightNow['masa'], now: number) => ({
  season: seasonOf(masa), next: masaAt(masa.end + 24 * HOUR), sankranti: sankrantiFor(now),
});

const NEAR_KM = 40;
/** The city in words. For the person's own position it is the app's nearest city, worked out here, so the position is sent to nobody. */
export function cityName(place: Place): string {
  if (PLACES.some(known => known.name === place.name)) return place.name;
  const away = ({ latitude, longitude }: Place) =>
    Math.hypot(latitude - place.latitude, (longitude - place.longitude) * Math.cos(latitude * R)) * 111;
  const nearest = PLACES.reduce((a, b) => (away(b) < away(a) ? b : a));
  return away(nearest) <= NEAR_KM ? `Near ${nearest.name}` : 'Your location';
}
