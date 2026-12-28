// Everything the Planets view needs for one day, loaded once: the day runs from sunrise to the next sunrise.
import { useCallback, useEffect, useState } from 'react';
import { mergeSpans, type SavedSpan } from '../services/savedSky';
import { panchangamDay, skySeries } from '../services/savedSkyRequests';
import type { SkySnapshot } from '../services/skyViewApi';
import { useOnReconnect } from './useOnReconnect';
import { seriesSteps } from '../utils/jyotishaChart';
import type { Settings } from '../types/panchangam';

export interface DaySky {
  sunrise: string;
  nextSunrise: string;
  snapshots: SkySnapshot[];
  /** Set when any of this was saved earlier rather than fetched now. */
  saved?: SavedSpan;
}

async function loadDaySky(date: string, settings: Settings): Promise<DaySky> {
  const { latitude, longitude, timezone, personal } = settings.location;
  const { day, saved: savedDay } = await panchangamDay({
    date, latitude, longitude, timezone, personal,
    region: settings.region,
    calculation_method: settings.calculation_method,
    locale: settings.locale,
  });
  // The 30 muhurtas run from this sunrise to the next one.
  const sunrise = day.muhurtas?.[0]?.start;
  const nextSunrise = day.muhurtas?.[day.muhurtas.length - 1]?.end;
  if (!sunrise || !nextSunrise) {
    throw new Error('Could not load sunrise for this day. Check your connection and try again.');
  }
  const { snapshots, saved: savedSky } = await skySeries({
    latitude, longitude, timezone, personal,
    start: new Date(sunrise),
    ...seriesSteps(Date.parse(sunrise), Date.parse(nextSunrise)),
  });
  return { sunrise, nextSunrise, snapshots, saved: mergeSpans([savedDay, savedSky]) };
}

export function useDaySky(date: string, settings: Settings) {
  const { latitude, longitude, timezone } = settings.location;
  const [attempt, setAttempt] = useState(0);
  const key = [date, latitude, longitude, timezone, attempt].join('|');
  const [result, setResult] = useState<{ key: string; data?: DaySky; error?: string }>({ key: '' });

  useEffect(() => {
    let stale = false;
    loadDaySky(date, settings).then(
      data => { if (!stale) setResult({ key, data }); },
      (error: Error) => { if (!stale) setResult({ key, error: error.message }); },
    );
    return () => { stale = true; };
    // The key holds everything that changes the answer; other settings must not reload the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const current = result.key === key ? result : undefined;
  useOnReconnect(Boolean(current?.data?.saved || current?.error), retry);
  return { data: current?.data, error: current?.error, retry };
}
