import { NAKSHATRA_EXPLANATIONS, type MonthExplanation } from '../data/nameExplanations';
import type { PanchangamData } from '../types/panchangam';
import { intervalsFor, type LimbKind } from './limbs';
import { lookupKarana, lookupNakshatra, lookupTithi, lookupVara, lookupYoga, numberedName, type TithiMatch } from './nameLookup';
import { clockOnly, type TimeLabel } from './naazhikai';
import { buildClock, describeTime, minutesFromClockText, minutesFromIso, minutesFromNow } from './placeTime';

export const TITHI_SPAN = 12;
export const NAKSHATRA_SPAN = 360 / 27;
export const KARANA_SPAN = 6;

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

/**
 * The minute part 3 is about. It is now when now is today in the place's zone and inside one of
 * `candidates`; otherwise it is sunrise, and `live` is false so the sentence is worded for the past.
 */
function pickMoment<T extends { startMin: number; endMin: number }>(
  data: PanchangamData, now: Date, candidates: T[],
): { interval: T | undefined; minute: number | null; live: boolean } {
  const clock = buildClock(data);
  const nowMin = minutesFromNow(now.getTime(), clock);
  if (nowMin !== null && nowMin >= 0 && nowMin < 1440) {
    const inside = candidates.find(i => nowMin >= i.startMin && nowMin < i.endMin);
    if (inside) return { interval: inside, minute: nowMin, live: true };
  }
  const sunrise = minutesFromClockText(data.sunrise_time ?? '', clock);
  const interval = sunrise === null
    ? candidates[0]
    : candidates.find(i => sunrise >= i.startMin && sunrise < i.endMin) ?? candidates[0];
  return { interval, minute: sunrise, live: false };
}

/** Sentence for a tithi given the Moon's distance ahead of the Sun, `angle`, in degrees (null: give the span). */
export function tithiSentence(match: TithiMatch, angle: number | null, live = true): string {
  const n = match.number;
  if (n === undefined || !match.paksha) {
    return `${match.entry.name} is the ${ORDINALS[match.position]} tithi of its half, so the Moon is part of the way round. The name does not say which half, so the exact angle is not worked out.`;
  }
  const lo = (n - 1) * TITHI_SPAN;
  const hi = n * TITHI_SPAN;
  const moon = live ? 'The Moon is' : 'At sunrise the Moon was';
  const so = live ? 'so it is' : 'so it was';
  const ahead = angle === null ? `between ${deg(lo)} and ${deg(hi)}` : `about ${deg(angle)}`;
  if (match.key === 'purnima') {
    return `${moon} ${ahead} ahead of the Sun, just short of 180°, ${so} Purnima, the full moon.`;
  }
  if (match.key === 'amavasya') {
    return `${moon} ${ahead} ahead of the Sun, just short of a full 360° circle, ${so} Amavasya, the new moon.`;
  }
  if (match.paksha === 'shukla') {
    return `${moon} ${ahead} ahead of the Sun, ${so} the ${ORDINALS[match.position]} tithi of the waxing half.`;
  }
  const past = angle === null ? `between ${deg(lo - 180)} and ${deg(hi - 180)}` : `about ${deg(angle - 180)}`;
  return `${moon} ${past} past the full moon, ${so} the ${ORDINALS[match.position]} tithi of the waning half.`;
}

export interface WhyNow {
  /** Part 3 text. */
  text: string;
  /** The angle used, in degrees, when one was worked out from an interval. */
  angle: number | null;
}

/**
 * Part 3 for a tithi. `override` is an interval's own name and number, used for the "Now:" name on the card,
 * whose name has no Shukla or Krishna; the half then comes from the number.
 */
export function whyTithiNow(data: PanchangamData, now: Date = new Date(), override?: { name: string; number?: number }): WhyNow | null {
  const found = lookupTithi(override?.name ?? data.tithi, override?.number);
  if (!found) return null;
  let match = found;
  if (override?.number !== undefined && !found.paksha && override.number >= 1 && override.number <= 30) {
    const paksha = override.number > 15 ? 'krishna' : 'shukla';
    match = { ...found, paksha, number: found.position + (paksha === 'krishna' ? 15 : 0) };
  }
  const clock = buildClock(data);
  const candidates = intervalsFor(data, 'tithi', clock).filter(i => lookupTithi(i.name, i.number)?.key === match.key);
  const { interval, minute, live } = pickMoment(data, now, candidates);
  if (!interval || match.number === undefined) return { text: tithiSentence(match, null, live), angle: null };
  const lo = (match.number - 1) * TITHI_SPAN;
  const angle = interpolateAngle(lo, lo + TITHI_SPAN, interval, minute);
  return { text: tithiSentence(match, angle, live), angle };
}

