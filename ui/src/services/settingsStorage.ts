// Saved preferences live only in this browser. The calendar system has its own key
// (calendarSystemStorage), and the calculation method is not saved: only Drik is supported.
import type { Location, Settings } from '../types/panchangam';
import { isValidTimezone } from './birthdayStorage';
import { isBuiltIn, loadZoneLookup } from './placeZone';

export const STORAGE_KEY = 'panchangam.settings.v1';

// A Record so that the compiler asks for an entry when Settings gains a locale.
const LOCALES: Record<Settings['locale'], true> = {
  en: true, te: true, hi: true, ta: true, ml: true, bn: true, gu: true, mr: true,
};

const isLocale = (value: unknown): value is Settings['locale'] =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALES, value);

const inRange = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;

/** A place is used whole or not at all, so a saved name is never shown with other coordinates. */
function toLocation(value: unknown): Location | undefined {
  const raw = value as Partial<Location> | null | undefined;
  if (
    !raw ||
    typeof raw.name !== 'string' || !raw.name ||
    !inRange(raw.latitude, 90) ||
    !inRange(raw.longitude, 180) ||
    typeof raw.timezone !== 'string' || !isValidTimezone(raw.timezone) ||
    typeof raw.region !== 'string'
  ) {
    return undefined;
  }
  const { name, latitude, longitude, timezone, region } = raw;
  return { name, latitude, longitude, timezone, region };
}

type StoredSettings = Partial<Record<keyof Settings, unknown>> & {
  /** Set since #290. Without it, the place's zone may be a guess from an older version. */
  zone_checked?: unknown;
};

function readStored(): StoredSettings | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function writeStored(settings: StoredSettings): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

/** The defaults, with each saved field that is valid put over them. */
export function loadSettings(defaults: Settings): Settings {
  const raw = readStored();
  if (!raw) return defaults;
  return {
    ...defaults,
    location: toLocation(raw.location) ?? defaults.location,
    region: typeof raw.region === 'string' ? raw.region : defaults.region,
    locale: isLocale(raw.locale) ? raw.locale : defaults.locale,
    time_format: raw.time_format === '12' || raw.time_format === '24' ? raw.time_format : defaults.time_format,
    naazhikai: typeof raw.naazhikai === 'boolean' ? raw.naazhikai : defaults.naazhikai,
  };
}

export function saveSettings({ location, region, locale, time_format, naazhikai }: Settings): void {
  writeStored({ location, region, locale, time_format, naazhikai, zone_checked: true });
}

/** The saved place, when its zone may be an old guess. */
export function uncheckedPlace(): Location | undefined {
  const raw = readStored();
  const place = raw && raw.zone_checked !== true ? toLocation(raw.location) : undefined;
  return place && !isBuiltIn(place) ? place : undefined;
}

export type ZoneCheck = 'done' | 'unknown' | 'failed';

/** Gives the saved place the zone of its coordinates. Changes nothing when that zone is not known. */
export async function correctSavedPlace(): Promise<ZoneCheck> {
  try {
    const zoneAt = await loadZoneLookup();
    // Read after the wait, so that a change from another tab is kept.
    const place = uncheckedPlace();
    if (!place) return 'done';
    const timezone = zoneAt(place.latitude, place.longitude);
    if (!timezone) return 'unknown';
    const raw = readStored();
    return writeStored({ ...raw, location: { ...(raw?.location as Location), timezone }, zone_checked: true })
      ? 'done' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Saves another place in the stored settings, and keeps the rest. */
export const replaceSavedPlace = (location: Location): ZoneCheck =>
  writeStored({ ...readStored(), location, region: location.region, zone_checked: true }) ? 'done' : 'failed';
