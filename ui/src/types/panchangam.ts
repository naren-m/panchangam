export interface PanchangamData {
  date: string;
  tithi: string;
  tithi_start_time?: string;
  nakshatra: string;
  yoga: string;
  karana: string;
  sunrise_time: string;
  sunset_time: string;
  moonrise_time?: string;
  moonset_time?: string;
  events: Event[];
  festivals?: string[];
  /** What each main festival is and how its day is found. Absent on older APIs. */
  festival_info?: FestivalInfo[];
  lunar_month?: LunarMonth;
  /** The month as the chosen region names it. Only for regions that have their own naming. */
  regional_month?: RegionalMonth;
  vara: string;
  planetary_ruler: string;
  /** IANA name of the place's time zone, when the API sends it. */
  timezone?: string;
  /** When each tithi, nakshatra, yoga and karana changes. Absent on older APIs. */
  limb_intervals?: LimbInterval[];
  /** The 30 muhurtas of the day. Absent on older APIs. */
  muhurtas?: Muhurta[];
}

export interface RegionalMonth {
  name: string;
  calendar: string;
  convention: string;
}

export interface FestivalInfo {
  name: string;
  what: string;
  how: string;
}

export interface LimbInterval {
  kind: string;
  number: number;
  name: string;
  /** RFC 3339 with the place's local offset. */
  start: string;
  end: string;
}

export interface Muhurta {
  number: number;
  name: string;
  is_night: boolean;
  start: string;
  end: string;
}

export interface Event {
  name: string;
  time: string;
  event_type: 
    | 'SUNRISE' | 'SUNSET' 
    | 'MOONRISE' | 'MOONSET' | 'MOON_PHASE'
    | 'RAHU_KALAM' | 'YAMAGANDAM' | 'GULIKA_KALAM' | 'ABHIJIT_MUHURTA'
    | 'MUHURTA' | 'ABHIJIT' | 'BRAHMA_MUHURTA' | 'GODHULI'
    | 'TITHI' | 'NAKSHATRA' | 'YOGA' | 'KARANA' | 'VARA'
    | 'FESTIVAL';
  quality: 'auspicious' | 'inauspicious' | 'neutral';
}

export interface Location {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  region: string;
  country?: string;
  /** A birth place in the sky window: nothing asked about it is kept on the device. */
  personal?: boolean;
}

export interface Settings {
  calculation_method: 'Drik';
  calendar_system?: 'purnimanta' | 'amanta' | 'lunar' | 'solar';
  locale: 'en' | 'te' | 'hi' | 'ta' | 'ml' | 'bn' | 'gu' | 'mr';
  region: string;
  time_format: '12' | '24';
  /** Also show day-detail times as naazhikai from sunrise. Off when absent. */
  naazhikai?: boolean;
  location: Location;
}

export interface GetPanchangamRequest {
  date: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  region?: string;
  calculation_method?: Settings['calculation_method'];
  calendar_system?: string;
  locale?: Settings['locale'];
  /** A birth sky: not sent, but the browser keeps no copy of the answer. */
  personal?: boolean;
}

/** The lunar month, counted to the new moon (amanta) and, as in North India, to the full moon (purnimanta). */
export interface LunarMonth {
  amanta: string;
  purnimanta: string;
  /** Nakshatra (1-27) of the Moon at each month's full moon. */
  amanta_full_moon_nakshatra?: number;
  purnimanta_full_moon_nakshatra?: number;
}
