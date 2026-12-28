import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../../Root';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import { fetchSkyViewSeries, type SkySnapshot } from '../../services/skyViewApi';
import { fakeCaches } from '../../test/fakeCaches';
import type { PanchangamData } from '../../types/panchangam';
import type { GroundView } from './groundScene';
import month from './skyMonthMilpitas.fixture.json';
import { PLACES, RASHIS, aimAt, altaz, dirE, frameAt, moonAndRashi, nakshatraIndex, rashiIndex, tithiSlice } from './skyMath';
import { SkyWindow } from './SkyWindow';

const webgl = vi.hoisted(() => ({ fake: true, views: [] as unknown[] }));
vi.mock('../../services/skyViewApi', () => ({ fetchSkyViewSeries: vi.fn() }));
// jsdom has no WebGL. With `fake` off, the real renderer meets the missing context and throws.
vi.mock('./groundScene', async importOriginal => {
  const real = await importOriginal<typeof import('./groundScene')>();
  return {
    createGroundScene: (...args: Parameters<typeof real.createGroundScene>) => (webgl.fake
      ? { resize: () => {}, draw: (view: GroundView) => webgl.views.push(view), hits: () => [], dispose: () => {} }
      : real.createGroundScene(...args)),
  };
});

const NOW = Date.parse('2026-12-26T19:50:00Z');

// Late morning in Milpitas: the Sun is up and the Moon is below the horizon.
const snapshot = (ms: number) => ({
  timestamp: new Date(ms).toISOString(),
  ayanamsa: { name: 'Lahiri', degrees: 24.23 },
  local_sidereal_time: 273,
  nodes: { rahu: { sidereal_longitude: 300 } },
  bodies: [
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0 } },
    { id: 'moon', ecliptic_coords: { longitude: 135, latitude: 1 } },
  ],
}) as unknown as SkySnapshot;

const view = () => webgl.views[webgl.views.length - 1] as GroundView;
const HOUR = 3_600_000;
const slider = () => screen.getByRole('slider', { name: 'Slide time' });
const slide = (minutes: number) => fireEvent.change(slider(), { target: { value: String(minutes) } });
const range = () => ['min', 'max', 'step'].map(name => Number(slider().getAttribute(name)));
const monthRequests = () => vi.mocked(fetchSkyViewSeries).mock.calls.map(([r]) => r).filter(r => r.count === 249);
const reducedMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));
const button = (name: string) => screen.getByRole('button', { name });
const standIn = (label: string) => {
  const list = screen.getByLabelText('Standing in');
  const option = [...list.querySelectorAll('option')].find(o => o.textContent === label)!;
  fireEvent.change(list, { target: { value: option.value } });
};
/** Answers for the time and place asked, with a Moon and an Earth that move; `lost` says what fails or never comes. */
const answerAsAsked = (lost: (request: { count?: number }) => Promise<never> | undefined = () => undefined) => {
  vi.mocked(fetchSkyViewSeries).mockImplementation(async request => {
    await lost(request);
    const { start, count, stepMinutes, longitude } = request;
    return Array.from({ length: count }, (_, i) => {
      const ms = start.getTime() + i * stepMinutes * 60_000, hours = (ms - NOW) / HOUR, sky = snapshot(ms);
      sky.bodies[1].ecliptic_coords.longitude += hours * .55;
      return Object.assign(sky, { local_sidereal_time: 273 + 121.9066 + longitude + hours * 15.041 });
    });
  });
  vi.mocked(panchangamApiClient.getPanchangam).mockImplementation(async ({ date }) => {
    await lost({});
    const start = Date.parse(`${date}T15:00:00Z`);
    return { muhurtas: [{ start: new Date(start).toISOString(), end: new Date(start + 24 * HOUR).toISOString() }] } as PanchangamData;
  });
};
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // a phone's stage
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(506);
  webgl.fake = true;
  webgl.views = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(panchangamApiClient, 'getPanchangam').mockResolvedValue({
    muhurtas: [{ start: '2026-12-26T07:20:00-08:00', end: '2026-12-27T07:20:00-08:00' }],
  } as PanchangamData);
  vi.mocked(fetchSkyViewSeries).mockResolvedValue([snapshot(NOW - 3_600_000), snapshot(NOW + 3_600_000)]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = '';
  Reflect.deleteProperty(document, 'fonts');
  Reflect.deleteProperty(navigator, 'geolocation');
  document.documentElement.removeAttribute('style');
  document.body.removeAttribute('style');
});

