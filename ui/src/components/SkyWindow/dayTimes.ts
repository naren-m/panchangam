// The parts of the panchangam day and its times to know, from the day's own data (#301).
import { DAY_PARTS, type DayPart } from '../../data/dinakarma';
import { durmuhurtamNumbers } from '../../data/muhurtaQuality';
import type { Event, PanchangamData } from '../../types/panchangam';

export interface TimedPart extends DayPart {
  start: number;
  end: number;
}

/** A named time of the day. `avoid` is undefined where tradition has no view on new work. */
export interface KnownTime {
  name: string;
  start: number;
  end: number;
  avoid?: boolean;
  /** What tradition holds, for the widget. */
  says: string;
}

export interface DayTimes {
  sunrise: number;
  parts: TimedPart[];
  times: KnownTime[];
}

const NOTHING_NEW = 'Tradition starts nothing new now. Work under way goes on.';
const EIGHTHS: [Event['event_type'], string, string][] = [
  ['RAHU_KALAM', 'Rahu Kalam', NOTHING_NEW],
  ['YAMAGANDAM', 'Yamagandam', NOTHING_NEW],
  ['GULIKA_KALAM', 'Gulika Kalam', 'Many avoid starting what they would not want repeated.'],
];
const WEDNESDAY = 3;
const ABHIJIT = 8;
/** The 8th muhurta of the night, which midnight falls in. */
const NISHITA = 23;

const seconds = (clock: string) => clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/** Null for a day without its 30 muhurtas, such as the offline placeholder. */
export function dayTimes(day: PanchangamData): DayTimes | null {
  if (day.muhurtas?.length !== 30) return null;
  const muhurtas = day.muhurtas.map(({ start, end }) => ({ start: Date.parse(start), end: Date.parse(end) }));
  const muhurta = (number: number) => muhurtas[number - 1];
  const sunrise = muhurtas[0].start, sunset = muhurtas[14].end;
  // the API gives these a start only; each is an eighth of the daylight
  const eighths = EIGHTHS.flatMap(([type, name, says]): KnownTime[] => {
    const event = (day.events ?? []).find(({ event_type }) => event_type === type);
    if (!event) return [];
    const start = sunrise + (seconds(event.time) - seconds(day.sunrise_time)) * 1000;
    return [{ name, start, end: start + (sunset - sunrise) / 8, avoid: true, says }];
  });
  const wednesday = new Date(day.date).getUTCDay() === WEDNESDAY;
  return {
    sunrise,
    parts: DAY_PARTS.map(part => ({ ...part, start: muhurtas[part.from].start, end: muhurtas[part.to - 1].end })),
    times: [
      ...eighths,
      {
        name: 'Abhijit Muhurta', ...muhurta(ABHIJIT), avoid: wednesday,
        says: wednesday ? 'Good on most days, often skipped on Wednesday.' : 'Held to be good for starting work.',
      },
      ...durmuhurtamNumbers(day.date).map(number => (
        { name: 'Durmuhurtam', ...muhurta(number), avoid: true, says: 'A time to avoid for weddings and new starts.' })),
      { name: 'Nishita', ...muhurta(NISHITA), says: 'The middle of the night, the hour of the Shivaratri puja.' },
    ].sort((a, b) => a.start - b.start),
  };
}

/** What runs at `ms`. Night's end and the next sunrise can be a second apart, so past the last part is still the last. */
export const runningAt = <T extends { start: number; end: number }>(spans: T[], ms: number) =>
  spans.filter(({ start, end }) => ms >= start && ms < end);
export const partAt = ({ parts }: DayTimes, ms: number) => runningAt(parts, ms)[0] ?? parts[parts.length - 1];
