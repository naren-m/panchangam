import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCaches } from '../test/fakeCaches';
import { SAVED_CACHE, SAVED_LIMIT, lastSavedAt, liveOrSaved, mergeSpans } from './savedSky';

const place = { latitude: 37.4323, longitude: -121.9066, timezone: 'America/Los_Angeles' };
const ask = (request: string, live: () => Promise<string>, usable?: (data: string) => boolean) =>
  liveOrSaved('sky', place, [request], live, usable);
const answer = (data: string) => () => Promise.resolve(data);
const failure = (error: unknown) => () => Promise.reject(error);
const status = (code: number) => Object.assign(new Error(`HTTP ${code}`), { status: code });

let caches: ReturnType<typeof fakeCaches>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1000 });
  caches = fakeCaches();
  vi.stubGlobal('caches', caches);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('saved sky data', () => {
  it.each<[string, unknown, boolean]>([
    ['no network', new TypeError('Failed to fetch'), true],
    ['a server that is down', status(503), true],
    ['a timeout', status(408), true],
    ['too many requests', status(429), true],
    ['a refused request', status(400), false],
  ])('on %s, after a live answer', async (_, error, served) => {
    await expect(ask('a', answer('live'))).resolves.toEqual({ data: 'live' });
    vi.setSystemTime(5000);
    const offline = ask('a', failure(error));
    if (served) {
      await expect(offline).resolves.toEqual({
        data: 'live', saved: { savedAt: 1000, latitude: place.latitude, longitude: place.longitude },
      });
    } else {
      await expect(offline).rejects.toBe(error);
    }
    // another request has nothing saved
    await expect(ask('b', failure(error))).rejects.toBe(error);
  });

  it('swaps a stand-in answer for the saved one, and never saves the stand-in', async () => {
    const usable = (data: string) => data !== 'stand-in';
    await expect(ask('a', answer('stand-in'), usable)).resolves.toEqual({ data: 'stand-in' });
    await ask('a', answer('live'), usable);
    await expect(ask('a', answer('stand-in'), usable)).resolves.toMatchObject({ data: 'live', saved: { savedAt: 1000 } });
  });

  it('keeps the newest answers, and tells when this place was last saved', async () => {
    await expect(lastSavedAt(place)).resolves.toBeNull();
    for (let i = 0; i <= SAVED_LIMIT; i++) {
      vi.setSystemTime(1000 + i);
      await ask(String(i), answer('live'));
      // asked again, so it is no longer the oldest
      if (i === 1) await ask('0', answer('live'));
    }
    expect(caches.stores.get(SAVED_CACHE)!.size).toBe(SAVED_LIMIT);
    await expect(ask('0', failure(new TypeError()))).resolves.toMatchObject({ data: 'live' });
    await expect(ask('1', failure(new TypeError()))).rejects.toThrow();
    // a device position a few metres off is the same place
    await expect(lastSavedAt({ ...place, latitude: 37.4341 })).resolves.toBe(1000 + SAVED_LIMIT);
    await expect(lastSavedAt({ ...place, latitude: 51.5 })).resolves.toBeNull();
  });

  it('gives the live answer when the device cannot store anything', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(ask('a', answer('live'))).resolves.toEqual({ data: 'live' });
    await expect(ask('a', failure(new TypeError('Failed to fetch')))).rejects.toThrow('Failed to fetch');
    await expect(lastSavedAt(place)).resolves.toBeNull();
  });

  it('dates several saved answers by the oldest, over their whole span', () => {
    const at = { latitude: 1, longitude: 2 };
    expect(mergeSpans([undefined, { ...at, savedAt: 9, from: 3, to: 4 }, { ...at, savedAt: 7, from: 1, to: 6 }, undefined]))
      .toEqual({ ...at, savedAt: 7, from: 1, to: 6 });
    expect(mergeSpans([undefined, undefined])).toBeUndefined();
  });
});
