// The panchangam of the sky day, sunrise to sunrise, that holds a moment: the day view's own data.
import { useCallback, useEffect, useState } from 'react';
import { useOnReconnect } from '../../hooks/useOnReconnect';
import { mergeSpans, type SavedSpan } from '../../services/savedSky';
import { panchangamDay } from '../../services/savedSkyRequests';
import type { PanchangamData } from '../../types/panchangam';
import { dateAt, placeKey, type Place } from './skyMath';

export function usePanelDay(place: Place, now: number) {
  // Before sunrise the sky day is yesterday's, so both dates are asked for.
  const today = dateAt(place.timezone, now, 0), yesterday = dateAt(place.timezone, now, -1);
  const at = placeKey(place);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const key = `${at}|${today}|${attempt}`;
  const [result, setResult] = useState<{ key: string; at: string; days: PanchangamData[]; saved?: SavedSpan; failed: boolean }>(
    { key: '', at: '', days: [], failed: false },
  );

  useEffect(() => {
    let stale = false;
    const { name, latitude, longitude, timezone, personal } = place;
    Promise.all([yesterday, today].map(date => panchangamDay({
      date, latitude, longitude, timezone, personal, region: personal ? '' : name, calculation_method: 'Drik', locale: 'en',
    }))).then(
      found => {
        if (stale) return;
        const days = found.map(({ day }) => day);
        setResult({ key, at: placeKey(place), days, saved: mergeSpans(found.map(({ saved }) => saved)), failed: false });
      },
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
  const saved = result.at === at ? result.saved : undefined;
  useOnReconnect(Boolean(saved) || failed, retry);
  return { day, failed, saved };
}
