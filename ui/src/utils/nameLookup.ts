import {
  KARANA_EXPLANATIONS, MONTH_EXPLANATIONS, NAKSHATRA_EXPLANATIONS, TITHI_EXPLANATIONS, TITHI_KEYS,
  VARA_EXPLANATIONS, YOGA_EXPLANATIONS,
  type MonthExplanation, type NakshatraExplanation, type NameExplanation, type NumberedExplanation, type TithiKey,
  type VaraKey,
} from '../data/nameExplanations';

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]+/g) ?? [];

// Spellings seen in astronomy/tithi.go (TithiNames, TraditionalTithiNames) plus common variants.
const TITHI_ALIASES: Record<string, TithiKey> = {
  pratipada: 'pratipada', pratipad: 'pratipada', prathama: 'pratipada',
  dwitiya: 'dwitiya', dvitiya: 'dwitiya', dvithiya: 'dwitiya', dwithiya: 'dwitiya',
  tritiya: 'tritiya', thuthiya: 'tritiya', thritiya: 'tritiya',
  chaturthi: 'chaturthi', chathurthi: 'chaturthi',
  panchami: 'panchami',
  shashthi: 'shashthi', shasthi: 'shashthi', shashti: 'shashthi', sashti: 'shashthi',
  saptami: 'saptami', sapthami: 'saptami',
  ashtami: 'ashtami',
  navami: 'navami',
  dashami: 'dashami', dasami: 'dashami',
  ekadashi: 'ekadashi', ekadasi: 'ekadashi',
  dwadashi: 'dwadashi', dvadashi: 'dwadashi', dvadasi: 'dwadashi', dwadasi: 'dwadashi',
  trayodashi: 'trayodashi', thrayodashi: 'trayodashi', trayodasi: 'trayodashi',
  chaturdashi: 'chaturdashi', chathurdashi: 'chaturdashi', chaturdasi: 'chaturdashi',
  purnima: 'purnima', pournima: 'purnima', poornima: 'purnima', purnami: 'purnima',
  amavasya: 'amavasya', amavasai: 'amavasya', amavasi: 'amavasya', amavas: 'amavasya',
};

const SHUKLA = new Set(['shukla', 'shukl', 'sukla', 'shuddha', 'shuklapaksha']);
const KRISHNA = new Set(['krishna', 'krishn', 'krsna', 'bahula', 'krishnapaksha']);

export type Paksha = 'shukla' | 'krishna';

export interface TithiMatch {
  key: TithiKey;
  entry: NameExplanation;
  /** From the name ("Krishna Chaturthi", "... - Krishna Paksha Day 4"); Purnima and Amavasya imply one. */
  paksha?: Paksha;
  /** 1..15 within its half. */
  position: number;
  /** 1..30 through the lunar month, when the half is known. */
  number?: number;
}

/** Finds the tithi in an API name such as "Krishna Chaturthi", "Chathurthi - Krishna Paksha Day 4 (Purnimanta)" or "Purnima". */
export function lookupTithi(text: string | undefined, tithiNumber?: number): TithiMatch | null {
  if (!text) return null;
  let key: TithiKey | undefined;
  let paksha: Paksha | undefined;
  for (const w of words(text)) {
    if (!paksha && SHUKLA.has(w)) paksha = 'shukla';
    else if (!paksha && KRISHNA.has(w)) paksha = 'krishna';
    else if (!key && TITHI_ALIASES[w]) key = TITHI_ALIASES[w];
  }
  if (!key) {
    // A localized name is not in the aliases; the number (1..30) or "Paksha Day N" says which tithi it is.
    const day = Number(/Paksha Day (\d+)/.exec(text)?.[1]);
    const inHalf = tithiNumber ? ((tithiNumber - 1) % 15) + 1 : day;
    if (tithiNumber) paksha = tithiNumber > 15 ? 'krishna' : 'shukla';
    if (!paksha || !(inHalf >= 1 && inHalf <= 15)) return null;
    key = inHalf === 15 ? (paksha === 'krishna' ? 'amavasya' : 'purnima') : TITHI_KEYS[inHalf - 1];
  }
  if (key === 'purnima') paksha = 'shukla';
  if (key === 'amavasya') paksha = 'krishna';
  const position = key === 'amavasya' ? 15 : TITHI_KEYS.indexOf(key) + 1;
  const number = paksha ? position + (paksha === 'krishna' ? 15 : 0) : undefined;
  return { key, entry: TITHI_EXPLANATIONS[key], paksha, position, number };
}

const NAKSHATRA_ALIASES: Record<string, number> = {
  aswini: 1, ashvini: 1, mrigasira: 5, mrigasirsha: 5, mrugashira: 5, arudra: 6, thiruvadirai: 6,
  punarpusam: 7, pushyami: 8, poosam: 8, aslesha: 9, ayilyam: 9,
  svati: 15, visakha: 16, vishaka: 16, jyestha: 18, jyeshta: 18, moola: 19, mula: 19,
  sravana: 22, shravan: 22, dhanishtha: 23, dhanista: 23, satabhisha: 24, shatabhishak: 24,
  purvabhadra: 25, uttarabhadra: 26, purvaashadha: 20, uttaraashadha: 21,
  purvaphalguni: 11, uttaraphalguni: 12,
};

