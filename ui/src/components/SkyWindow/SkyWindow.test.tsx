import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../../Root';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import { fetchComingEclipses, type ComingEclipse } from '../../services/eclipseApi';
import { fetchSkyViewSeries, type SkySnapshot } from '../../services/skyViewApi';
import { fakeCaches } from '../../test/fakeCaches';
import type { PanchangamData } from '../../types/panchangam';
import fixture from './eclipses.fixture.json';
import type { GroundView } from './groundScene';
import month from './skyMonthMilpitas.fixture.json';
import { PLACES, RASHIS, aimAt, altaz, dirE, frameAt, moonAndRashi, nakshatraIndex, rashiIndex, tithiSlice, type Hit } from './skyMath';
import { SkyWindow } from './SkyWindow';

const webgl = vi.hoisted(() => ({ fake: true, views: [] as unknown[], hits: [] as unknown[] }));
vi.mock('../../services/skyViewApi', () => ({ fetchSkyViewSeries: vi.fn() }));
vi.mock('../../services/eclipseApi', () => ({ fetchComingEclipses: vi.fn() }));
// jsdom has no WebGL. With `fake` off, the real renderer meets the missing context and throws.
vi.mock('./groundScene', async importOriginal => {
  const real = await importOriginal<typeof import('./groundScene')>();
  return {
    createGroundScene: (...args: Parameters<typeof real.createGroundScene>) => (webgl.fake
      ? { resize: () => {}, draw: (view: GroundView) => webgl.views.push(structuredClone(view)), hits: () => webgl.hits as Hit[], dispose: () => {} }
      : real.createGroundScene(...args)),
  };
});

const NOW = Date.parse('2026-12-26T19:50:00Z');

// Late morning in Milpitas: the Sun is up and the Moon is below the horizon.
const snapshot = (ms: number) => ({
  timestamp: new Date(ms).toISOString(),
  ayanamsa: { name: 'Lahiri', degrees: 24.23 },
  local_sidereal_time: 273,
  bodies: [
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0, distance: .984 }, topocentric: { azimuth: 180, altitude: 29, distance: .984 } },
    { id: 'moon', ecliptic_coords: { longitude: 135, latitude: 1, distance: .0025 }, topocentric: { azimuth: 300, altitude: -20, distance: .0025 } },
  ],
  nodes: { rahu: { sidereal_longitude: 300, longitude: 320 } },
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
  webgl.hits = [];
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

