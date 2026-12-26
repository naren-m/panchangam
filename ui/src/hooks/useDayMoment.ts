// The selected moment within one loaded day. The box chart and the Book page share it.
import { useLayoutEffect } from 'react';
import { useSelectedTime } from './useSelectedTime';
import { snapshotIndexAt } from '../utils/jyotishaChart';
import type { SkySnapshot } from '../services/skyViewApi';

export const todayAt = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function useDayMoment(snapshots: SkySnapshot[]) {
  const { timeMs, setTimeMs } = useSelectedTime();
  const last = snapshots.length - 1;
  const times = (i: number) => Date.parse(snapshots[i].timestamp);

  // A time from another day (or none yet) becomes now, if now is in this day, else sunrise.
  const inDay = (ms: number) => ms >= times(0) && ms <= times(last);
  const effective = timeMs !== null && inDay(timeMs) ? timeMs : inDay(Date.now()) ? Date.now() : times(0);
  const index = snapshotIndexAt(snapshots, effective);
  // A layout effect runs before any input can arrive, so this never overwrites what the person just chose.
  useLayoutEffect(() => {
    if (timeMs !== times(index)) setTimeMs(times(index));
  });

  return { index, last, times, setTimeMs };
}
