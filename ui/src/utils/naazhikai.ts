import { formatTime } from './dateHelpers';

// Naazhikai (nadika): 60 vinaazhikai make 1 naazhikai, and 60 naazhikai make one day and night, so one
// naazhikai is 24 minutes. Source: Surya Siddhanta 1.11-12 (data/suryaSiddhantaBook.json). The count
// here runs from sunrise, with the same rules as api/implementations/naazhikai_converter.go.

/**
 * Naazhikai and vinaazhikai from sunrise to a time, both given as minutes from local midnight.
 * A time before sunrise belongs to the previous day's count. One sunrise time stands in for the
 * neighbouring days, which differ by a few minutes at most outside the polar regions.
 */
export function toNaazhikai(minutes: number, sunriseMinutes: number) {
  const sinceSunrise = (((minutes - sunriseMinutes) % 1440) + 1440) % 1440;
  const total = Math.floor(sinceSunrise * 2.5); // 1 vinaazhikai is 0.4 minutes
  return { naazhikai: Math.floor(total / 60), vinaazhikai: total % 60 };
}

/** Minutes from midnight of "HH:MM" or "HH:MM:SS" (the start of a range); null for other text. */
export function clockMinutes(text: string | undefined): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(text ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Turns a formatted clock time, and the same time in minutes, into the text to show. */
export type TimeLabel = (clockText: string, minutes: number | null) => string;

export const clockOnly: TimeLabel = text => text;

/** Shows naazhikai with the clock time beside it; the clock time alone when sunrise can't be read. */
export function naazhikaiLabel(sunriseTime: string | undefined): TimeLabel {
  const sunrise = clockMinutes(sunriseTime);
  if (sunrise === null) return clockOnly;
  return (text, minutes) => {
    if (minutes === null || !text) return text;
    const { naazhikai, vinaazhikai } = toNaazhikai(minutes, sunrise);
    return `${naazhikai} naazhikai ${vinaazhikai} vinaazhikai (${text})`;
  };
}

/** An event's "HH:MM:SS" or "start-end" time as the text to show. */
export function eventTimeLabel(time: string, format: '12' | '24', label: TimeLabel): string {
  return time.split('-').map(part => label(formatTime(part, format), clockMinutes(part))).join(' - ');
}
