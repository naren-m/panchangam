import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../../Root';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import { fetchNextEclipse, type Eclipse } from '../../services/eclipseApi';
import { fetchSkyViewSeries, type SkySnapshot } from '../../services/skyViewApi';
import type { PanchangamData } from '../../types/panchangam';
import fixture from './eclipses.fixture.json';
import type { GroundView } from './groundScene';
import month from './skyMonthMilpitas.fixture.json';
import { nakshatraIndex, tithiSlice, type Hit } from './skyMath';
import { SkyWindow } from './SkyWindow';

const webgl = vi.hoisted(() => ({ fake: true, views: [] as unknown[], hits: [] as unknown[] }));
vi.mock('../../services/skyViewApi', () => ({ fetchSkyViewSeries: vi.fn() }));
vi.mock('../../services/eclipseApi', () => ({ fetchNextEclipse: vi.fn() }));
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
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0, distance: .984 } },
    { id: 'moon', ecliptic_coords: { longitude: 135, latitude: 1, distance: .0025 } },
  ],
  nodes: { rahu: { longitude: 320 } },
}) as unknown as SkySnapshot;

const view = () => webgl.views[webgl.views.length - 1] as GroundView;
const HOUR = 3_600_000;
const slider = () => screen.getByRole('slider', { name: 'Slide time' });
const slide = (minutes: number) => fireEvent.change(slider(), { target: { value: String(minutes) } });
const range = () => ['min', 'max', 'step'].map(name => Number(slider().getAttribute(name)));
const monthRequests = () => vi.mocked(fetchSkyViewSeries).mock.calls.map(([r]) => r).filter(r => r.count === 249);
const reducedMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));
const button = (name: string) => screen.getByRole('button', { name });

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
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count, stepMinutes }) => {
      if (count !== 249) return [snapshot(NOW - HOUR), snapshot(NOW + HOUR)];
      if (failing) throw new Error('offline');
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
    fireEvent.change(screen.getByLabelText('Standing in'), { target: { value: '1' } });
    await act(async () => { fireEvent.click(button('One month')); });
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the sky numbers');
  });

  it('shows the tithi slice and nakshatra of the day view at every hour of a month', async () => {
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
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  const [annular, total] = fixture.eclipses as Eclipse[];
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

  const openSky = async () => {
    vi.mocked(fetchSkyViewSeries).mockImplementation(async ({ start, count, stepMinutes }) =>
      Array.from({ length: count }, (_, i) => snapshot(start.getTime() + i * stepMinutes * MINUTE)));
    vi.mocked(fetchNextEclipse).mockReset().mockResolvedValue(annular);
    const rendered = render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    return rendered;
  };
  const press = async (name: string) => { await act(async () => { fireEvent.click(button(name)); }); };
  const names = () => screen.queryAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);
  const title = () => screen.getByRole('heading', { level: 1 }).textContent;
  const eclipseView = () => view().eclipse!;
  const stage = () => screen.getByRole('img');

  it('with reduced motion goes straight to the middle of the eclipse, and each button works', async () => {
    const clock = clockwork();
    reducedMotion(true);
    await openSky();
    fireEvent.click(button('See through'));

    await press('Next eclipse');
    expect(fetchNextEclipse).toHaveBeenLastCalledWith(NOW + 60 * MINUTE);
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

    vi.mocked(fetchNextEclipse).mockResolvedValue(total);
    await press('Next one');
    expect(fetchNextEclipse).toHaveBeenLastCalledWith(middle + 60 * MINUTE);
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
    if (after < 6100) expect(names().filter(n => n !== 'Calendar and other pages')).toEqual(['Close', 'Zoom in', 'Zoom out']);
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
    expect(title()).toBe('Ring eclipse of the Sun');
    const whole = name === 'Whole picture';
    expect(view().zoom).toBe(1);
    expect(eclipseView()).toMatchObject({ eT: 1, cT: whole ? 0 : 1, body: 'sun', open: true });
    // Play goes to the end; Whole picture stops the run at its start; the rest run it through to the middle
    const ends = name === 'Play' ? REACH : whole ? -REACH : 0;
    expect(view().moment.ms).toBe(middle + ends * MINUTE);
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
    vi.mocked(fetchNextEclipse).mockRejectedValueOnce(new Error('offline'));

    await press('Next eclipse');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the eclipse');
    expect(title()).toBe('The sky above Milpitas');

    await press('Next eclipse');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(title()).toBe('Ring eclipse of the Sun');
  });
});