describe('the widget and the tabs (#301)', () => {
  const when = () => document.querySelector('#when')!.textContent;
  const tab = (name: string) => screen.getByRole('tab', { name });
  const widget = () => screen.queryByRole('complementary', { name: 'Right now' });

  it('are added to the page: the Sky tab is on show, and the space view makes the widget small', async () => {
    reducedMotion(true);
    answerAsAsked();
    render(<SkyWindow />);
    await waitFor(() => expect(view()?.zoom).toBe(0));
    expect(tab('Sky')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('What the Surya Siddhanta says')).toBeVisible();
    expect(widget()).not.toHaveClass('slim');
    fireEvent.click(button('Pull back to space'));
    expect(view().zoom).toBe(1);
    expect(widget()).toHaveClass('slim');
    fireEvent.click(button('Back to the ground'));
    expect(view().zoom).toBe(0);
    expect(widget()).not.toHaveClass('slim');
  });

  it('opens the day, goes to the sankranti, and a tap on the picture still opens its verse', async () => {
    answerAsAsked();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    vi.stubGlobal('innerWidth', 390);
    render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    fireEvent.click(button('What to do today'));
    expect(tab('Day')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Dinakarma' })).toBeVisible();
    fireEvent.click(tab('Month'));
    fireEvent.click(screen.getByRole('button', { name: /See the sky at that moment/ }));
    expect(when()).toMatch(/Jan 14, 2027/);
    expect(scrolled.mock.instances.pop()).toBe(document.querySelector('#stage'));
    expect(button('Now')).toBeEnabled();

    webgl.hits = [{ x: 100, y: 100, verse: 'moon' }];
    const canvas = document.querySelector('canvas#gl')!;
    (canvas as HTMLCanvasElement).setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) {
      fireEvent(canvas, Object.assign(new MouseEvent(type, { bubbles: true, clientX: 100, clientY: 100 }), { pointerId: 1 }));
    }
    expect(tab('Sky')).toHaveAttribute('aria-selected', 'true');
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it.each([
    ['keeps the clock time', '2026-12-26T19:50:00Z', 'Sun, Nov 8, 2026, 11:50 AM'],
    ['shows noon when the day would not have started yet', '2026-12-26T10:00:00Z', 'Sun, Nov 8, 2026, 12:00 PM'],
  ])('going to a day %s', async (_, now, shown) => {
    vi.setSystemTime(Date.parse(now));
    answerAsAsked();
    render(<SkyWindow />);
    await waitFor(() => expect(widget()).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Go to a day'), { target: { value: '2026-11-08' } });
    expect(when()).toBe(`Milpitas, ${shown}`);
  });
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
    expect(screen.getByText(/12:20 PM$/, { selector: '#when' })).toBeInTheDocument();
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

  const [annular, total] = fixture.coming.Milpitas as ComingEclipse[];
  const middle = Date.parse(annular.middle);
  const MINUTE = 60_000;
  // the fixture's annular eclipse reaches 183 minutes each side of its middle
  const REACH = 183;

  /** Frames and timers run only when the test says so. */
  function clockwork() {
    let clock = 0;
    let frames = new Map<number, FrameRequestCallback>();
    let ids = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => { frames.set(++ids, frame); return ids; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
    return {
      running: () => frames.size,
      /** Moves the clock on by `ms`, and draws one frame. */
      tick: (ms: number) => act(() => {
        clock += ms;
        vi.advanceTimersByTime(ms);
        const due = [...frames.values()];
        frames = new Map();
        due.forEach(frame => frame(clock));
      }),
    };
  }

  /** Fakes the timeouts too. A second call to useFakeTimers alone keeps the first one's list. */
  const fakeTimeouts = () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW });
  };

  // home's list for Milpitas and Hyderabad; for another place, what Luxor sees of the total eclipse
  const answer = async (after: number, { latitude }: { latitude: number }) => {
    const list = (latitude > 30 ? fixture.coming.Milpitas : fixture.coming.Hyderabad) as ComingEclipse[];
    if (latitude !== 25.69) return list;
    const at = (minutes: number) => new Date(Date.parse(total.middle) + minutes * MINUTE).toISOString();
    return [{ ...list.find(e => Date.parse(e.middle) > after)!, local: { visible: true, fraction: 1, start: at(-80), middle: at(0), end: at(76) } }];
  };
  const openSky = async () => {
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count, stepMinutes }) =>
      Array.from({ length: count }, (_, i) => snapshot(start.getTime() + i * stepMinutes * MINUTE)));
    vi.mocked(fetchComingEclipses).mockReset().mockImplementation(answer);
    const rendered = render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    return rendered;
  };
  const press = async (name: string) => { await act(async () => { fireEvent.click(button(name)); }); };
  /** The buttons on the picture. */
  const names = () => [...document.querySelectorAll('#stage button')].map(b => b.getAttribute('aria-label') ?? b.textContent);
  const title = () => screen.getByRole('heading', { level: 1 }).textContent;
  const eclipseView = () => view().eclipse!;
  const stage = () => screen.getAllByRole('img')[0];

  it('with reduced motion goes straight to the middle of the eclipse, and each button works', async () => {
    const clock = clockwork();
    reducedMotion(true);
    await openSky();
    fireEvent.click(button('See through'));

    await press('Next eclipse');
    expect(fetchComingEclipses).toHaveBeenLastCalledWith(NOW - 60 * MINUTE, expect.objectContaining({ name: 'Milpitas' }));
    // no race and no flight: no daily series, no frame, and close up at the middle
    expect(vi.mocked(fetchSkyViewSeries).mock.calls.filter(([r]) => r.stepMinutes === 1440)).toHaveLength(0);
    expect(clock.running()).toBe(0);
    expect(view()).toMatchObject({ zoom: 1, see: false, moment: { ms: middle } });
    expect(eclipseView()).toMatchObject({ eT: 1, cT: 1, body: 'sun', open: true });
    expect(title()).toBe('Ring eclipse of the Sun');
    expect(screen.getByText(/^Milpitas time, Sat, Feb 6, 2027/)).toBeInTheDocument();
    expect(range()).toEqual([-REACH, REACH, 1]);
    expect(screen.queryByRole('button', { name: 'Pull back to space' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Now' })).not.toBeInTheDocument();

    await press('Whole picture');
    expect(eclipseView().cT).toBe(0);
    await press('Close up');
    expect(eclipseView().cT).toBe(1);

    slide(-REACH);
    expect(view().moment.ms).toBe(middle - REACH * MINUTE);
    await press('Play');
    expect(view().moment.ms).toBe(middle + REACH * MINUTE);
    expect(clock.running()).toBe(0);

    await press('Zoom in');
    expect(eclipseView().orbit.uz).toBeCloseTo(.35, 6);
    await press('Zoom out');
    await press('Zoom out');
    expect(eclipseView().orbit.uz).toBeCloseTo(-.35, 6);

    await press('Next one');
    expect(title()).toBe('Total eclipse of the Sun');
    expect(eclipseView().orbit).toEqual({ ua: 0, ue: 0, uz: 0 });

    await press('Close');
    expect(title()).toBe('The sky above Milpitas');
    expect(screen.getByText(/11:50 AM \(now\)/)).toBeInTheDocument();
    expect(view()).toMatchObject({ zoom: 0, space: false, moment: { ms: NOW } });
    expect(view().eclipse).toMatchObject({ eT: 0, cT: 0, open: false });
    expect(button('Next eclipse')).toBeInTheDocument();
    expect(range()).toEqual([-720, 720, 5]);
  });

  it('races to the eclipse, waits on the whole picture, moves in and plays', async () => {
    const clock = clockwork();
    reducedMotion(false);
    await openSky();
    fakeTimeouts();

    await press('Next eclipse');
    expect(title()).toBe('When shadows line up');
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(slider()).toBeDisabled();
    clock.tick(1300);
    expect(view().zoom).toBeCloseTo(.5, 6);
    clock.tick(1300);
    expect(eclipseView()).toMatchObject({ eT: 1, cT: 0, body: null });

    // the race: 41 days take the shortest race, 3.5 s
    clock.tick(1750);
    expect(view().moment.ms).toBeCloseTo((NOW + middle - REACH * MINUTE) / 2, -3);
    expect(screen.getByText('January 2027')).toBeInTheDocument();
    clock.tick(1750);
    expect(view().moment.ms).toBe(middle - REACH * MINUTE);
    expect(title()).toBe('Ring eclipse of the Sun');
    expect(slider()).toBeEnabled();

    // two seconds on the whole picture, then close in
    clock.tick(1999);
    expect(clock.running()).toBe(0);
    clock.tick(1);
    clock.tick(950);
    expect(eclipseView().cT).toBeCloseTo(.5, 6);
    clock.tick(950);
    expect(eclipseView().cT).toBe(1);
    expect(button('Pause')).toBeInTheDocument();
    clock.tick(4000);
    expect(view().moment.ms).toBeCloseTo(middle - REACH / 2 * MINUTE, -3);
    await press('Pause');
    expect(clock.running()).toBe(0);
    await press('Play');
    // the rest of the slider, at the slider's pace: 15 s for all of it
    clock.tick(15_000 * .75);
    expect(view().moment.ms).toBe(middle + REACH * MINUTE);
    expect(button('Play')).toBeInTheDocument();
    // at the end, Play starts over
    await press('Play');
    clock.tick(7500);
    expect(view().moment.ms).toBeCloseTo(middle, -3);
  });

  // the second number is how far into the run of events the button is pressed
  it.each([
    ['the flight', 1000, 'Zoom in'], ['the race', 4000, 'Zoom in'], ['the race', 4000, 'Zoom out'], ['the race', 4000, 'Close'],
    ['the pause', 6500, 'Play'], ['the pause', 6500, 'Whole picture'], ['the pause', 6500, 'Next one'], ['the pause', 6500, 'Close'],
    ['the move in', 9000, 'Play'], ['the move in', 9000, 'Whole picture'], ['the move in', 9000, 'Zoom out'],
    ['the move in', 9000, 'Next one'], ['the move in', 9000, 'Close'],
  ])('during %s (at %s ms) a tap on "%s" does not break the view', async (_, after, name) => {
    const clock = clockwork();
    reducedMotion(false);
    await openSky();
    fakeTimeouts();
    const through = (ms: number) => { for (let at = 0; at < ms; at += 100) clock.tick(100); };

    await press('Next eclipse');
    through(after);
    if (after < 6100) expect(names()).toEqual(['Close', 'Zoom in', 'Zoom out']);
    await press(name);
    through(30_000);

    expect(clock.running()).toBe(0);
    if (name === 'Close') {
      expect(title()).toBe('The sky above Milpitas');
      expect(view()).toMatchObject({ zoom: 0, space: false });
      // the present moment, as it was when the view was closed
      expect(view().moment.ms).toBeGreaterThanOrEqual(NOW + after);
      expect(view().moment.ms).toBeLessThanOrEqual(Date.now());
      expect(view().eclipse).toMatchObject({ eT: 0, cT: 0, open: false });
      return;
    }
    const [shown, reach] = name === 'Next one' ? [total, 157] : [annular, REACH];
    expect(title()).toBe(shown === total ? 'Total eclipse of the Sun' : 'Ring eclipse of the Sun');
    const whole = name === 'Whole picture';
    expect(view().zoom).toBe(1);
    expect(eclipseView()).toMatchObject({ eT: 1, cT: whole ? 0 : 1, body: 'sun', open: true });
    // Play goes to the end; Whole picture stops the run at its start; the rest run it through to the middle
    const ends = name === 'Play' ? reach : whole ? -reach : 0;
    expect(view().moment.ms).toBe(Date.parse(shown.middle) + ends * MINUTE);
    expect(button(whole ? 'Close up' : 'Whole picture')).toBeInTheDocument();
  });

  it('turns and zooms by one finger, two fingers, a mouse and the keys, and names Rahu when tapped', async () => {
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    const canvas = stage();
    canvas.setPointerCapture = () => {};
    // jsdom has no PointerEvent: a mouse event that carries the pointer's number
    const pointer = (type: string, pointerId: number, clientX: number, clientY: number) => fireEvent(canvas,
      Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), { pointerId }));
    const orbit = () => eclipseView().orbit;
    expect(canvas).toHaveAttribute('tabindex', '0');
    expect(screen.getByText('Drag to turn, pinch or scroll to zoom')).toBeInTheDocument();

    // one finger, or a mouse button held down, turns
    pointer('pointerdown', 1, 100, 100);
    pointer('pointermove', 1, 130, 110);
    pointer('pointerup', 1, 130, 110);
    expect([orbit().ua, orbit().ue]).toEqual([12, 3]);
    expect(screen.queryByText('Drag to turn, pinch or scroll to zoom')).not.toBeInTheDocument();

    // two fingers zoom, and do not turn
    pointer('pointerdown', 1, 100, 100);
    pointer('pointerdown', 2, 200, 100);
    pointer('pointermove', 2, 300, 100);
    expect(orbit()).toMatchObject({ ua: 12, ue: 3, uz: expect.closeTo(Math.log(2), 6) });
    pointer('pointerup', 2, 300, 100);
    pointer('pointercancel', 1, 100, 100);

    fireEvent.wheel(canvas, { deltaY: -100 });
    expect(orbit().uz).toBeCloseTo(Math.log(2) + .25, 6);
    // the wheel does not leave for the ground
    expect(title()).toBe('Ring eclipse of the Sun');

    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowDown', '-', 'a']) fireEvent.keyDown(canvas, { key });
    expect(orbit()).toMatchObject({ ua: 4, ue: 9, uz: expect.closeTo(Math.log(2), 6) });

    webgl.hits = [{ x: 50, y: 60, word: 'Rahu' }];
    pointer('pointerdown', 1, 50, 60);
    pointer('pointerup', 1, 50, 60);
    expect(screen.getByRole('tooltip')).toHaveTextContent('crosses the Sun\'s path going north');
    webgl.hits = [{ x: 50, y: 60, word: 'Ketu' }];
    fireEvent(canvas, Object.assign(new MouseEvent('pointermove', { bubbles: true, clientX: 50, clientY: 60 }), { pointerType: 'mouse' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('always opposite Rahu');
  });

  it('says so when the eclipse cannot be loaded, and a later try works', async () => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openSky();
    vi.mocked(fetchComingEclipses).mockRejectedValueOnce(new Error('offline'));

    await press('Next eclipse');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the eclipse');
    expect(title()).toBe('The sky above Milpitas');

    // the message goes with the next thing that is done
    await press('Pull back to space');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await press('Next eclipse');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(title()).toBe('Ring eclipse of the Sun');
  });

  const text = (selector: string) => document.querySelector(selector)!.textContent;
  const rows = () => [...document.querySelectorAll('#eList button')];
  const pick = (date: string) => act(async () => { fireEvent.click(rows().find(r => r.textContent!.startsWith(date))!); });
  const chooseHome = async (name: string) => {
    const select = screen.getByLabelText<HTMLSelectElement>('Standing in');
    const value = [...select.options].find(o => o.textContent!.startsWith(name))!.value;
    await act(async () => { fireEvent.change(select, { target: { value } }); });
  };
  const totalMiddle = Date.parse(total.middle);

  it('stands under the shadow in the place\'s own time, and goes back to space', async () => {
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    await pick('Aug 2, 2027');
    expect(title()).toBe('Total eclipse of the Sun');
    expect(text('#when')).toBe('Milpitas time, Mon, Aug 2, 2027, 3:06 AM');
    expect(text('#eCap')).toBe('Not over Milpitas. Stand under the shadow to see it.');

    await press('Stand in Luxor');
    expect(text('#when')).toBe('Luxor, Mon, Aug 2, 2027, 1:06 PM');
    expect(text('#eCap')).toMatch(/^From Luxor: \d+% of the Sun is covered now\.$/);
    expect(range()).toEqual([-84, 84, 1]);
    expect(view()).toMatchObject({ zoom: 0, place: { name: 'Luxor' }, moment: { ms: totalMiddle } });
    expect(eclipseView()).toMatchObject({ eT: 0, cT: 0, gE: 1, ground: true, open: true });
    expect(names().slice(0, 4)).toEqual(['Close', 'See it from space', 'Next one', 'Play']);
    expect(screen.queryByText('Drag to turn, pinch or scroll to zoom')).not.toBeInTheDocument();

    // a drag looks around, and the wheel stays on the ground
    const canvas = stage();
    canvas.setPointerCapture = () => {};
    const { yaw } = view();
    for (const [type, x] of [['pointerdown', 100], ['pointermove', 160], ['pointerup', 160]] as const) {
      fireEvent(canvas, Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 100 }), { pointerId: 1 }));
    }
    expect(view().yaw).not.toBe(yaw);
    fireEvent.wheel(canvas, { deltaY: 100 });
    fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
    expect(eclipseView()).toMatchObject({ gE: 1, orbit: { ua: 0, ue: 0, uz: 0 } });

    slide(20);
    await press('See it from space');
    expect(text('#when')).toBe('Milpitas time, Mon, Aug 2, 2027, 3:26 AM');
    expect(eclipseView()).toMatchObject({ eT: 1, cT: 1, gE: 0, ground: false });
    expect(Number((slider() as HTMLInputElement).value)).toBe(20);
    expect(button('Whole picture')).toBeInTheDocument();
  });

  it('gives the panel of an eclipse: the list, the verses, and the first one for a tap on the Earth', async () => {
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    expect(rows()).toHaveLength(8);
    expect(rows()[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'What is what' })).toBeInTheDocument();
    expect(screen.getByText(/Never look at the Sun without eclipse glasses/)).toBeInTheDocument();
    expect(button('When it happens')).toHaveAttribute('aria-pressed', 'true');

    webgl.hits = [{ x: 50, y: 60, verse: 'you' }];
    const canvas = stage();
    canvas.setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) {
      fireEvent(canvas, Object.assign(new MouseEvent(type, { bubbles: true, clientX: 50, clientY: 60 }), { pointerId: 1 }));
    }
    expect(button('Rahu')).toHaveAttribute('aria-pressed', 'true');
    // the next eclipse opens the book where it says when they happen
    await press('Next one');
    expect(button('When it happens')).toHaveAttribute('aria-pressed', 'true');
    // after the last one the list starts again
    await pick('Jan 14, 2029');
    await press('Next one');
    expect(title()).toBe('Ring eclipse of the Sun');

    await press('Close');
    expect(screen.queryByText(/Never look at the Sun/)).not.toBeInTheDocument();
  });

  it('changes the list and the words with home, in space and on the ground', async () => {
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    await pick('Aug 2, 2027');
    expect(rows()[1].textContent).toContain('Best near Luxor');
    await chooseHome('Hyderabad');
    expect(rows()[1].textContent).toContain('Seen from Hyderabad');
    expect(text('#when')).toMatch(/^Hyderabad time, Mon, Aug 2, 2027, 3:3\d PM$/);
    expect(text('#eHome')).toMatch(/^You can see it from Hyderabad: \d+% covered at most, at \d+:\d\d PM\.$/);
    expect(title()).toBe('Total eclipse of the Sun');

    // on the ground the person stays where they stand
    await press('Stand in Luxor');
    await chooseHome('Milpitas');
    expect(text('#when')).toMatch(/^Luxor, /);
    expect(text('#eHome')).toBe('It cannot be seen from Milpitas. It can be seen from Luxor.');
    await press('See it from space');
    expect(text('#when')).toMatch(/^Milpitas time, /);
    await press('Close');
    expect(title()).toBe('The sky above Milpitas');
  });

  it.each([
    ['stays down when left alone', [], 'Total eclipse of the Sun', { eT: 0, cT: 0, gE: 1, ground: true, open: true }],
    ['finishes the way down before it plays', ['Play'], 'Total eclipse of the Sun', { eT: 0, cT: 0, gE: 1, ground: true, open: true }],
    ['goes back up', ['See it from space'], 'Total eclipse of the Sun', { eT: 1, cT: 1, gE: 0, ground: false, open: true }],
    ['goes all the way up to the whole picture', ['See it from space', 'Whole picture'], 'Total eclipse of the Sun',
      { eT: 1, cT: 0, gE: 0, ground: false, open: true }],
    ['goes on to the next one', ['Next one'], 'Partial eclipse of the Moon', { eT: 1, cT: 1, gE: 0, ground: false, open: true }],
    ['closes', ['Close'], 'The sky above Milpitas', { eT: 0, cT: 0, gE: 0, open: false }],
  ])('flies down to the place, and %s', async (_, taps, heading, ends) => {
    const clock = clockwork();
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    await pick('Aug 2, 2027');
    slide(-60);
    reducedMotion(false);
    fakeTimeouts();
    const through = (ms: number) => { for (let at = 0; at < ms; at += 100) clock.tick(100); };

    await press('Stand in Luxor');
    // from before the middle, the whole of it is played: from the first touch
    expect(view().moment.ms).toBe(totalMiddle - 84 * MINUTE);
    through(1300);
    expect(eclipseView().gE).toBeCloseTo(.5, 1);
    for (const name of taps) {
      await press(name);
      through(1300);
    }
    if (!taps.length) {
      through(1300 + 4500);
      expect(view().moment.ms).toBeCloseTo(totalMiddle - 42 * MINUTE, -5);
      expect(button('Pause')).toBeInTheDocument();
    }
    through(40_000);
    expect(clock.running()).toBe(0);
    expect(title()).toBe(heading);
    expect(view().eclipse).toMatchObject(ends);
    expect(view().zoom).toBe(ends.eT);
    if (!taps.length) expect(view().moment.ms).toBe(totalMiddle);
  });

  it('says so when the place or the new home cannot be loaded, and stays where it is', async () => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openSky();
    await press('Next eclipse');
    await press('Next one');
    vi.mocked(fetchComingEclipses).mockRejectedValueOnce(new Error('offline'));
    await press('Stand in Luxor');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the eclipse');
    expect(eclipseView()).toMatchObject({ eT: 1, cT: 1, gE: 0, ground: false });
    await press('Stand in Luxor');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    vi.mocked(fetchComingEclipses).mockRejectedValueOnce(new Error('offline'));
    await chooseHome('Hyderabad');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the eclipse');
    expect(eclipseView().gE).toBe(1);
  });

  it('keeps looking at the eclipse when a new home has only an old saved sky', async () => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const caches = fakeCaches();
    vi.stubGlobal('caches', caches);
    answerAsAsked();
    vi.setSystemTime(NOW - 79 * HOUR);
    const earlier = await openSky();
    await chooseHome('Sydney');
    await waitFor(() => expect(screen.getByText(/face from Sydney/)).toBeInTheDocument());
    earlier.unmount();

    vi.setSystemTime(NOW);
    await openSky();
    await press('Next eclipse');
    await press('Next one');
    await press('Stand in Luxor');
    const { yaw, pitch } = view();
    vi.mocked(fetchSkyViewSeries).mockImplementation(noNetwork);
    vi.mocked(panchangamApiClient.getPanchangam).mockImplementation(noNetwork);
    await chooseHome('Sydney');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(view()).toMatchObject({ yaw, pitch, place: { name: 'Luxor' } });
    // closed, the sky window goes to that saved sky
    await press('Close');
    await waitFor(() => expect(view().moment.ms).toBe(NOW - 79 * HOUR));
  });

  it('races to an eclipse years away with the true sky of every day on the way', async () => {
    const clock = clockwork();
    reducedMotion(true);
    await openSky();
    await press('Next eclipse');
    const moonAt = (ms: number) => (135 + (ms - NOW) / (24 * HOUR) * 13.18) % 360;
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count, stepMinutes }) => {
      if (count > 288) throw new Error('the API takes at most 288');
      return Array.from({ length: count }, (_, i) => {
        const ms = start.getTime() + i * stepMinutes * MINUTE, sky = snapshot(ms);
        sky.bodies[1].ecliptic_coords.longitude = moonAt(ms);
        return sky;
      });
    });
    reducedMotion(false);
    fakeTimeouts();

    await pick('Dec 31, 2028');
    clock.tick(900);
    for (let second = 1; second <= 7; second += 1) {
      clock.tick(1000);
      const { ms, moon } = view().moment;
      expect(Math.abs((moon - moonAt(ms) + 540) % 360 - 180)).toBeLessThan(.01);
    }
    expect(view().moment.ms).toBeGreaterThan(Date.parse('2028-11-01'));
  });

  /** Holds back the next answer of the eclipse service until the test gives it, or fails it. */
  const holdAnswer = () => {
    let give: (ok: boolean) => Promise<void> = async () => {};
    vi.mocked(fetchComingEclipses).mockImplementationOnce((after, place) => new Promise((resolve, reject) => {
      give = async ok => act(async () => { if (ok) resolve(await answer(after, place)); else reject(new Error('offline')); });
    }));
    return (ok: boolean) => give(ok);
  };
  const inSpaceOver = (home: string) => {
    expect(text('#when')).toMatch(new RegExp(`^${home} time, `));
    expect(text('#eList')).toContain(`Seen from ${home}`);
    expect(eclipseView()).toMatchObject({ eT: 1, gE: 0, ground: false });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  };
  it.each<[string, string, () => Promise<void>]>([
    ['the place to stand, after another button', 'Milpitas', async () => {
      const give = holdAnswer();
      await press('Stand in Accra');
      await press('Whole picture');
      await give(true);
    }],
    ['a home that is no longer chosen', 'London', async () => {
      const giveOld = holdAnswer();
      await chooseHome('Hyderabad');
      const giveNew = holdAnswer();
      await chooseHome('London');
      await giveOld(true);
      await giveNew(true);
    }],
    ['the next eclipse, asked for the old home', 'Hyderabad', async () => {
      const give = holdAnswer();
      await press('Next one');
      await chooseHome('Hyderabad');
      await give(true);
      expect(title()).toBe('Total eclipse of the Sun');
    }],
    ['a failed home, after the next eclipse came', 'London', async () => {
      const give = holdAnswer();
      await chooseHome('London');
      await press('Next one');
      await give(false);
    }],
    ['a failed home, before the next eclipse came', 'London', async () => {
      const giveHome = holdAnswer();
      await chooseHome('London');
      const giveNext = holdAnswer();
      await press('Next one');
      await giveHome(false);
      await giveNext(true);
    }],
    ['a failed home, and then the old home again', 'Milpitas', async () => {
      const give = holdAnswer();
      await chooseHome('London');
      await give(false);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      await chooseHome('Milpitas');
    }],
  ])('is not misled by a late or failed answer: %s', async (_, home, steps) => {
    reducedMotion(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openSky();
    await press('Next eclipse');
    await steps();
    inSpaceOver(home);
  });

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
    expect(screen.getByText(/^Milpitas, Sat, Dec 26, 2026/, { selector: '#when' })).not.toHaveTextContent('(now)');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    lost = { sky: false, month: false, days: false };
    await act(async () => { fireEvent.click(button('Now')); });
    await waitFor(() => expect(notice()).toBeUndefined());
  });
});
