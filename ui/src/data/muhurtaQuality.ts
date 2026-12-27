// Good and bad muhurtas, keyed by the muhurta number the API sends:
// 1-15 are the day muhurtas and 16-30 the night muhurtas.
//
// Both citations were written from memory and have not been compared with a
// printed edition. Their source strings say "unverified", and the UI shows them
// as written. Keep the label until the text is checked (issue #253).

export interface MuhurtaQuality {
  quality: 'good' | 'bad';
  source: string;
}

/**
 * The quality a muhurta has on every weekday. A muhurta with no entry is
 * unmarked, because we have no named source for it. Do not add one without a
 * text and a chapter or verse.
 */
export const MUHURTA_QUALITY: Partial<Record<number, MuhurtaQuality>> = {
  // 29 is the 14th night muhurta, the Brahma muhurta. The verse advises rising
  // in it: "brahme muhurta uttisthet svastho raksartham ayusah".
  29: { quality: 'good', source: 'Vagbhata, Ashtanga Hridayam, Sutrasthana 2.1 (unverified)' },
};

/**
 * Durmuhurtam muhurta numbers by weekday, 0 = Sunday.
 *
 * Source: Daivajna Rama, Muhurta Chintamani, Vivaha Prakarana (verse number and
 * translated edition not recorded):
 *   "ravavaryama brahmaraksasca some kuje vahnipitrye budhe cabhijit syat |
 *    gurau toyaraksau bhrgau brahmapitrye sanavisasarpau muhurta nisiddhah ||"
 * The verse names each muhurta by its lord. Tuesday's "vahni" is read as the
 * 7th night muhurta (22); all the others are day muhurtas.
 */
export const DURMUHURTAM_BY_WEEKDAY: readonly (readonly number[])[] = [
  [14], // Sunday: Aryaman
  [9, 12], // Monday: Brahma, Rakshas
  [4, 22], // Tuesday: Pitri, Vahni
  [8], // Wednesday: Abhijit
  [6, 12], // Thursday: water, Rakshas
  [4, 9], // Friday: Pitri, Brahma
  [1, 2], // Saturday: Isha, Sarpa
];

export const DURMUHURTAM_SOURCE = 'Muhurta Chintamani, Vivaha Prakarana (unverified)';

/** Durmuhurtam numbers for a local calendar date, YYYY-MM-DD; none if it can't be read. */
export function durmuhurtamNumbers(dateKey: string): readonly number[] {
  const [y, m, d] = dateKey.split('-').map(Number);
  return DURMUHURTAM_BY_WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? [];
}
