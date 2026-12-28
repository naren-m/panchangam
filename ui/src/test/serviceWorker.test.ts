// public/sw.js, run against a fake worker scope.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import source from '../../public/sw.js?raw';
import { fakeCaches } from './fakeCaches';

const ORIGIN = 'https://sky.test';
const CACHE = 'panchangam-shell-v2';
type Listener = (event: unknown) => void;

let caches: ReturnType<typeof fakeCaches>;
let listeners: Record<string, Listener>;
const network = vi.fn<[], Promise<Response>>();
const offline = () => Promise.reject(new TypeError('Failed to fetch'));
const reply = (body: string, type: string, status = 200) => () =>
  Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }));
const html = (body: string, status?: number) => reply(body, 'text/html', status);
const script = (body: string) => reply(body, 'application/javascript');

beforeEach(() => {
  caches = fakeCaches(ORIGIN);
  listeners = {};
  const scope = {
    BUILD: 'v2',
    PRECACHE: ['/', '/assets/a.js'],
    location: { origin: ORIGIN },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    addEventListener: (name: string, listener: Listener) => { listeners[name] = listener; },
  };
  class FakeRequest {
    constructor(public url: string) {}
  }
  new Function('self', 'caches', 'fetch', 'Request', 'importScripts', source)(scope, caches, network, FakeRequest, () => {});
});

/** The worker's answer, or null when it leaves the request to the browser. */
async function get(path: string, mode = 'cors', method = 'GET'): Promise<string | null> {
  let answer: Promise<Response> | undefined;
  listeners.fetch({
    request: { url: new URL(path, ORIGIN).href, mode, method },
    respondWith: (response: Promise<Response>) => { answer = response; },
  });
  return answer ? (await answer).text() : null;
}

const lifecycle = async (name: 'install' | 'activate') => {
  let done: Promise<unknown> | undefined;
  listeners[name]({ waitUntil: (work: Promise<unknown>) => { done = work; } });
  await done;
};

describe('service worker', () => {
  it('saves the build on install, and drops only older shell caches on activate', async () => {
    await caches.open('panchangam-shell-v1');
    await caches.open('panchangam-saved-sky-v1');
    await lifecycle('install');
    await lifecycle('activate');
    expect(await caches.keys()).toEqual(['panchangam-saved-sky-v1', CACHE]);
    expect([...caches.stores.get(CACHE)!.keys()]).toEqual([`${ORIGIN}/`, `${ORIGIN}/assets/a.js`]);
  });

  it.each([
    ['/api/v1/sky-view?lat=1', 'GET'], ['/runtime-config.js?v=2', 'GET'], ['/sw.js', 'GET'], ['/precache.js', 'GET'], ['/health', 'GET'],
    ['https://fonts.googleapis.com/css2', 'GET'], ['/assets/a.js', 'POST'],
  ])('leaves %s to the browser', async (path, method) => {
    network.mockImplementation(script('x'));
    await expect(get(path, 'cors', method)).resolves.toBeNull();
  });

  it.each<[string, string, string, () => Promise<Response>, string]>([
    ['a page takes a new deploy', '/', 'navigate', html('new'), 'new'],
    ['a page opens offline, at any address', '/?from=home', 'navigate', offline, 'old'],
    ['a page survives a server error', '/', 'navigate', html('bad gateway', 502), 'old'],
    ['a built file is not fetched again', '/assets/a.js', 'cors', script('new'), 'old'],
    ['another file is fetched fresh', '/manifest.json', 'cors', reply('new', 'application/json'), 'new'],
    ['another file works offline', '/manifest.json', 'cors', offline, 'old'],
  ])('%s', async (_, path, mode, respond, expected) => {
    const cache = await caches.open(CACHE);
    for (const key of ['/', '/assets/a.js', '/manifest.json']) await cache.put(key, new Response('old'));
    network.mockImplementation(respond);
    await expect(get(path, mode)).resolves.toBe(expected);
  });

  it.each<[string, string, () => Promise<Response>, string]>([
    ['/', 'navigate', html('fresh'), 'fresh'],
    ['/assets/b.js', 'cors', script('fresh'), 'fresh'],
    ['/icons/icon.svg', 'cors', reply('fresh', 'image/svg+xml'), 'fresh'],
  ])('keeps %s for offline use', async (path, mode, respond, expected) => {
    network.mockImplementation(respond);
    await get(path, mode);
    network.mockImplementation(offline);
    await expect(get(path, mode)).resolves.toBe(expected);
  });

  it('does not keep the page in place of a missing file', async () => {
    network.mockImplementation(html('the app page'));
    await get('/assets/gone.js');
    network.mockImplementation(offline);
    await expect(get('/assets/gone.js')).rejects.toThrow('Failed to fetch');
  });
});