export function whyNakshatraNow(data: PanchangamData, now: Date = new Date(), overrideName?: string): WhyNow | null {
  const entry = lookupNakshatra(overrideName ?? data.nakshatra);
  if (!entry) return null;
  const lo = (entry.number - 1) * NAKSHATRA_SPAN;
  const hi = entry.number * NAKSHATRA_SPAN;
  const clock = buildClock(data);
  const candidates = intervalsFor(data, 'nakshatra', clock).filter(i => lookupNakshatra(numberedName('nakshatra', i))?.number === entry.number);
  const { interval, minute, live } = pickMoment(data, now, candidates);
  const moon = live ? 'The Moon is' : 'At sunrise the Moon was';
  const so = live ? 'so it is' : 'so it was';
  const tail = `along the 360° circle of the sky, ${so} in ${entry.name}, nakshatra number ${entry.number} of 27.`;
  if (!interval) {
    return { text: `${moon} between ${deg(lo)} and ${deg(hi)} ${tail}`, angle: null };
  }
  const angle = interpolateAngle(lo, hi, interval, minute);
  return { text: `${moon} about ${deg(angle)} ${tail}`, angle };
}

export function whyVaraNow(data: PanchangamData, now: Date = new Date()): WhyNow | null {
  const match = lookupVara(data.vara);
  if (!match) return null;
  const nowMin = minutesFromNow(now.getTime(), buildClock(data));
  const isToday = nowMin !== null && nowMin >= 0 && nowMin < 1440;
  const day = `${match.key[0].toUpperCase()}${match.key.slice(1)}`;
  return { text: `${isToday ? 'Today' : 'This day'} is ${match.entry.name} (${day}).`, angle: null };
}

export function whyYogaNow(data: PanchangamData, now: Date = new Date(), overrideName?: string): WhyNow | null {
  const entry = lookupYoga(overrideName ?? data.yoga);
  if (!entry) return null;
  const lo = (entry.number - 1) * NAKSHATRA_SPAN;
  const hi = entry.number * NAKSHATRA_SPAN;
  const clock = buildClock(data);
  const candidates = intervalsFor(data, 'yoga', clock).filter(i => lookupYoga(numberedName('yoga', i))?.number === entry.number);
  const { interval, minute, live } = pickMoment(data, now, candidates);
  const angle = interval ? interpolateAngle(lo, hi, interval, minute) : null;
  const sum = angle === null ? `between ${degMin(lo)} and ${degMin(hi)}` : `about ${deg(angle)}`;
  const when = live ? 'The longitudes of the Sun and Moon add to' : 'At sunrise the longitudes of the Sun and Moon added to';
  return { text: `${when} ${sum}, so it ${live ? 'is' : 'was'} ${entry.name}, yoga number ${entry.number} of 27.`, angle };
}

/** Null without a half-tithi interval: a karana name alone does not say where the Moon is. */
export function whyKaranaNow(data: PanchangamData, now: Date = new Date(), overrideName?: string): WhyNow | null {
  const entry = lookupKarana(overrideName ?? data.karana);
  if (!entry) return null;
  const clock = buildClock(data);
  const candidates = intervalsFor(data, 'karana', clock).filter(i => lookupKarana(numberedName('karana', i)) === entry);
  const { interval, minute, live } = pickMoment(data, now, candidates);
  if (!interval?.number) return null;
  const angle = interpolateAngle((interval.number - 1) * KARANA_SPAN, interval.number * KARANA_SPAN, interval, minute);
  const moon = live ? 'The Moon is' : 'At sunrise the Moon was';
  return {
    text: `${moon} about ${deg(angle)} ahead of the Sun, in half-tithi number ${interval.number} of 60, ${live ? 'so it is' : 'so it was'} ${entry.name}.`,
    angle,
  };
}

