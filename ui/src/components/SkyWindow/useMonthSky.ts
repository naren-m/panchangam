// The month the slider covers in "One month" mode: hourly moments, loaded once, so dragging asks for nothing.
import { useEffect, useRef, useState } from 'react';
import { fetchSkyViewSeries } from '../../services/skyViewApi';
import { placeKey, toMoment, type Place, type SkyMoment } from './skyMath';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const REQUESTS = 3;
/** Hourly snapshots in each request; the API takes at most 288. */
const COUNT = 249;

/**
 * The slider reaches 15 days each way. The month starts from the UTC day, not the
 * moment, so a moving "now" asks again only once a day; one more hour covers a
 * clock change.
 */
const monthStart = (ms: number) => Math.floor(ms / DAY_MS) * DAY_MS - 361 * HOUR_MS;

async function loadMonth(place: Place, start: number): Promise<SkyMoment[]> {
  const { latitude, longitude, timezone } = place;
  const parts = await Promise.all(Array.from({ length: REQUESTS }, (_, i) => fetchSkyViewSeries({
    latitude, longitude, timezone,
    start: new Date(start + i * COUNT * HOUR_MS),
    count: COUNT,
    stepMinutes: 60,
  })));
  return parts.flat().map(snapshot => toMoment(snapshot, longitude));
}

const NONE: SkyMoment[] = [];

export function useMonthSky(place: Place, base: number, wanted: boolean) {
  const start = monthStart(base);
  const at = placeKey(place);
  const key = `${at}|${start}`;
  const cache = useRef(new Map<string, Promise<SkyMoment[]>>());
  const [result, setResult] = useState({ key: '', at: '', moments: NONE, failed: false });

  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    const loading = cache.current.get(key) ?? loadMonth(place, start);
    cache.current.set(key, loading);
    loading.then(
      moments => { if (!stale) setResult({ key, at: placeKey(place), moments, failed: false }); },
      (error: Error) => {
        console.error(error);
        cache.current.delete(key);
        if (!stale) setResult({ key, at: placeKey(place), moments: NONE, failed: true });
      },
    );
    return () => { stale = true; };
  }, [wanted, key, place, start]);

  return {
    // Yesterday's month still covers most of today's while that loads; another place's does not.
    moments: result.at === at ? result.moments : NONE,
    failed: result.key === key && result.failed,
  };
}
