import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadSettings, saveSettings, STORAGE_KEY } from './settingsStorage';
import type { Settings } from '../types/panchangam';

const defaults: Settings = {
  calculation_method: 'Drik',
  locale: 'en',
  region: 'California',
  time_format: '12',
  location: {
    name: 'Milpitas, California',
    latitude: 37.4323,
    longitude: -121.9066,
    timezone: 'America/Los_Angeles',
    region: 'California',
  },
};

const chennai = {
  name: 'Chennai, Tamil Nadu',
  latitude: 13.0827,
  longitude: 80.2707,
  timezone: 'Asia/Kolkata',
  region: 'Tamil Nadu',
};

const chosen: Settings = {
  ...defaults,
  location: chennai,
  region: 'Tamil Nadu',
  locale: 'ta',
  time_format: '24',
  naazhikai: true,
};

const store = (value: unknown) => localStorage.setItem(STORAGE_KEY, JSON.stringify(value));

describe('settingsStorage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('restores what was saved', () => {
    saveSettings(chosen);
    expect(loadSettings(defaults)).toEqual(chosen);
  });

  it.each([
    ['nothing', null],
    ['text that is not JSON', '{nope'],
    ['JSON null', 'null'],
    ['a number', '7'],
  ])('uses the defaults when storage holds %s', (_case, text) => {
    if (text !== null) localStorage.setItem(STORAGE_KEY, text);
    expect(loadSettings(defaults)).toEqual(defaults);
  });

  it.each([
    ['an unknown locale', { locale: 'fr' }, 'locale'],
    ['an inherited name as locale', { locale: 'toString' }, 'locale'],
    ['a numeric region', { region: 5 }, 'region'],
    ['an unknown time format', { time_format: '36' }, 'time_format'],
    ['a text naazhikai', { naazhikai: 'yes' }, 'naazhikai'],
    ['a missing location', { location: undefined }, 'location'],
    ['a nameless location', { location: { ...chennai, name: '' } }, 'location'],
    ['a latitude out of range', { location: { ...chennai, latitude: 91 } }, 'location'],
    ['a longitude out of range', { location: { ...chennai, longitude: -181 } }, 'location'],
    ['a text latitude', { location: { ...chennai, latitude: '13' } }, 'location'],
    ['an unknown time zone', { location: { ...chennai, timezone: 'Mars/Base' } }, 'location'],
    ['a location without a region', { location: { ...chennai, region: undefined } }, 'location'],
  ] as const)('falls back for %s and keeps the other fields', (_case, bad, field) => {
    store({ ...chosen, ...bad });
    expect(loadSettings(defaults)).toEqual({ ...chosen, [field]: defaults[field] });
  });

  it('neither saves nor reads a calculation method', () => {
    saveSettings(chosen);
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain('calculation_method');

    store({ ...chosen, calculation_method: 'Vakya' });
    expect(loadSettings(defaults).calculation_method).toBe('Drik');
  });

  it('uses the defaults and does not throw when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    expect(loadSettings(defaults)).toEqual(defaults);
    expect(() => saveSettings(chosen)).not.toThrow();
    expect(read).toHaveBeenCalled();
    expect(write).toHaveBeenCalled();
  });
});
