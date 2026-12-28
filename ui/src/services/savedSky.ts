// Offline sky view (#254): the last good API answers, kept on the device by request and
// given back only when the network fails. Whoever shows one must show SavedNotice too.

/** Not under the service worker's prefix, so a new deploy keeps the saved data. */
export const SAVED_CACHE = 'panchangam-saved-sky-v1';
/** A place takes about ten answers; the oldest go first. */
export const SAVED_LIMIT = 60;

export interface SavedPlace {
  latitude: number;
  longitude: number;
  timezone: string;
  /** Set for a birth sky: it is never saved, so deleting the person leaves nothing behind. */
  personal?: boolean;
}

/** Where and when a saved answer came from. */
export interface SavedFrom {
  savedAt: number;
  latitude: number;
  longitude: number;
}

/** SavedFrom with the span of time the data was computed for. */
export interface SavedSpan extends SavedFrom {
  from: number;
  to: number;
}

export interface Kept<T> {
  data: T;
  /** Set only when the data was not fetched now. */
  saved?: SavedFrom;
}

// Two decimals is about a kilometre: the device's own position wobbles between readings.
const placePart = ({ latitude, longitude, timezone }: SavedPlace) =>
  `${latitude.toFixed(2)}|${longitude.toFixed(2)}|${timezone}`;

const address = (key: string) => `${window.location.origin}/__saved-sky__/${encodeURIComponent(key)}`;

async function write(key: string, place: SavedPlace, data: unknown) {
  try {
    const cache = await caches.open(SAVED_CACHE);
    const { latitude, longitude } = place;
    // Delete first, so that the cache's order is the order of saving.
    await cache.delete(address(key));
    await cache.put(address(key), new Response(JSON.stringify({ savedAt: Date.now(), latitude, longitude, data })));
    const all = await cache.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - SAVED_LIMIT)).map(old => cache.delete(old)));
  } catch {
    // No Cache API, blocked or full: the live answer still shows.
  }
}

async function read<T>(url: string): Promise<(SavedFrom & { data: T }) | null> {
  try {
    const found = await (await caches.open(SAVED_CACHE)).match(url);
    return found ? await found.json() : null;
  } catch {
    return null;
  }
}

/** A refused request is the caller's mistake, not a lost network. 408 is our own timeout; 429 passes. */
const refused = (error: unknown) => {
  const status = (error as { status?: number } | null)?.status ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
};

/**
 * The live answer, saved as it passes; the saved one if the network fails.
 * `usable` rejects a stand-in answer, which is returned as it is when nothing is saved.
 */
export async function liveOrSaved<T>(
  kind: 'sky' | 'day',
  place: SavedPlace,
  request: (string | number)[],
  live: () => Promise<T>,
  usable: (data: T) => boolean = () => true,
): Promise<Kept<T>> {
  if (place.personal) return { data: await live() };
  const key = [kind, placePart(place), ...request].join('|');
  const saved = async (): Promise<Kept<T> | null> => {
    const entry = await read<T>(address(key));
    if (!entry) return null;
    const { data, ...from } = entry;
    return { data, saved: from };
  };
  let data: T;
  try {
    data = await live();
  } catch (error) {
    const kept = refused(error) ? null : await saved();
    if (kept) return kept;
    throw error;
  }
  if (!usable(data)) return await saved() ?? { data };
  await write(key, place, data);
  return { data };
}

/** When sky data for this place was last saved. */
export async function lastSavedAt(place: SavedPlace): Promise<number | null> {
  try {
    const prefix = address(`sky|${placePart(place)}|`);
    const all = await (await caches.open(SAVED_CACHE)).keys();
    const newest = all.filter(request => request.url.startsWith(prefix)).pop();
    return newest ? (await read(newest.url))?.savedAt ?? null : null;
  } catch {
    return null;
  }
}

/** One span over several, dated by the oldest save. Undefined when all of them are live. */
export function mergeSpans(spans: (SavedSpan | undefined)[]): SavedSpan | undefined {
  return spans.reduce<SavedSpan | undefined>((all, next) => {
    if (!all || !next) return all ?? next;
    return {
      ...all,
      savedAt: Math.min(all.savedAt, next.savedAt),
      from: Math.min(all.from, next.from),
      to: Math.max(all.to, next.to),
    };
  }, undefined);
}
