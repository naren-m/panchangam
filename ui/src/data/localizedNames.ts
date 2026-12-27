// Names of the angas, grahas and rashis in English and Telugu. No Telugu reader has checked the Telugu names yet.
import { lookupKarana, lookupNakshatra, lookupTithi, lookupVara, lookupYoga, norm } from '../utils/nameLookup';

export type NameKind = 'tithi' | 'nakshatra' | 'yoga' | 'karana' | 'vara' | 'graha' | 'rashi';

/** [English, Telugu] */
type Row = [string, string];

// The 14 names both halves share.
const TITHI_DAYS: Row[] = [
  ['Pratipada', 'పాడ్యమి'],
  ['Dwitiya', 'విదియ'],
  ['Tritiya', 'తదియ'],
  ['Chaturthi', 'చవితి'],
  ['Panchami', 'పంచమి'],
  ['Shashthi', 'షష్ఠి'],
  ['Saptami', 'సప్తమి'],
  ['Ashtami', 'అష్టమి'],
  ['Navami', 'నవమి'],
  ['Dashami', 'దశమి'],
  ['Ekadashi', 'ఏకాదశి'],
  ['Dwadashi', 'ద్వాదశి'],
  ['Trayodashi', 'త్రయోదశి'],
  ['Chaturdashi', 'చతుర్దశి'],
];

const PURNIMA: Row = ['Purnima', 'పౌర్ణమి'];
const AMAVASYA: Row = ['Amavasya', 'అమావాస్య'];

const inHalf = ([en, te]: Row): Row => [`Shukla ${en}`, `శుక్ల ${te}`];
const inDarkHalf = ([en, te]: Row): Row => [`Krishna ${en}`, `బహుళ ${te}`];

/** Tithi 1 to 30: the waxing half ends at Purnima, the waning half at Amavasya. */
const TITHIS: Row[] = [...TITHI_DAYS.map(inHalf), PURNIMA, ...TITHI_DAYS.map(inDarkHalf), AMAVASYA];

const NAKSHATRAS: Row[] = [
  ['Ashwini', 'అశ్విని'],
  ['Bharani', 'భరణి'],
  ['Krittika', 'కృత్తిక'],
  ['Rohini', 'రోహిణి'],
  ['Mrigashira', 'మృగశిర'],
  ['Ardra', 'ఆర్ద్ర'],
  ['Punarvasu', 'పునర్వసు'],
  ['Pushya', 'పుష్యమి'],
  ['Ashlesha', 'ఆశ్లేష'],
  ['Magha', 'మఖ'],
  ['Purva Phalguni', 'పుబ్బ'],
  ['Uttara Phalguni', 'ఉత్తర'],
  ['Hasta', 'హస్త'],
  ['Chitra', 'చిత్త'],
  ['Swati', 'స్వాతి'],
  ['Vishakha', 'విశాఖ'],
  ['Anuradha', 'అనూరాధ'],
  ['Jyeshtha', 'జ్యేష్ఠ'],
  ['Mula', 'మూల'],
  ['Purva Ashadha', 'పూర్వాషాఢ'],
  ['Uttara Ashadha', 'ఉత్తరాషాఢ'],
  ['Shravana', 'శ్రవణం'],
  ['Dhanishta', 'ధనిష్ఠ'],
  ['Shatabhisha', 'శతభిషం'],
  ['Purva Bhadrapada', 'పూర్వాభాద్ర'],
  ['Uttara Bhadrapada', 'ఉత్తరాభాద్ర'],
  ['Revati', 'రేవతి'],
];

const YOGAS: Row[] = [
  ['Vishkambha', 'విష్కంభం'],
  ['Priti', 'ప్రీతి'],
  ['Ayushman', 'ఆయుష్మాన్'],
  ['Saubhagya', 'సౌభాగ్యం'],
  ['Shobhana', 'శోభనం'],
  ['Atiganda', 'అతిగండం'],
  ['Sukarma', 'సుకర్మ'],
  ['Dhriti', 'ధృతి'],
  ['Shula', 'శూలం'],
  ['Ganda', 'గండం'],
  ['Vriddhi', 'వృద్ధి'],
  ['Dhruva', 'ధ్రువం'],
  ['Vyaghata', 'వ్యాఘాతం'],
  ['Harshana', 'హర్షణం'],
  ['Vajra', 'వజ్రం'],
  ['Siddhi', 'సిద్ధి'],
  ['Vyatipata', 'వ్యతీపాతం'],
  ['Variyana', 'వరీయాన్'],
  ['Parigha', 'పరిఘం'],
  ['Shiva', 'శివం'],
  ['Siddha', 'సిద్ధం'],
  ['Sadhya', 'సాధ్యం'],
  ['Shubha', 'శుభం'],
  ['Shukla', 'శుక్లం'],
  ['Brahma', 'బ్రహ్మం'],
  ['Indra', 'ఐంద్రం'],
  ['Vaidhriti', 'వైధృతి'],
];

