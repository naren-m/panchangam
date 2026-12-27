// Names of the angas, grahas and rashis in English, Hindi (Devanagari) and Tamil.
import { lookupKarana, lookupNakshatra, lookupTithi, lookupVara, lookupYoga, norm } from '../utils/nameLookup';

export type NameKind = 'tithi' | 'nakshatra' | 'yoga' | 'karana' | 'vara' | 'graha' | 'rashi';

/** [English, Hindi, Tamil] */
type Row = [string, string, string];

// The 14 names both halves share.
const TITHI_DAYS: Row[] = [
  ['Pratipada', 'प्रतिपदा', 'பிரதமை'],
  ['Dwitiya', 'द्वितीया', 'துவிதியை'],
  ['Tritiya', 'तृतीया', 'திருதியை'],
  ['Chaturthi', 'चतुर्थी', 'சதுர்த்தி'],
  ['Panchami', 'पंचमी', 'பஞ்சமி'],
  ['Shashthi', 'षष्ठी', 'சஷ்டி'],
  ['Saptami', 'सप्तमी', 'சப்தமி'],
  ['Ashtami', 'अष्टमी', 'அஷ்டமி'],
  ['Navami', 'नवमी', 'நவமி'],
  ['Dashami', 'दशमी', 'தசமி'],
  ['Ekadashi', 'एकादशी', 'ஏகாதசி'],
  ['Dwadashi', 'द्वादशी', 'துவாதசி'],
  ['Trayodashi', 'त्रयोदशी', 'திரயோதசி'],
  ['Chaturdashi', 'चतुर्दशी', 'சதுர்த்தசி'],
];

const PURNIMA: Row = ['Purnima', 'पूर्णिमा', 'பௌர்ணமி'];
const AMAVASYA: Row = ['Amavasya', 'अमावस्या', 'அமாவாசை'];

const inHalf = ([en, hi, ta]: Row): Row => [`Shukla ${en}`, `शुक्ल ${hi}`, `வளர்பிறை ${ta}`];
const inDarkHalf = ([en, hi, ta]: Row): Row => [`Krishna ${en}`, `कृष्ण ${hi}`, `தேய்பிறை ${ta}`];

/** Tithi 1 to 30: the waxing half ends at Purnima, the waning half at Amavasya. */
const TITHIS: Row[] = [...TITHI_DAYS.map(inHalf), PURNIMA, ...TITHI_DAYS.map(inDarkHalf), AMAVASYA];

const NAKSHATRAS: Row[] = [
  ['Ashwini', 'अश्विनी', 'அசுவினி'],
  ['Bharani', 'भरणी', 'பரணி'],
  ['Krittika', 'कृत्तिका', 'கார்த்திகை'],
  ['Rohini', 'रोहिणी', 'ரோகிணி'],
  ['Mrigashira', 'मृगशिरा', 'மிருகசீரிடம்'],
  ['Ardra', 'आर्द्रा', 'திருவாதிரை'],
  ['Punarvasu', 'पुनर्वसु', 'புனர்பூசம்'],
  ['Pushya', 'पुष्य', 'பூசம்'],
  ['Ashlesha', 'आश्लेषा', 'ஆயில்யம்'],
  ['Magha', 'मघा', 'மகம்'],
  ['Purva Phalguni', 'पूर्व फाल्गुनी', 'பூரம்'],
  ['Uttara Phalguni', 'उत्तर फाल्गुनी', 'உத்திரம்'],
  ['Hasta', 'हस्त', 'அஸ்தம்'],
  ['Chitra', 'चित्रा', 'சித்திரை'],
  ['Swati', 'स्वाति', 'சுவாதி'],
  ['Vishakha', 'विशाखा', 'விசாகம்'],
  ['Anuradha', 'अनुराधा', 'அனுஷம்'],
  ['Jyeshtha', 'ज्येष्ठा', 'கேட்டை'],
  ['Mula', 'मूल', 'மூலம்'],
  ['Purva Ashadha', 'पूर्वाषाढ़ा', 'பூராடம்'],
  ['Uttara Ashadha', 'उत्तराषाढ़ा', 'உத்திராடம்'],
  ['Shravana', 'श्रवण', 'திருவோணம்'],
  ['Dhanishta', 'धनिष्ठा', 'அவிட்டம்'],
  ['Shatabhisha', 'शतभिषा', 'சதயம்'],
  ['Purva Bhadrapada', 'पूर्व भाद्रपद', 'பூரட்டாதி'],
  ['Uttara Bhadrapada', 'उत्तर भाद्रपद', 'உத்திரட்டாதி'],
  ['Revati', 'रेवती', 'ரேவதி'],
];

