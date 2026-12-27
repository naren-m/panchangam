// The panchangam of the sky day, sunrise to sunrise, that holds a moment: the day view's own data.
import { useEffect, useState } from 'react';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import type { PanchangamData } from '../../types/panchangam';
import { dateAt, placeKey, type Place } from './skyMath';

export function usePanelDay(place: Place, now: number) {
  // Before sunrise the sky day is yesterday's, so both dates are asked for.
  const today = dateAt(place.timezone, now, 0), yesterday = dateAt(place.timezone, now, -1);
  const at = placeKey(place);
  const key = `${at}|${today}`;
  const [result, setResult] = useState<{ key: string; at: string; days: PanchangamData[]; failed: boolean }>(
    { key: '', at: '', days: [], failed: false },
  );

  useEffect(() => {
    let stale = false;
    const { name, latitude, longitude, timezone } = place;
    Promise.all([yesterday, today].map(date => panchangamApiClient.getPanchangam({
      date, latitude, longitude, timezone, region: name, calculation_method: 'Drik', locale: 'en',
    }))).then(
      days => { if (!stale) setResult({ key, at: placeKey(place), days, failed: false }); },
      (error: Error) => {
        console.error(error);
        if (!stale) setResult({ key, at: placeKey(place), days: [], failed: true });
      },
    );
    return () => { stale = true; };
  }, [key, place, today, yesterday]);

  const day = result.at !== at ? undefined : result.days.find(({ muhurtas }) =>
    muhurtas?.length && now >= Date.parse(muhurtas[0].start) && now < Date.parse(muhurtas[muhurtas.length - 1].end));
  // offline, the API client answers with a placeholder day that has no sunrise
  const failed = result.key === key && (result.failed || result.days.some(d => !d.muhurtas?.length));
  return { day, failed };
}