const KARANAS: Row[] = [
  ['Bava', 'బవ'],
  ['Balava', 'బాలవ'],
  ['Kaulava', 'కౌలవ'],
  ['Taitila', 'తైతిల'],
  ['Gara', 'గరజి'],
  ['Vanija', 'వణిజ'],
  ['Vishti', 'విష్టి'],
  ['Shakuni', 'శకుని'],
  ['Chatushpada', 'చతుష్పాత్'],
  ['Naga', 'నాగవం'],
  ['Kintughna', 'కింస్తుఘ్నం'],
];

const VARAS: Row[] = [
  ['Sunday', 'ఆదివారం'],
  ['Monday', 'సోమవారం'],
  ['Tuesday', 'మంగళవారం'],
  ['Wednesday', 'బుధవారం'],
  ['Thursday', 'గురువారం'],
  ['Friday', 'శుక్రవారం'],
  ['Saturday', 'శనివారం'],
];

const GRAHAS: Row[] = [
  ['Surya', 'సూర్యుడు'],
  ['Chandra', 'చంద్రుడు'],
  ['Mangala', 'కుజుడు'],
  ['Budha', 'బుధుడు'],
  ['Guru', 'గురుడు'],
  ['Shukra', 'శుక్రుడు'],
  ['Shani', 'శని'],
  ['Rahu', 'రాహువు'],
  ['Ketu', 'కేతువు'],
];

const RASHIS: Row[] = [
  ['Mesha', 'మేషం'],
  ['Vrishabha', 'వృషభం'],
  ['Mithuna', 'మిథునం'],
  ['Karka', 'కర్కాటకం'],
  ['Simha', 'సింహం'],
  ['Kanya', 'కన్య'],
  ['Tula', 'తుల'],
  ['Vrischika', 'వృశ్చికం'],
  ['Dhanu', 'ధనుస్సు'],
  ['Makara', 'మకరం'],
  ['Kumbha', 'కుంభం'],
  ['Meena', 'మీనం'],
];

export const NAME_TABLES: Record<NameKind, Row[]> = {
  tithi: TITHIS, nakshatra: NAKSHATRAS, yoga: YOGAS, karana: KARANAS, vara: VARAS, graha: GRAHAS, rashi: RASHIS,
};

// Other names and spellings, in the normal form of `norm`.
const GRAHA_ALIASES: Record<string, string> = {
  sun: 'surya', moon: 'chandra', soma: 'chandra', mars: 'mangala', mangal: 'mangala', kuja: 'mangala',
  mercury: 'budha', budh: 'budha', jupiter: 'guru', brihaspati: 'guru', venus: 'shukra', saturn: 'shani', sani: 'shani',
};

const RASHI_ALIASES: Record<string, string> = {
  aries: 'mesha', taurus: 'vrishabha', vrishabh: 'vrishabha', gemini: 'mithuna', cancer: 'karka', karkata: 'karka',
  karkataka: 'karka', leo: 'simha', virgo: 'kanya', libra: 'tula', thula: 'tula', scorpio: 'vrischika',
  vrishchika: 'vrischika', sagittarius: 'dhanu', dhanus: 'dhanu', capricorn: 'makara', aquarius: 'kumbha',
  pisces: 'meena', mina: 'meena',
};

const byEnglish = (rows: Row[], name: string | undefined) => rows.find(([en]) => norm(en) === name);

function findRow(kind: NameKind, name: string, number: number | undefined): Row | undefined {
  const bare = norm(name.replace(/\(.*?\)/g, ''));
  switch (kind) {
    case 'tithi': {
      const match = lookupTithi(name);
      if (!match) return undefined;
      const n = match.number ?? number;
      if (n) return TITHIS[n - 1];
      // The half is not known, so the name goes without it.
      return TITHI_DAYS[match.position - 1];
    }
    case 'nakshatra': {
      const entry = lookupNakshatra(name);
      return entry ? NAKSHATRAS[entry.number - 1] : undefined;
    }
    case 'yoga': return byEnglish(YOGAS, norm(lookupYoga(name)?.name ?? ''));
    case 'karana': return byEnglish(KARANAS, norm(lookupKarana(name)?.name ?? ''));
    case 'vara': return byEnglish(VARAS, lookupVara(name)?.key);
    case 'graha': return byEnglish(GRAHAS, GRAHA_ALIASES[bare] ?? bare);
    case 'rashi': return byEnglish(RASHIS, RASHI_ALIASES[bare] ?? bare);
  }
}

/**
 * The Telugu form of an English name from the API or the UI. A trailing number such as "(26)" is kept,
 * except on a tithi. `number` (1-30) gives the half of a tithi whose name does not say it.
 * Returns the input unchanged for an unknown name or any other locale.
 */
export function getLocalizedName(kind: NameKind, englishName: string, locale: string, number?: number): string {
  const row = locale === 'te' ? findRow(kind, englishName, number) : undefined;
  if (!row) return englishName;
  const suffix = kind === 'tithi' ? '' : englishName.match(/\s*\(\d+\)$/)?.[0] ?? '';
  return row[1] + suffix;
}
