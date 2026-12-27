// "The book speaks about this moment" (#215): the one verse, if any, that describes the sky now.
import { mod, moonFromSun, tithiSlice, type SkyMoment } from './skyMath';

export interface BookMoment {
  /** The verse. */
  id: string;
  words: string;
  note?: string;
}

/** Degrees to the nearer of 0° and 180°. */
const fromLine = (degrees: number) => Math.min(mod(degrees, 180), 180 - mod(degrees, 180));

/** At most one match: the conditions are in order, rarest first. */
export function bookMoment({ sun, moon, ayanamsa, rahu }: SkyMoment): BookMoment | null {
  const ahead = moonFromSun(sun, moon);
  // Ketu is opposite Rahu, so the distance to the line of the two is the distance to the nearer one.
  if (fromLine(ahead) <= 1 && fromLine(moon - ayanamsa - rahu) <= 1) return { id: '4.06', words: 'An eclipse may be near' };
  // the first degree of sidereal Karka (90°) or Makara (270°)
  if (mod(sun - ayanamsa - 90, 180) < 1) {
    return {
      id: '14.09',
      words: 'The Sun turns to its northern or southern course',
      note: 'The book uses sidereal Makara and Karka. The real solstice now comes about three weeks earlier.',
    };
  }
  if (ahead < 12 || ahead > 348) return { id: '10.01', words: 'The Moon is lost near the Sun' };
  // tithi 15 or 30
  if (tithiSlice(sun, moon) % 15 === 14) return { id: '14.14', words: 'The end of a paksha' };
  return null;
}