describe('SkyWindow', () => {
  it('draws the API sky, and the buttons find, see through and return to now', async () => {
    let fontsArrive = () => {};
    const ready = new Promise<void>(resolve => { fontsArrive = resolve; });
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });

    const asked: { found: PositionCallback; refused: PositionErrorCallback }[] = [];
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (found: PositionCallback, refused: PositionErrorCallback) => asked.push({ found, refused }),
    } });
    const standingIn = () => screen.getByLabelText('Standing in');
    const answer = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } }) as GeolocationPosition;

    render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    expect(asked).toHaveLength(0);

    const drawn = webgl.views.length;
    await act(async () => fontsArrive());
    expect(webgl.views).toHaveLength(drawn + 1);

    expect(view().moment).toMatchObject({ sun: 275, moon: 135, moonLatitude: 1, ayanamsa: 24.23 });
    expect(view().moment.gast).toBeCloseTo((273 + 121.9066) % 360, 6);
    expect(button('See through')).toHaveAttribute('aria-pressed', 'false');
    expect(view().see).toBe(false);
    const towardSun = view().yaw;
    const openingFov = view().gfov;

    fireEvent.click(button('Find the Sun'));
    expect(view().see).toBe(false);
    expect(view().yaw).toBe(towardSun);
    // opening uses the wide framing, as the prototype does; the buttons use the phone's
    expect(view().gfov - openingFov).toBeCloseTo(18, 6);

    fireEvent.click(button('Find the Moon'));
    expect(button('See through')).toHaveAttribute('aria-pressed', 'true');
    expect(view().see).toBe(true);
    expect(view().yaw).not.toBe(towardSun);
    // the Moon is below the horizon, so stars will show: it looks between the Moon and its constellation
    expect(view().yaw).toBeCloseTo(altaz(moonAndRashi(view().moment), frameAt(PLACES[0], view().moment.gast)).az, 6);

    fireEvent.click(button('See through'));
    expect(view().see).toBe(false);

    const canvas = screen.getByRole('img', { name: /^You on top/ });
    canvas.setPointerCapture = () => {};
    const before = view().yaw;
    fireEvent(canvas, new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
    fireEvent(canvas, new MouseEvent('pointermove', { bubbles: true, clientX: 150, clientY: 100 }));
    expect(view().yaw).toBeCloseTo(before - 9, 6);

    expect(button('Now')).toBeDisabled();
    fireEvent.change(screen.getByRole('slider', { name: 'Slide time' }), { target: { value: '30' } });
    expect(view().moment.ms).toBe(NOW + 30 * 60_000);
    expect(screen.getByText(/12:20 PM$/)).toBeInTheDocument();
    fireEvent.click(button('Now'));
    expect(screen.getByText(/11:50 AM \(now\)/)).toBeInTheDocument();

    fireEvent.change(standingIn(), { target: { value: '1' } });
    expect(screen.getByRole('heading', { name: 'The sky above London' })).toBeInTheDocument();
    await waitFor(() => expect(view().place.name).toBe('London'));
    expect(fetchSkyViewSeries).toHaveBeenCalledWith(expect.objectContaining({ latitude: 51.5074, longitude: -0.1278 }));

    // refused: the chosen place stays, and one line says so until the next choice
    fireEvent.click(button('Use my location'));
    act(() => asked[0].refused({} as GeolocationPositionError));
    expect(screen.getByRole('status')).toHaveTextContent('Could not get your location. Still showing London.');
    expect(screen.getByRole('heading', { name: 'The sky above London' })).toBeInTheDocument();

    // an answer that arrives after another place was chosen is dropped
    fireEvent.click(button('Use my location'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.change(standingIn(), { target: { value: '0' } });
    act(() => asked[1].found(answer(12.5, 77.5)));
    expect(screen.getByRole('heading', { name: 'The sky above Milpitas' })).toBeInTheDocument();

    fireEvent.click(button('Use my location'));
    act(() => asked[2].found(answer(17.5, 78.25)));
    expect(screen.getByRole('heading', { name: 'The sky above your location' })).toBeInTheDocument();
    expect(standingIn()).toHaveDisplayValue('My location');
    await waitFor(() => expect(view().place).toMatchObject({ latitude: 17.5, longitude: 78.25 }));
    expect(panchangamApiClient.getPanchangam).toHaveBeenCalledWith(expect.objectContaining({
      latitude: 17.5, longitude: 78.25, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }));

    // a browser with no geolocation says the same
    Reflect.deleteProperty(navigator, 'geolocation');
    fireEvent.click(button('Use my location'));
    expect(screen.getByRole('status')).toHaveTextContent('Still showing your location.');
  });

  // The Sun, the Moon and the Earth's turn are the same everywhere at one instant.
  it.each([
    ['loads', false, () => new Promise<never>(() => {})],
    ['cannot load', false, () => Promise.reject(new TypeError('Failed to fetch'))],
    ['cannot load, after opening on saved data', true, () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('stands on a new place at once while its sky %s', async (_, openedOffline, answer) => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const caches = fakeCaches();
    vi.stubGlobal('caches', caches);
    const away = () => {
      vi.mocked(fetchSkyViewSeries).mockImplementation(answer);
      vi.mocked(panchangamApiClient.getPanchangam).mockImplementation(answer);
    };
    let page = render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    if (openedOffline) {
      // of Sydney, only the panel's day is saved
      vi.mocked(fetchSkyViewSeries).mockImplementation(answer);
      standIn('Sydney, Australia');
      await waitFor(() => expect([...caches.stores.get('panchangam-saved-sky-v1')!.keys()].join()).toMatch(/day%7C-33\.87/));
      page.unmount();
      away();
      webgl.views = [];
      page = render(<SkyWindow />);
      await waitFor(() => expect(screen.getByText('Offline: saved data.')).toBeInTheDocument());
      // the notice can come before the first picture is drawn
      await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    }
    const { gast, sun, moon } = view().moment;
    away();

    standIn('Sydney, Australia');
    expect(view().place.name).toBe('Sydney');
    expect(view().moment).toMatchObject({ sun, moon });
    expect(view().moment.gast).toBeCloseTo(gast, 6);
    // the camera turns to the Moon of the new place, as it does with a loaded sky
    const { yaw } = aimAt(altaz(dirE(moon, 1), frameAt(view().place, gast)), 390, 506);
    expect(view().yaw).toBeCloseTo(yaw, 6);
    // a saved sky says so, with the place it was computed for
    const notice = screen.queryByText('Offline: saved data.')?.parentElement;
    if (openedOffline) expect(notice).toHaveTextContent(/, at Milpitas \(37\.43/);
    else expect(notice).toBeUndefined();
    if (openedOffline) {
      await waitFor(() => expect(screen.getAllByText('Offline: saved data.').map(e => e.parentElement!.textContent))
        .toEqual([expect.stringContaining('at Sydney (-33.87'), expect.stringContaining('at Milpitas (37.43')]));
    }

    fireEvent.click(button('Pull back to space'));
    standIn('London, England');
    expect(view()).toMatchObject({ place: { name: 'London' }, zoom: 1 });
  });

  it('turns to the Moon again when it goes back to the last saved sky of a new place', async () => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('caches', fakeCaches());
    const drawn = (place: string, ms: number) => waitFor(() => {
      expect(view()?.place.name).toBe(place);
      expect(Math.abs(view().moment.ms - ms)).toBeLessThan(HOUR);
      expect(document.querySelector('#lit')).toBeInTheDocument();
    });
    const saved = NOW - 79 * HOUR;
    answerAsAsked();
    vi.setSystemTime(saved);
    const page = render(<SkyWindow />);
    await drawn('Milpitas', saved);
    standIn('Sydney, Australia');
    await drawn('Sydney', saved);
    page.unmount();

    vi.setSystemTime(NOW);
    render(<SkyWindow />);
    await drawn('Milpitas', NOW);
    answerAsAsked(noNetwork);
    standIn('Sydney, Australia');
    await drawn('Sydney', saved);
    const { moment, place, yaw } = view();
    expect(yaw).toBeCloseTo(aimAt(altaz(dirE(moment.moon, 1), frameAt(place, moment.gast)), 390, 506).yaw, 6);
  });

  it('draws new places from a loaded month while their own months load', async () => {
    reducedMotion(true);
    const DAYS = 5 * 24 * 60;
    answerAsAsked();
    render(<SkyWindow />);
    await waitFor(() => expect(view()).toBeDefined());
    fireEvent.click(button('Pull back to space'));
    await waitFor(() => expect(monthRequests()).toHaveLength(3));
    slide(DAYS);
    await waitFor(() => expect(view().moment.ms).toBe(NOW + DAYS * 60_000));
    slide(0);

    answerAsAsked(({ count }) => (count === 249 ? new Promise<never>(() => {}) : undefined));
    standIn('London, England');
    // the panel's numbers come only from London's own day
    await waitFor(() => expect(screen.getByText(/face from London/)).toBeInTheDocument());
    slide(DAYS);
    expect(view()).toMatchObject({ place: { name: 'London' }, moment: { ms: NOW + DAYS * 60_000 } });
    standIn('Sydney, Australia');
    expect(view()).toMatchObject({ place: { name: 'Sydney' }, moment: { ms: NOW + DAYS * 60_000 } });
  });

  // the first row also sees the first paint, before the sky window's code has arrived
  it.each(['', '#sky-window'])('is at "%s", and shows a message without WebGL', async hash => {
    webgl.fake = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.location.hash = hash;
    const page = [document.documentElement, document.body];
    page.forEach(element => { element.style.background = 'rgb(1, 2, 3)'; });

    const { unmount } = render(<Root />);

    if (!hash) {
      expect(screen.getByRole('heading', { name: 'The sky above Milpitas' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Loading the sky picture');
      expect(screen.getByText(/11:50 AM \(now\)/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Calendar and other pages' })).toHaveAttribute('href', '#calendar');
    }

    expect(await screen.findByText(/The picture could not load here/)).toBeInTheDocument();
    fireEvent.click(button('See through'));
    expect(button('See through')).toHaveAttribute('aria-pressed', 'true');

    page.forEach(element => expect(element.style.backgroundColor).toBe('rgb(16, 18, 21)'));
    unmount();
    page.forEach(element => expect(element.style.backgroundColor).toBe('rgb(1, 2, 3)'));
  });

  it('pulls back to space and returns, and the slider covers a day or a month without asking again', async () => {
    let clock = 0;
    let frames: FrameRequestCallback[] = [];
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
    const seek = (ms: number) => act(() => {
      clock = ms;
      frames.splice(0).forEach(frame => frame(ms));
    });
    reducedMotion(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failing = false;
    let fail: ((reason: Error) => void) | undefined;
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count, stepMinutes }) => {
      if (count !== 249) return [snapshot(NOW - HOUR), snapshot(NOW + HOUR)];
      if (failing) return new Promise((_, reject) => { fail = reject; });
      return Array.from({ length: count }, (_, i) => snapshot(start.getTime() + i * stepMinutes * 60_000));
    });

    render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    expect(view()).toMatchObject({ zoom: 0, space: false });
    expect(range()).toEqual([-720, 720, 5]);
    expect(monthRequests()).toHaveLength(0);

    await act(async () => { fireEvent.click(button('Pull back to space')); });
    expect(screen.getByRole('heading', { name: 'Sun, Moon and tithi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Find the Moon' })).not.toBeInTheDocument();
    expect(button('One month')).toHaveAttribute('aria-pressed', 'true');
    expect(range()).toEqual([-21600, 21600, 60]);
    seek(650);
    expect(view().zoom).toBeGreaterThan(0);
    expect(view().zoom).toBeLessThan(.25);
    seek(1300);
    expect(view().zoom).toBeCloseTo(.5, 6);
    seek(2599);
    expect(view().zoom).toBeLessThan(1);
    seek(2600);
    expect(view()).toMatchObject({ zoom: 1, space: true, moment: { ms: NOW } });
    expect(frames).toHaveLength(0);

    expect(monthRequests().map(r => [r.start.toISOString(), r.count, r.stepMinutes])).toEqual([
      ['2026-12-10T23:00:00.000Z', 249, 60],
      ['2026-12-21T08:00:00.000Z', 249, 60],
      ['2026-12-31T17:00:00.000Z', 249, 60],
    ]);
    const asked = vi.mocked(fetchSkyViewSeries).mock.calls.length;
    for (const minutes of [-21600, -60, 7200, 21600]) {
      slide(minutes);
      expect(view().moment.ms).toBe(NOW + minutes * 60_000);
    }
    expect(fetchSkyViewSeries).toHaveBeenCalledTimes(asked);
    slide(120);

    // back on the ground: the same place and moment, one day on the slider
    fireEvent.click(button('Back to the ground'));
    seek(5200);
    expect(view()).toMatchObject({ zoom: 0, space: false, place: { name: 'Milpitas' }, moment: { ms: NOW + 2 * HOUR } });
    expect(range()).toEqual([-720, 720, 5]);

    await act(async () => { fireEvent.click(button('One month')); });
    expect(range()).toEqual([-21600, 21600, 1440]);
    const before = vi.mocked(fetchSkyViewSeries).mock.calls.length;
    slide(3 * 1440);
    expect(view().moment.ms).toBe(NOW + 2 * HOUR + 3 * 24 * HOUR);
    expect(fetchSkyViewSeries).toHaveBeenCalledTimes(before);
    expect(monthRequests()).toHaveLength(3);
    fireEvent.click(button('One day'));
    expect(range()).toEqual([-720, 720, 5]);

    // the wheel: a small turn does nothing, and a second turn the same way does not start again
    const canvas = screen.getByRole('img', { name: /^You on top/ });
    fireEvent.wheel(canvas, { deltaY: 5 });
    expect(button('Pull back to space')).toBeInTheDocument();
    reducedMotion(true);
    await act(async () => { fireEvent.wheel(canvas, { deltaY: 100 }); });
    // with reduced motion the view is there at once
    expect(frames).toHaveLength(0);
    expect(view()).toMatchObject({ zoom: 1, space: true });
    fireEvent.click(button('One day'));
    fireEvent.wheel(canvas, { deltaY: 100 });
    expect(button('One day')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.wheel(canvas, { deltaY: -100 });
    expect(view()).toMatchObject({ zoom: 0, space: false });

    failing = true;
    fireEvent.click(button('Now'));
    fireEvent.change(screen.getByLabelText('Standing in'), { target: { value: '1' } });
    await act(async () => { fireEvent.click(button('One month')); });
    // the message alone, with the same sky, draws again, so that the names move off it
    const drawn = webgl.views.length;
    await act(async () => { fail!(new Error('offline')); });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the sky numbers');
    expect(webgl.views).toHaveLength(drawn + 1);
  });

  it('shows the tithi slice, nakshatra and rashi of the day view at every hour of a month', async () => {
    reducedMotion(true);
    const first = Date.parse(month.start);
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count }) => {
      if (count !== 249) return [snapshot(NOW - HOUR), snapshot(NOW + HOUR)];
      const from = (start.getTime() - first) / HOUR;
      return month.hours.slice(from, from + count).map(([sun, moon, degrees], i) => ({
        ...snapshot(start.getTime() + i * HOUR),
        ayanamsa: { name: 'Lahiri', degrees },
        bodies: [
          { id: 'sun', ecliptic_coords: { longitude: sun, latitude: 0 } },
          { id: 'moon', ecliptic_coords: { longitude: moon, latitude: 0 } },
        ],
      }) as unknown as SkySnapshot);
    });
    // The day view's intervals. /sky-view crosses each edge about 70 s after them, so
    // a step that close to an edge may still show the one before.
    const dayView = (kind: string, ms: number) => month.intervals
      .filter(([k, , start, end]) => k === kind && ms >= Date.parse(String(start)) && ms < Date.parse(String(end)) + 90_000)
      .map(([, number]) => Number(number));

    render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    await act(async () => { fireEvent.click(button('Pull back to space')); });
    const wrong: string[] = [];
    for (let minutes = -21600; minutes <= 21600; minutes += 60) {
      slide(minutes);
      const { ms, sun, moon, ayanamsa } = view().moment;
      expect(ms).toBe(NOW + minutes * 60_000);
      if (!dayView('tithi', ms).includes(tithiSlice(sun, moon) + 1)) wrong.push(`tithi ${new Date(ms).toISOString()}`);
      if (!dayView('nakshatra', ms).includes(nakshatraIndex(moon, ayanamsa) + 1)) wrong.push(`nakshatra ${new Date(ms).toISOString()}`);
      // The day view has no rashi of its own: its nakshatra says which one or two it can be.
      // The panel then has to name the one that the picture draws.
      const named = screen.getByText("Moon's rashi").nextElementSibling!.textContent!;
      const possible = dayView('nakshatra', ms).flatMap(n => [(n - 1) * 40 / 3, n * 40 / 3 - .001].map(x => RASHIS[Math.floor((x % 360) / 30)]));
      if (named !== RASHIS[rashiIndex(moon, ayanamsa)] || !possible.includes(named)) wrong.push(`rashi ${new Date(ms).toISOString()}`);
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  it('labels saved data with its time and place when the network is lost, until live data is back', async () => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const caches = fakeCaches();
    vi.stubGlobal('caches', caches);
    const day = await panchangamApiClient.getPanchangam({} as never);
    let lost = { sky: false, month: false, days: false };
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ count }) => {
      if (count === 249 ? lost.month : lost.sky) throw new TypeError('Failed to fetch');
      return [snapshot(NOW - HOUR), snapshot(NOW + HOUR)];
    });
    // offline, the API client answers with a placeholder day
    vi.mocked(panchangamApiClient.getPanchangam).mockImplementation(async () => (lost.days ? {} as PanchangamData : day));
    const notice = () => screen.queryByText('Offline: saved data.')?.parentElement;
    const offline = { sky: true, month: true, days: true };
    const open = async () => {
      webgl.views = [];
      const view = render(<SkyWindow />);
      await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
      return view;
    };
    const reconnect = async () => {
      lost = { sky: false, month: false, days: false };
      await act(async () => { window.dispatchEvent(new Event('online')); });
      await waitFor(() => expect(notice()).toBeUndefined());
    };

    let view = await open();
    await act(async () => { fireEvent.click(button('One month')); });
    // three days, their series (one sunrise in this fixture) and the three parts of the month
    await waitFor(() => expect(caches.stores.get('panchangam-saved-sky-v1')?.size).toBe(7));
    expect(notice()).toBeUndefined();
    view.unmount();

    // the same day, offline
    lost = offline;
    view = await open();
    await waitFor(() => expect(notice()).toHaveTextContent(
      /Computed for Dec 26, 2026, 7:20\sAM PST to Dec 27, 2026, 7:20\sAM PST, at Milpitas \(37\.43, -121\.9\d\)\. Saved Dec 26, 2026, 11:50\sAM PST\./,
    ));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await reconnect();
    view.unmount();

    // only the month is out of reach
    lost = { sky: false, month: true, days: false };
    view = await open();
    expect(notice()).toBeUndefined();
    await act(async () => { fireEvent.click(button('One month')); });
    await waitFor(() => expect(notice()).toBeDefined());
    await reconnect();
    view.unmount();

    // days later, offline: the view goes back to the last saved sky and says so
    vi.setSystemTime(NOW + 5 * 24 * HOUR);
    lost = offline;
    view = await open();
    await waitFor(() => expect(notice()).toHaveTextContent(/Saved Dec 26, 2026/));
    expect(screen.getByText(/^Milpitas, Sat, Dec 26, 2026/)).not.toHaveTextContent('(now)');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    lost = { sky: false, month: false, days: false };
    await act(async () => { fireEvent.click(button('Now')); });
    await waitFor(() => expect(notice()).toBeUndefined());
  });
});
