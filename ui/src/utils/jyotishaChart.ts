// Where the planets go in the two Jyotisha box charts. Signs and houses are numbered 1-12, Aries is 1.
import type { SkySnapshot } from '../services/skyViewApi';
import { TITHI_EXPLANATIONS, TITHI_KEYS, NAKSHATRA_EXPLANATIONS } from '../data/nameExplanations';

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;

export type GrahaId =
  | 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'rahu' | 'ketu';

export const GRAHAS: { id: GrahaId; name: string; short: string }[] = [
  { id: 'sun', name: 'Sun (Surya)', short: 'Su' },
  { id: 'moon', name: 'Moon (Chandra)', short: 'Mo' },
  { id: 'mars', name: 'Mars (Mangala)', short: 'Ma' },
  { id: 'mercury', name: 'Mercury (Budha)', short: 'Me' },
  { id: 'jupiter', name: 'Jupiter (Guru)', short: 'Ju' },
  { id: 'venus', name: 'Venus (Shukra)', short: 'Ve' },
  { id: 'saturn', name: 'Saturn (Shani)', short: 'Sa' },
  { id: 'rahu', name: 'Rahu', short: 'Ra' },
  { id: 'ketu', name: 'Ketu', short: 'Ke' },
];

export interface Graha {
  id: GrahaId;
  name: string;
  short: string;
  longitude: number;
  sign: number;
  nakshatra: number;
  retrograde: boolean;
}

/** The nine grahas of a snapshot. Uranus and Neptune are not part of the chart. */
export function grahasOf(snapshot: SkySnapshot): Graha[] {
  return GRAHAS.flatMap(graha => {
    const p = graha.id === 'rahu' || graha.id === 'ketu'
      ? snapshot.nodes[graha.id]
      : snapshot.bodies.find(b => b.id === graha.id);
    return p
      ? [{ ...graha, longitude: p.sidereal_longitude, sign: p.sign, nakshatra: p.nakshatra, retrograde: p.retrograde }]
      : [];
  });
}

/** South Indian chart: each sign has a fixed cell of a 4x4 grid. Pisces is top-left, then clockwise. */
export function southIndianCell(sign: number): { row: number; column: number } {
  const cells = [
    [1, 2], [1, 3], [1, 4], [2, 4], [3, 4], [4, 4],
    [4, 3], [4, 2], [4, 1], [3, 1], [2, 1], [1, 1],
  ];
  const [row, column] = cells[sign - 1];
  return { row, column };
}

/** North Indian chart: houses stay, the lagna sign is house 1 and the others follow. */
export function northIndianHouse(sign: number, lagnaSign: number): number {
  return ((sign - lagnaSign + 12) % 12) + 1;
}

/** Index of the last snapshot at or before the time; the first one for earlier times. */
export function snapshotIndexAt(snapshots: { timestamp: string }[], timeMs: number): number {
  let index = 0;
  while (index + 1 < snapshots.length && Date.parse(snapshots[index + 1].timestamp) <= timeMs) index++;
  return index;
}

/** 1-30: a new tithi each time the Moon gains 12° on the Sun. */
export function tithiNumber(sunLongitude: number, moonLongitude: number): number {
  return Math.floor((((moonLongitude - sunLongitude) % 360 + 360) % 360) / 12) + 1;
}

export function tithiName(number: number): string {
  if (number === 30) return TITHI_EXPLANATIONS.amavasya.name;
  const name = TITHI_EXPLANATIONS[TITHI_KEYS[(number - 1) % 15]].name;
  if (number === 15) return name;
  return `${number < 15 ? 'Shukla' : 'Krishna'} ${name}`;
}

export function nakshatraName(number: number): string {
  return NAKSHATRA_EXPLANATIONS[number - 1]?.name ?? '';
}

/** Series steps: whole minutes, covering both ends, never more than the API's 288 snapshots. */
export function seriesSteps(startMs: number, endMs: number): { count: number; stepMinutes: number } {
  const minutes = (endMs - startMs) / 60_000;
  const stepMinutes = Math.max(1, Math.ceil(minutes / 287));
  return { count: Math.ceil(minutes / stepMinutes) + 1, stepMinutes };
}
