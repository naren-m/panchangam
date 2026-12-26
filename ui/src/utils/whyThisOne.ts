import type { PanchangamData } from '../types/panchangam';
import { intervalsFor } from './limbs';
import { lookupNakshatra, lookupTithi, lookupVara, type TithiMatch } from './nameLookup';
import { buildClock, minutesFromClockText, minutesFromNow } from './placeTime';

export const TITHI_SPAN = 12;
export const NAKSHATRA_SPAN = 360 / 27;

const ORDINALS = [
  '', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth',
  'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth',
];

const deg = (n: number) => `${Math.round(n)}°`;

/**
 * An angle inside [lo, hi], found by linear interpolation of `minute` between the interval's start and end.
 * With no interval, or an interval that has no length, it returns the middle of the span.
 */
export function interpolateAngle(lo: number, hi: number, interval?: { startMin: number; endMin: number }, minute?: number | null): number {
  if (!interval || minute == null || interval.endMin <= interval.startMin) return (lo + hi) / 2;
  const f = (minute - interval.startMin) / (interval.endMin - interval.startMin);
  return Math.min(hi, Math.max(lo, lo + Math.min(1, Math.max(0, f)) * (hi - lo)));
}

/** The minute the explanation is about: now on today's date in the place's zone, otherwise sunrise. */
function referenceMinute(data: PanchangamData, now: Date): number | null {
  const clock = buildClock(data);
  const nowMin = minutesFromNow(now.getTime(), clock);
  if (nowMin !== null && nowMin >= 0 && nowMin < 1440) return nowMin;
  return minutesFromClockText(data.sunrise_time ?? '', clock);
}

function pickInterval<T extends { startMin: number; endMin: number }>(candidates: T[], minute: number | null): T | undefined {
  if (!candidates.length) return undefined;
  if (minute === null) return candidates[0];
  return candidates.find(i => minute >= i.startMin && minute < i.endMin) ?? candidates[0];
}

/** Sentence for a tithi given the Moon's distance ahead of the Sun, `angle`, in degrees (null: give the span). */
export function tithiSentence(match: TithiMatch, angle: number | null): string {
  const n = match.number;
  if (n === undefined || !match.paksha) {
    return `${match.entry.name} is the ${ORDINALS[match.position]} tithi of its half, so the Moon is part of the way round. The name does not say which half, so the exact angle is not worked out.`;
  }
  const lo = (n - 1) * TITHI_SPAN;
  const hi = n * TITHI_SPAN;
  const ahead = angle === null ? `between ${deg(lo)} and ${deg(hi)}` : `about ${deg(angle)}`;
  if (match.key === 'purnima') {
    return `The Moon is ${ahead} ahead of the Sun, just short of 180°, so it is Purnima, the full moon.`;
  }
  if (match.key === 'amavasya') {
    return `The Moon is ${ahead} ahead of the Sun, just short of a full 360° circle, so it is Amavasya, the new moon.`;
  }
  if (match.paksha === 'shukla') {
    return `The Moon is ${ahead} ahead of the Sun, so it is the ${ORDINALS[match.position]} tithi of the waxing half.`;
  }
  const past = angle === null ? `between ${deg(lo - 180)} and ${deg(hi - 180)}` : `about ${deg(angle - 180)}`;
  return `The Moon is ${past} past the full moon, so it is the ${ORDINALS[match.position]} tithi of the waning half.`;
}

export interface WhyNow {
  /** Part 3 text. */
  text: string;
  /** The angle used, in degrees, when one was worked out from an interval. */
  angle: number | null;
}

export function whyTithiNow(data: PanchangamData, now: Date = new Date()): WhyNow | null {
  const match = lookupTithi(data.tithi);
  if (!match) return null;
  const clock = buildClock(data);
  const minute = referenceMinute(data, now);
  const candidates = intervalsFor(data, 'tithi', clock).filter(i => lookupTithi(i.name)?.key === match.key);
  const interval = pickInterval(candidates, minute);
  if (!interval || match.number === undefined) return { text: tithiSentence(match, null), angle: null };
  const lo = (match.number - 1) * TITHI_SPAN;
  const angle = interpolateAngle(lo, lo + TITHI_SPAN, interval, minute);
  return { text: tithiSentence(match, angle), angle };
}

export function whyNakshatraNow(data: PanchangamData, now: Date = new Date()): WhyNow | null {
  const entry = lookupNakshatra(data.nakshatra);
  if (!entry) return null;
  const lo = (entry.number - 1) * NAKSHATRA_SPAN;
  const hi = entry.number * NAKSHATRA_SPAN;
  const clock = buildClock(data);
  const minute = referenceMinute(data, now);
  const candidates = intervalsFor(data, 'nakshatra', clock).filter(i => lookupNakshatra(i.name)?.number === entry.number);
  const interval = pickInterval(candidates, minute);
  const tail = `along the 360° circle of the sky, so it is in ${entry.name}, nakshatra number ${entry.number} of 27.`;
  if (!interval) {
    return { text: `The Moon is between ${deg(lo)} and ${deg(hi)} ${tail}`, angle: null };
  }
  const angle = interpolateAngle(lo, hi, interval, minute);
  return { text: `The Moon is about ${deg(angle)} ${tail}`, angle };
}

export function whyVaraNow(data: PanchangamData, now: Date = new Date()): WhyNow | null {
  const match = lookupVara(data.vara);
  if (!match) return null;
  const nowMin = minutesFromNow(now.getTime(), buildClock(data));
  const isToday = nowMin !== null && nowMin >= 0 && nowMin < 1440;
  const day = `${match.key[0].toUpperCase()}${match.key.slice(1)}`;
  return { text: `${isToday ? 'Today' : 'This day'} is ${match.entry.name} (${day}).`, angle: null };
}
