import type { LimbInterval, PanchangamData } from '../types/panchangam';
import { minutesFromIso, type PlaceClock } from './placeTime';

export const LIMB_KINDS = ['tithi', 'nakshatra', 'yoga', 'karana'] as const;
export type LimbKind = (typeof LIMB_KINDS)[number];

export interface TimedInterval {
  name: string;
  number?: number;
  start: LimbInterval['start'];
  end: LimbInterval['end'];
  startMin: number;
  endMin: number;
}

/** Intervals of one limb that have readable times, in time order. Empty when the API sent none. */
export function intervalsFor(data: PanchangamData, kind: LimbKind, clock: PlaceClock): TimedInterval[] {
  const out: TimedInterval[] = [];
  for (const i of data.limb_intervals ?? []) {
    if (!i || typeof i.kind !== 'string' || !i.kind.toLowerCase().includes(kind)) continue;
    const startMin = minutesFromIso(i.start, clock);
    const endMin = minutesFromIso(i.end, clock);
    if (startMin === null || endMin === null) continue;
    out.push({ name: i.name, number: i.number, start: i.start, end: i.end, startMin, endMin });
  }
  return out.sort((a, b) => a.startMin - b.startMin);
}

export function currentIndex(intervals: TimedInterval[], nowMin: number | null): number {
  if (nowMin === null) return -1;
  return intervals.findIndex(i => nowMin >= i.startMin && nowMin < i.endMin);
}