const YOGAS: Row[] = [
  ['Vishkambha', 'विष्कम्भ', 'விஷ்கம்பம்'],
  ['Priti', 'प्रीति', 'பிரீதி'],
  ['Ayushman', 'आयुष्मान', 'ஆயுஷ்மான்'],
  ['Saubhagya', 'सौभाग्य', 'சௌபாக்கியம்'],
  ['Shobhana', 'शोभन', 'சோபனம்'],
  ['Atiganda', 'अतिगण्ड', 'அதிகண்டம்'],
  ['Sukarma', 'सुकर्मा', 'சுகர்மம்'],
  ['Dhriti', 'धृति', 'திருதி'],
  ['Shula', 'शूल', 'சூலம்'],
  ['Ganda', 'गण्ड', 'கண்டம்'],
  ['Vriddhi', 'वृद्धि', 'விருத்தி'],
  ['Dhruva', 'ध्रुव', 'துருவம்'],
  ['Vyaghata', 'व्याघात', 'வியாகாதம்'],
  ['Harshana', 'हर्षण', 'ஹர்ஷணம்'],
  ['Vajra', 'वज्र', 'வஜ்ரம்'],
  ['Siddhi', 'सिद्धि', 'சித்தி'],
  ['Vyatipata', 'व्यतीपात', 'வியதீபாதம்'],
  ['Variyana', 'वरीयान', 'வரீயான்'],
  ['Parigha', 'परिघ', 'பரிகம்'],
  ['Shiva', 'शिव', 'சிவம்'],
  ['Siddha', 'सिद्ध', 'சித்தம்'],
  ['Sadhya', 'साध्य', 'சாத்தியம்'],
  ['Shubha', 'शुभ', 'சுபம்'],
  ['Shukla', 'शुक्ल', 'சுப்பிரம்'],
  ['Brahma', 'ब्रह्म', 'பிராம்மம்'],
  ['Indra', 'इन्द्र', 'ஐந்திரம்'],
  ['Vaidhriti', 'वैधृति', 'வைதிருதி'],
];

const KARANAS: Row[] = [
  ['Bava', 'बव', 'பவம்'],
  ['Balava', 'बालव', 'பாலவம்'],
  ['Kaulava', 'कौलव', 'கௌலவம்'],
  ['Taitila', 'तैतिल', 'தைதுலம்'],
  ['Gara', 'गर', 'கரசை'],
  ['Vanija', 'वणिज', 'வணிசை'],
  ['Vishti', 'विष्टि', 'பத்திரை'],
  ['Shakuni', 'शकुनि', 'சகுனி'],
  ['Chatushpada', 'चतुष्पाद', 'சதுஷ்பாதம்'],
  ['Naga', 'नाग', 'நாகவம்'],
  ['Kintughna', 'किंस्तुघ्न', 'கிம்ஸ்துக்கினம்'],
];

const VARAS: Row[] = [
  ['Sunday', 'रविवार', 'ஞாயிற்றுக்கிழமை'],
  ['Monday', 'सोमवार', 'திங்கட்கிழமை'],
  ['Tuesday', 'मंगलवार', 'செவ்வாய்க்கிழமை'],
  ['Wednesday', 'बुधवार', 'புதன்கிழமை'],
  ['Thursday', 'गुरुवार', 'வியாழக்கிழமை'],
  ['Friday', 'शुक्रवार', 'வெள்ளிக்கிழமை'],
  ['Saturday', 'शनिवार', 'சனிக்கிழமை'],
];

const GRAHAS: Row[] = [
  ['Surya', 'सूर्य', 'சூரியன்'],
  ['Chandra', 'चंद्र', 'சந்திரன்'],
  ['Mangala', 'मंगल', 'செவ்வாய்'],
  ['Budha', 'बुध', 'புதன்'],
  ['Guru', 'गुरु', 'குரு'],
  ['Shukra', 'शुक्र', 'சுக்கிரன்'],
  ['Shani', 'शनि', 'சனி'],
  ['Rahu', 'राहु', 'ராகு'],
  ['Ketu', 'केतु', 'கேது'],
];

const RASHIS: Row[] = [
  ['Mesha', 'मेष', 'மேஷம்'],
  ['Vrishabha', 'वृषभ', 'ரிஷபம்'],
  ['Mithuna', 'मिथुन', 'மிதுனம்'],
  ['Karka', 'कर्क', 'கடகம்'],
  ['Simha', 'सिंह', 'சிம்மம்'],
  ['Kanya', 'कन्या', 'கன்னி'],
  ['Tula', 'तुला', 'துலாம்'],
  ['Vrischika', 'वृश्चिक', 'விருச்சிகம்'],
  ['Dhanu', 'धनु', 'தனுசு'],
  ['Makara', 'मकर', 'மகரம்'],
  ['Kumbha', 'कुम्भ', 'கும்பம்'],
  ['Meena', 'मीन', 'மீனம்'],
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
 * The Hindi or Tamil form of an English name from the API or the UI. A trailing number such as "(26)" is kept,
 * except on a tithi. `number` (1-30) gives the half of a tithi whose name does not say it.
 * Returns the input unchanged for an unknown name or any other locale.
 */
export function getLocalizedName(kind: NameKind, englishName: string, locale: string, number?: number): string {
  const column = locale === 'hi' ? 1 : locale === 'ta' ? 2 : null;
  const row = column && findRow(kind, englishName, number);
  if (!column || !row) return englishName;
  const suffix = kind === 'tithi' ? '' : englishName.match(/\s*\(\d+\)$/)?.[0] ?? '';
  return row[column] + suffix;
}
