// Saved preferences live only in this browser. The calendar system has its own key
// (calendarSystemStorage), and the calculation method is not saved: only Drik is supported.
import type { Location, Settings } from '../types/panchangam';
import { isValidTimezone } from './birthdayStorage';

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

/** The defaults, with each saved field that is valid put over them. */
export function loadSettings(defaults: Settings): Settings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const raw = (stored ? JSON.parse(stored) : null) as Partial<Record<keyof Settings, unknown>> | null;
    if (!raw) return defaults;
    return {
      ...defaults,
      location: toLocation(raw.location) ?? defaults.location,
      region: typeof raw.region === 'string' ? raw.region : defaults.region,
      locale: isLocale(raw.locale) ? raw.locale : defaults.locale,
      time_format: raw.time_format === '12' || raw.time_format === '24' ? raw.time_format : defaults.time_format,
      naazhikai: typeof raw.naazhikai === 'boolean' ? raw.naazhikai : defaults.naazhikai,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings({ location, region, locale, time_format, naazhikai }: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ location, region, locale, time_format, naazhikai }));
  } catch {
    return;
  }
}
