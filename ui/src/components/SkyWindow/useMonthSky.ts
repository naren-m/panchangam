// The month the slider covers in "One month" mode: hourly moments, loaded once, so dragging asks for nothing.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOnReconnect } from '../../hooks/useOnReconnect';
import { mergeSpans, type SavedSpan } from '../../services/savedSky';
import { skySeries } from '../../services/savedSkyRequests';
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

interface Month {
  moments: SkyMoment[];
  saved?: SavedSpan;
}

async function loadMonth(place: Place, start: number): Promise<Month> {
  const { latitude, longitude, timezone, personal } = place;
  const parts = await Promise.all(Array.from({ length: REQUESTS }, (_, i) => skySeries({
    latitude, longitude, timezone, personal,
    start: new Date(start + i * COUNT * HOUR_MS),
    count: COUNT,
    stepMinutes: 60,
  })));
  return {
    moments: parts.flatMap(part => part.snapshots).map(snapshot => toMoment(snapshot, longitude)),
    saved: mergeSpans(parts.map(part => part.saved)),
  };
}

const NONE: SkyMoment[] = [];

export function useMonthSky(place: Place, base: number, wanted: boolean) {
  const start = monthStart(base);
  const at = placeKey(place);
  const key = `${at}|${start}`;
  const cache = useRef(new Map<string, Promise<Month>>());
  const [result, setResult] = useState<Month & { key: string; at: string; failed: boolean }>(
    { key: '', at: '', moments: NONE, failed: false },
  );
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  useOnReconnect(wanted && Boolean(result.saved || result.failed), retry);

  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    const loading = cache.current.get(key) ?? loadMonth(place, start);
    cache.current.set(key, loading);
    loading.then(
      month => {
        // a saved month is asked for again next time, in case the network is back
        if (month.saved) cache.current.delete(key);
        if (!stale) setResult({ key, at: placeKey(place), ...month, failed: false });
      },
      (error: Error) => {
        console.error(error);
        cache.current.delete(key);
        if (!stale) setResult({ key, at: placeKey(place), moments: NONE, failed: true });
      },
    );
    return () => { stale = true; };
  }, [wanted, key, place, start, attempt]);

  return {
    // Yesterday's month still covers most of today's while that loads; another place's does not.
    moments: result.at === at ? result.moments : NONE,
    failed: result.key === key && result.failed,
    saved: wanted && result.at === at ? result.saved : undefined,
  };
}