const NAKSHATRA_BY_NORM = new Map<string, NakshatraExplanation>(NAKSHATRA_EXPLANATIONS.map(n => [norm(n.name), n]));

/** The number in "பரணி (2)", only for a name with no Latin letters: localized names are found by number. */
const localizedNumber = (text: string) =>
  norm(text.replace(/\(.*?\)/g, '')) ? 0 : Number(/\((\d+)\)\s*$/.exec(text)?.[1] ?? 0);

/**
 * "name (number)" for one limb interval, as the summary fields are written. A karana interval counts
 * half-tithis (1-60); the summary counts karana names (1 Kintughna, 2-8 the repeating seven, 9-11).
 */
export function numberedName(kind: string, interval: { name: string; number?: number }): string {
  const n = interval.number;
  if (!n) return interval.name;
  const code = kind !== 'karana' ? n : n === 1 ? 1 : n >= 58 ? n - 49 : ((n - 2) % 7) + 2;
  return `${interval.name} (${code})`;
}

/** Finds the nakshatra in an API name such as "Uttara Bhadrapada (26)". */
export function lookupNakshatra(text: string | undefined): NakshatraExplanation | null {
  if (!text) return null;
  const name = norm(text.replace(/\(.*?\)/g, ''));
  const alias = NAKSHATRA_ALIASES[name];
  return NAKSHATRA_BY_NORM.get(name) ?? NAKSHATRA_EXPLANATIONS[(alias ?? localizedNumber(text)) - 1] ?? null;
}

const VARA_ALIASES: Record<string, VaraKey> = {
  sunday: 'sunday', ravivara: 'sunday', ravivasara: 'sunday', bhanuvasara: 'sunday', ravivar: 'sunday',
  monday: 'monday', somavara: 'monday', somavasara: 'monday', indavasara: 'monday', somvar: 'monday',
  tuesday: 'tuesday', mangalavara: 'tuesday', mangalavasara: 'tuesday', bhaumavasara: 'tuesday', mangalvar: 'tuesday',
  wednesday: 'wednesday', budhavara: 'wednesday', budhavasara: 'wednesday', saumyavasara: 'wednesday', budhvar: 'wednesday',
  thursday: 'thursday', guruvara: 'thursday', guruvasara: 'thursday', brihaspativara: 'thursday', brihaspatevara: 'thursday', guruvar: 'thursday',
  friday: 'friday', shukravara: 'friday', shukravasara: 'friday', bhrguvasara: 'friday', shukravar: 'friday',
  saturday: 'saturday', shanivara: 'saturday', shanivasara: 'saturday', sthiravasara: 'saturday', shanivar: 'saturday',
};

export interface VaraMatch {
  key: VaraKey;
  entry: NameExplanation;
}

/** Finds the weekday in "Monday", "Somavara" or "Monday (Moon)". */
export function lookupVara(text: string | undefined): VaraMatch | null {
  if (!text) return null;
  for (const w of words(text)) {
    const key = VARA_ALIASES[w];
    if (key) return { key, entry: VARA_EXPLANATIONS[key] };
  }
  return null;
}

/** Finds a lunar month in "Margashirsha" or "Adhika Jyeshtha". */
export function lookupMonth(text: string | undefined): MonthExplanation | null {
  if (!text) return null;
  const name = norm(text.replace(/^Adhika /, ''));
  return MONTH_EXPLANATIONS.find(m => norm(m.name) === name) ?? null;
}

const byName = <T extends NameExplanation>(list: T[], aliases: Record<string, string>, text: string | undefined): T | null => {
  if (!text) return null;
  const name = norm(text.replace(/\(.*?\)/g, ''));
  return list.find(e => norm(e.name) === (aliases[name] ?? name)) ?? null;
};

/** Finds the yoga in an API name such as "Variyana (18)". */
export function lookupYoga(text: string | undefined): NumberedExplanation | null {
  return byName(YOGA_EXPLANATIONS, { variyan: 'variyana' }, text)
    ?? YOGA_EXPLANATIONS[localizedNumber(text ?? '') - 1] ?? null;
}

/** Finds the karana in an API name such as "Bava (2)". */
export function lookupKarana(text: string | undefined): NameExplanation | null {
  // KARANA_EXPLANATIONS holds numbers 2-11 first and 1 (Kintughna) last.
  const code = localizedNumber(text ?? '');
  return byName(KARANA_EXPLANATIONS, { kimstughna: 'kintughna' }, text)
    ?? KARANA_EXPLANATIONS[code === 1 ? 10 : code - 2] ?? null;
}