/** Where the full moon of a month falls, compared with the nakshatra the month is named after. */
export function whyMonth(month: MonthExplanation, fullMoonNakshatra: number | undefined, adhika: boolean): string | null {
  const actual = NAKSHATRA_EXPLANATIONS.find(n => n.number === fullMoonNakshatra);
  if (!actual) return null;
  const places = (n: number) => Math.min((actual.number - n + 27) % 27, (n - actual.number + 27) % 27);
  const nearest = [...month.namedAfter].sort((a, b) => places(a) - places(b))[0];
  const gap = places(nearest);
  const named = NAKSHATRA_EXPLANATIONS[nearest - 1].name;
  const relation = gap === 0
    ? 'the nakshatra the month is named after'
    : gap === 1 ? `next door to ${named}` : `${gap} places away from ${named}`;
  const extra = adhika ? ' "Adhika" means this is an extra month, with the same name as the month after it.' : '';
  return `The full moon of this ${month.name} month falls in ${actual.name}, ${relation}.${extra}`;
}

/** An angle in degrees and arc minutes: 48°, 53°20′. */
const degMin = (angle: number) => {
  const total = Math.round(angle * 60);
  return `${Math.floor(total / 60)}°${total % 60 ? `${total % 60}′` : ''}`;
};

interface NamedInterval {
  name: string;
  number?: number;
  start: string;
}

/**
 * The explanation for one interval's name, as used in the change lines and on the day bar.
 * Part 3 for the current interval is the "now" sentence; for any other it says when the interval starts.
 * Null for names it does not know.
 */
export function limbContent(
  data: PanchangamData, kind: LimbKind, interval: NamedInterval, isNow: boolean, now: Date, format: '12' | '24',
  label: TimeLabel = clockOnly,
) {
  const { name, number } = interval;
  const clock = buildClock(data);
  const clockTime = describeTime(interval.start, clock, format);
  const time = clockTime && label(clockTime, minutesFromIso(interval.start, clock));
  // A localized name is found by its number.
  const numbered = numberedName(kind, interval);
  const started = Date.parse(interval.start) <= now.getTime();
  const starts = (title: string, angle: number, where: string) =>
    `${title} ${started ? 'started' : 'starts'} at ${time}, when the Moon ${started ? 'was' : 'is'} ${degMin(angle)} ${where}.`;

  if (kind === 'tithi') {
    const match = lookupTithi(name, number);
    if (!match) return null;
    const n = match.number ?? number;
    // The waning half counts from the full moon, as in tithiSentence. Amavasya, the new moon, counts from the Sun.
    const waning = !!n && n > 15 && n < 30;
    const why = isNow
      ? whyTithiNow(data, now, { name, number })?.text
      : time && n
        ? starts(match.entry.name, (n - 1) * TITHI_SPAN - (waning ? 180 : 0), waning ? 'past the full moon' : 'ahead of the Sun')
        : null;
    return { entry: match.entry, why: why ?? null };
  }
  if (kind === 'nakshatra') {
    const entry = lookupNakshatra(numbered);
    if (!entry) return null;
    const why = isNow
      ? whyNakshatraNow(data, now, numbered)?.text
      : time ? starts(entry.name, (entry.number - 1) * NAKSHATRA_SPAN, 'along the 360° circle of the sky') : null;
    return { entry, why: why ?? null };
  }
  if (kind === 'yoga') {
    const entry = lookupYoga(numbered);
    if (!entry) return null;
    const why = isNow
      ? whyYogaNow(data, now, numbered)?.text
      : time ? `${entry.name} ${started ? 'started' : 'starts'} at ${time}, when the longitudes of the Sun and Moon ${started ? 'added' : 'add'} to ${degMin((entry.number - 1) * NAKSHATRA_SPAN)}.` : null;
    return { entry, why: why ?? null };
  }
  const entry = lookupKarana(numbered);
  if (!entry) return null;
  const why = isNow
    ? whyKaranaNow(data, now, numbered)?.text
    : time && number ? starts(entry.name, (number - 1) * KARANA_SPAN, 'ahead of the Sun') : null;
  return { entry, why: why ?? null };
}
