import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { popularLocations, US_UK_LOCATION_COUNT } from './locationData';
import { locationService } from './locationService';
import * as placeZone from './placeZone';
import { withoutZone } from '../test/missingZone';

/** What the place search answers with one place. */
const found = (name: string, lat: number, lon: number) => () =>
  Promise.resolve(new Response(JSON.stringify([{ lat: String(lat), lon: String(lon), display_name: name }])));

const offsetHours = (timeZone: string, at: number) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(at).map(({ type, value }) => [type, Number(value)]));
  return (Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - at) / 3_600_000;
};

describe('location service data boundary', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps Milpitas as the default location', () => {
    expect(popularLocations[0]).toMatchObject({
      name: 'Milpitas, California',
      latitude: 37.4323,
      longitude: -121.9066,
      timezone: 'America/Los_Angeles',
      region: 'California',
    });
  });

  it('uses the shared US/UK count when building location categories', () => {
    const categories = locationService.getLocationsByCategory();

    expect(categories.favorites).toEqual([]);
    expect(categories.usUk).toEqual(popularLocations.slice(0, US_UK_LOCATION_COUNT));
    expect(categories.popular).toEqual(popularLocations.slice(US_UK_LOCATION_COUNT));
  });

  it('returns shared popular locations without copying business logic into the service', () => {
    expect(locationService.getPopularLocations()).toBe(popularLocations);
  });

  it('uses an empty favorites list when stored favorites are invalid', () => {
    localStorage.setItem('panchangam_favorite_locations', '{bad json');

    expect(locationService.getFavoriteLocations()).toEqual([]);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('uses an empty favorites list when stored favorites are not a list', () => {
    localStorage.setItem('panchangam_favorite_locations', '{"name":"Milpitas"}');

    expect(locationService.getFavoriteLocations()).toEqual([]);
  });

  it('adds, deduplicates, and removes favorite locations by nearby coordinates', () => {
    const milpitas = popularLocations[0];
    const nearMilpitas = {
      ...milpitas,
      name: 'Near Milpitas',
      latitude: milpitas.latitude + 0.0005,
      longitude: milpitas.longitude - 0.0005,
    };

    locationService.addToFavorites(milpitas);
    locationService.addToFavorites(nearMilpitas);

    expect(locationService.getFavoriteLocations()).toEqual([milpitas]);
    expect(locationService.isFavorite(nearMilpitas)).toBe(true);

    locationService.removeFromFavorites(nearMilpitas);

    expect(locationService.getFavoriteLocations()).toEqual([]);
  });

  it('falls back to popular locations when geocoding fails without logging', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network down'));

    const results = await locationService.searchLocations('Milpitas');

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].name).toBe('Milpitas, California');
    expect(console.error).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each([
    ['Nominatim answers', () => Promise.resolve(new Response('{"address":{"city":"San Diego","state":"California"}}'))],
    ['Nominatim returns not-ok', () => Promise.resolve(new Response('', { status: 503 }))],
    ['the request fails', () => Promise.reject(new Error('network down'))],
  ])('gives the current location the browser time zone when %s', async (_case, respond) => {
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ timeZone: 'America/Los_Angeles' }),
    } as Intl.DateTimeFormat);
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(respond);

    const location = await locationService.reverseGeocode(32.7157, -117.1611);

    expect(location.timezone).toBe('America/Los_Angeles');
  });

  // The 15 cities of #290, with their hours from UTC on 15 January and 15 July 2025.
  it.each([
    ['Los Angeles', 34.0522, -118.2437, -8, -7],
    ['San Diego', 32.7157, -117.1611, -8, -7],
    ['Las Vegas', 36.1699, -115.1398, -8, -7],
    ['Phoenix', 33.4484, -112.074, -7, -7],
    ['Chicago', 41.8781, -87.6298, -6, -5],
    ['Vancouver', 49.2827, -123.1207, -8, -7],
    ['Paris', 48.8566, 2.3522, 1, 2],
    ['Berlin', 52.52, 13.405, 1, 2],
    ['Athens', 37.9838, 23.7275, 2, 3],
    ['Reykjavik', 64.1466, -21.9426, 0, 0],
    ['Kathmandu', 27.7172, 85.324, 5.75, 5.75],
    ['Singapore', 1.3521, 103.8198, 8, 8],
    ['Perth', -31.9505, 115.8605, 8, 8],
    ['Brisbane', -27.4698, 153.0251, 10, 10],
    ['Auckland', -36.8509, 174.7645, 13, 12],
  ])('gives %s, found by search, its own hours in January and July', async (city, lat, lon, january, july) => {
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(found(city, lat, lon));

    // No built-in name holds this text, so the only result is the searched one.
    const [place] = await locationService.searchLocations('searched city');

    expect(place.name).toBe(city);
    expect([Date.UTC(2025, 0, 15), Date.UTC(2025, 6, 15)].map(at => offsetHours(place.timezone, at)))
      .toEqual([january, july]);
  });

  it.each([
    ['its coordinates are not valid', 95, () => undefined],
    ['the browser does not have its zone', -45.5712, () => withoutZone('America/Coyhaique')],
    ['the zone map does not load', -45.5712, () => {
      vi.spyOn(placeZone, 'loadZoneLookup').mockRejectedValue(new Error('offline'));
    }],
  ])('leaves a searched place out when %s', async (_case, lat, arrange) => {
    arrange();
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(found('Coyhaique', lat, -72.0685));

    expect(await locationService.searchLocations('searched city')).toEqual([]);
  });
});
