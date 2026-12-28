import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { Root } from './Root';
import { withoutZone } from './test/missingZone';

const SETTINGS = 'panchangam.settings.v1';
const FAVORITES = 'panchangam_favorite_locations';

const sanDiego = { name: 'San Diego, California', latitude: 32.7157, longitude: -117.1611, timezone: 'America/Denver', region: 'California' };
const pinned = { name: 'Location (48.8566, 2.3522)', latitude: 48.8566, longitude: 2.3522, timezone: 'Europe/London', region: 'England' };
// Its zone, America/Coyhaique, is new in 2025, so an older browser does not have it.
const coyhaique = { name: 'Coyhaique, Chile', latitude: -45.5712, longitude: -72.0685, timezone: 'Etc/GMT+5', region: 'Chile' };
const chennai = { name: 'Chennai, Tamil Nadu', latitude: 13.0827, longitude: 80.2707, timezone: 'Asia/Kolkata', region: 'Tamil Nadu' };
// The device's own zone, which the zone map would call America/New_York.
const phenixCity = { name: 'Phenix City, Alabama', latitude: 32.471, longitude: -85.0008, timezone: 'America/Chicago', region: 'Alabama' };

const saved = { region: 'Kept region', locale: 'te', time_format: '24', naazhikai: true, later_field: 'kept' };

const store = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
const stored = (key: string) => JSON.parse(localStorage.getItem(key)!);

/** The time zones the calendar has asked the API about. */
const askedZones = () => {
  const asked = vi.mocked(fetch).mock.calls.map(([request]) => new URL(String(request), 'http://localhost'));
  return [...new Set(asked.filter(url => url.pathname === '/api/v1/panchangam').map(url => url.searchParams.get('tz')))];
};

async function openCalendar() {
  cleanup();
  vi.mocked(fetch).mockClear();
  render(<Root />);
  await waitFor(() => expect(askedZones()).not.toEqual([]));
}

describe('saved places from before #290', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#calendar';
    // A refusal is neither repeated nor cached, so each visit asks again.
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{}', { status: 400 }))));
  });

  afterEach(() => {
    cleanup();
    window.location.hash = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['corrects a searched city', { ...saved, location: sanDiego }, 'America/Los_Angeles'],
    ['corrects a current location', { ...saved, location: pinned }, 'Europe/Paris'],
    ['keeps a built-in city', { ...saved, location: chennai }, 'Asia/Kolkata'],
    ['keeps a zone that is already checked', { ...saved, location: phenixCity, zone_checked: true }, 'America/Chicago'],
  ])('%s, and keeps every other setting on each visit', async (_case, before, timezone) => {
    store(SETTINGS, before);

    for (let visit = 1; visit <= 2; visit++) {
      await openCalendar();
      expect(askedZones()).toEqual([timezone]);
      expect(stored(SETTINGS)).toMatchObject({ ...before, location: { ...before.location, timezone } });
    }
  });

  it('shows no times for a saved place with no known zone, and lets the person choose another', async () => {
    withoutZone('America/Coyhaique');
    store(SETTINGS, { ...saved, location: coyhaique });
    render(<Root />);

    fireEvent.click(await screen.findByRole('button', { name: 'Choose another place' }));
    expect(screen.getByText(/The time zone of Coyhaique, Chile is not known/)).toBeInTheDocument();
    expect(askedZones()).toEqual([]);
    expect(stored(SETTINGS)).toEqual({ ...saved, location: coyhaique });

    fireEvent.click(await screen.findByRole('button', { name: /London, England/ }));
    await waitFor(() => expect(askedZones()).toEqual(['Europe/London']));
    expect(stored(SETTINGS)).toMatchObject({ locale: 'te', time_format: '24', later_field: 'kept' });
  });

  it('shows no times when the corrected place cannot be stored', async () => {
    store(SETTINGS, { ...saved, location: sanDiego });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    render(<Root />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(askedZones()).toEqual([]);
    expect(stored(SETTINGS)).toEqual({ ...saved, location: sanDiego });
  });

  it('corrects the favorites, keeps their order, and offers none with a guessed zone', async () => {
    withoutZone('America/Coyhaique');
    const checked = { ...phenixCity, zone_checked: true };
    store(FAVORITES, [{ ...sanDiego, later_field: 'kept' }, coyhaique, chennai, checked]);
    const after = [
      { ...sanDiego, later_field: 'kept', timezone: 'America/Los_Angeles', zone_checked: true }, coyhaique, chennai, checked,
    ];

    for (let visit = 1; visit <= 2; visit++) {
      await openCalendar();
      fireEvent.click(screen.getByTitle('Milpitas, California'));
      await waitFor(() => expect(screen.getByRole('button', { name: /San Diego, California.*Los Angeles/ })).toBeEnabled());
      expect(screen.getByRole('button', { name: /Coyhaique.*Time zone not known/ })).toBeDisabled();
      expect(stored(FAVORITES)).toEqual(after);
    }

    fireEvent.click(screen.getByRole('button', { name: /San Diego, California.*Los Angeles/ }));
    await waitFor(() => expect(stored(SETTINGS).location).toMatchObject({ name: sanDiego.name, timezone: 'America/Los_Angeles' }));
  });
});
