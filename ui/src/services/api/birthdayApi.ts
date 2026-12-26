// POST /api/v1/indian-birthday. Birth details travel only in the body, and the name never leaves the device.
// Nothing here logs or caches the request.
import { getApiBaseUrl } from './clientConfig';
import type { SavedPerson } from '../birthdayStorage';
import type { Location } from '../../types/panchangam';

export const TIME_UNKNOWN_WARNING = 'birth_time_unknown_result_can_be_one_day_off';

export interface IndianBirthdayResult {
  birth: {
    tithi: { name: string; paksha: string };
    lunar_month: string;
    is_adhika_month: boolean;
  };
  birthdays: { date: string }[];
  warnings: string[];
}

/** Without `from` (YYYY-MM-DD) the server starts at today. */
export function buildBirthdayRequest(person: SavedPerson, residence: Location, years: number, from?: string) {
  return {
    birth_date: person.birthDate,
    ...(person.birthTime ? { birth_time: person.birthTime } : {}),
    timezone: person.place.timezone,
    birth_place: { lat: person.place.latitude, lng: person.place.longitude },
    residence: { lat: residence.latitude, lng: residence.longitude, timezone: residence.timezone },
    years,
    ...(from ? { from } : {}),
  };
}

export async function fetchIndianBirthdays(body: string): Promise<IndianBirthdayResult> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/indian-birthday`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('Could not reach the birthday service. Check your connection and try again.');
  }
  if (!response.ok) {
    throw new Error(`The birthday service returned an error (${response.status}). Try again later.`);
  }
  const data = await response.json().catch(() => null);
  if (!data?.birth?.tithi || !Array.isArray(data.birthdays) || !Array.isArray(data.warnings)) {
    throw new Error('The birthday service sent an unreadable answer. Try again later.');
  }
  return data as IndianBirthdayResult;
}
