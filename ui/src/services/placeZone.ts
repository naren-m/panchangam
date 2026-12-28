import type { Location } from '../types/panchangam';
import { isValidTimezone } from './birthdayStorage';
import { popularLocations } from './locationData';

export type ZoneLookup = (latitude: number, longitude: number) => string | null;

/**
 * Loads the zone map, about 73 KB, only when it is needed. The lookup runs in the browser, so no place is sent out.
 * It gives null when no zone is known: bad coordinates, or a zone that this browser does not have.
 */
export async function loadZoneLookup(): Promise<ZoneLookup> {
  const { default: tzLookup } = await import('@photostructure/tz-lookup');
  return (latitude, longitude) => {
    try {
      const zone = tzLookup(latitude, longitude);
      // Etc/GMT±N, the answer for much of the open sea, is only the longitude again, so it is a guess too.
      return !zone.startsWith('Etc/') && isValidTimezone(zone) ? zone : null;
    } catch {
      return null;
    }
  };
}

/** A built-in city, with its own zone. */
export const isBuiltIn = (place: Location): boolean =>
  popularLocations.some(city =>
    city.name === place.name &&
    city.latitude === place.latitude &&
    city.longitude === place.longitude &&
    city.timezone === place.timezone);
