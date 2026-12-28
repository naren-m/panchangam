import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mesh, MeshBasicMaterial } from 'three';
import App from '../../App';
import { DIM_OPACITY } from '../SkyVisualization/drawSky';
import { SIZE, place } from '../SkyVisualization/skyLayout';
import { skyObjects } from '../SkyVisualization/skyScene';
import { HYDERABAD_DAY } from '../SkyVisualization/skyViewHyderabad.fixture';
import { GRAHAS, SIGNS, nakshatraName } from '../../utils/jyotishaChart';
import { CHART_STYLE_KEY, PlanetsPage } from './PlanetsPage';
import { MoonCompare } from '../Book/MoonCompare';
import { fakeCaches } from '../../test/fakeCaches';
import { SelectedTimeProvider } from '../../hooks/useSelectedTime';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import type { PanchangamData, Settings } from '../../types/panchangam';

const settings: Settings = {
  calculation_method: 'Drik',
  locale: 'en',
  region: 'India',
  time_format: '24',
  location: { name: 'Hyderabad', latitude: 17.385, longitude: 78.4867, timezone: 'Asia/Kolkata', region: 'India' },
};

const day = {
  muhurtas: [
    { start: '2026-08-28T06:00:00+05:30', end: '2026-08-28T06:48:00+05:30' },
    { start: '2026-08-29T05:12:00+05:30', end: '2026-08-29T06:00:00+05:30' },
  ],
} as PanchangamData;

const webgl = vi.hoisted(() => ({ fake: false, scenes: [] as import('three').Scene[], ratios: [] as number[] }));
// jsdom has no WebGL. With `fake` off, the real renderer meets the missing context and throws.
vi.mock('three', async importOriginal => {
  const actual = await importOriginal<typeof import('three')>();
  return {
    ...actual,
    WebGLRenderer: class {
      domElement = document.createElement('canvas');
      constructor() {
        if (!webgl.fake) return new actual.WebGLRenderer() as unknown as this;
      }
      render(scene: import('three').Scene) { webgl.scenes.push(scene); }
      setPixelRatio(ratio: number) { webgl.ratios.push(ratio); }
      setSize() {}
      dispose() {}
      forceContextLoss() {}
    },
  };
});

const position = (sign: number, longitude = (sign - 1) * 30 + 5) =>
  ({ sidereal_longitude: longitude, sign, nakshatra: 1, pada: 1, retrograde: false });

// Five grahas share Leo. The Moon moves from Aries to Taurus at the fourth snapshot.
function seriesFor(url: string, lagna: boolean) {
  const query = new URL(url).searchParams;
  const start = Date.parse(`${query.get('date')}T${query.get('time')}Z`);
  return Array.from({ length: Number(query.get('count')) }, (_, i) => ({
    timestamp: new Date(start + i * Number(query.get('step_minutes')) * 60_000).toISOString(),
    local_sidereal_time: 0,
    bodies: [
      ...['sun', 'mercury', 'venus', 'mars', 'jupiter'].map(id => ({ id, ...position(5) })),
      { id: 'saturn', ...position(12), retrograde: true },
      { id: 'moon', ...(i < 3 ? position(1, 29.9) : { ...position(2, 30.1), nakshatra: 3 }) },
    ].map(body => ({ ...body, ...inSky })),
    ayanamsa: { name: 'Lahiri', degrees: 24.2 },
    nodes: { rahu: position(11), ketu: position(5) },
    ...(lagna ? { lagna: { sidereal_longitude: 215, sign: 8 } } : { lagna_unavailable_reason: 'Too far north.' }),
  }));
}

// The sky needs where each body stands; the chart tests do not care, so all share one place.
const inSky = { ecliptic_coords: { longitude: 0, latitude: 0 }, horizontal_coords: { azimuth: 90, altitude: 10 }, is_visible: true };

const fetchMock = vi.fn();
const originalMatchMedia = window.matchMedia;
const reducedMotion = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() });
};
let lagna = true;

beforeEach(() => {
  lagna = true;
  webgl.fake = false;
  webgl.scenes.length = 0;
  webgl.ratios.length = 0;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  reducedMotion(false);
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-08-28T00:00:00Z'));
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    ({ ok: true, json: async () => ({ snapshots: seriesFor(url, lagna) }) }));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(panchangamApiClient, 'getPanchangam').mockResolvedValue(day);
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const open = async () => {
  const view = render(<SelectedTimeProvider><PlanetsPage settings={settings} /></SelectedTimeProvider>);
  const slider = await screen.findByRole<HTMLInputElement>('slider', { name: /time of day/i });
  return { ...view, slider };
};
const box = (name: string | RegExp) => within(screen.getByRole('group', { name }));
const signBox = (sign: string) => box(new RegExp(`^${sign}(, lagna)?$`));

describe('PlanetsPage', () => {
  // The key arrives in the same tick the slider appears, before React has run its deferred effects.
  it('keeps a key pressed as soon as the slider appears', async () => {
    const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const before = actEnvironment.IS_REACT_ACT_ENVIRONMENT;
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const { container } = render(<SelectedTimeProvider><PlanetsPage settings={settings} /></SelectedTimeProvider>);
      const slider = await new Promise<HTMLInputElement>(resolve => {
        const observer = new MutationObserver(() => {
          const found = container.querySelector<HTMLInputElement>('input[type="range"]');
          if (!found) return;
          observer.disconnect();
          found.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
          resolve(found);
        });
        observer.observe(container, { childList: true, subtree: true });
      });
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(slider.value).toBe('1');
    } finally {
      actEnvironment.IS_REACT_ACT_ENVIRONMENT = before;
    }
  });

  it('moves the Moon at the API boundary by keys and dragging, with one request', async () => {
    const { slider } = await open();
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(Object.fromEntries(url.searchParams)).toMatchObject(
      { date: '2026-08-28', time: '00:30:00', count: '241', step_minutes: '6' });

    const steps: [string, string, string, string][] = [
      ['ArrowRight', '1', 'Aries', '06:06'],
      ['ArrowUp', '2', 'Aries', '06:12'],
      ['ArrowRight', '3', 'Taurus', '06:18'],
      ['ArrowLeft', '2', 'Aries', '06:12'],
      ['ArrowDown', '1', 'Aries', '06:06'],
      ['PageUp', '11', 'Taurus', '07:06'],
      ['PageDown', '1', 'Aries', '06:06'],
      ['End', '240', 'Taurus', '06:00 tomorrow'],
      ['Home', '0', 'Aries', '06:00'],
    ];
    for (const [key, value, sign, time] of steps) {
      fireEvent.keyDown(slider, { key });
      expect([slider.value, slider.getAttribute('aria-valuetext')]).toEqual([value, time]);
      expect(box(sign).getByRole('button', { name: /Moon/ })).toBeInTheDocument();
    }
    expect(screen.getByText('Ashwini')).toBeInTheDocument();
    expect(screen.getByText(/^Krishna /)).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: '100' } });
    expect(screen.getByText('Krittika')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(panchangamApiClient.getPanchangam).toHaveBeenCalledTimes(1);
  });

  it('holds five grahas in one box and explains the one tapped', async () => {
    await open();
    const leo = box('Leo');
    expect(leo.getAllByRole('button')).toHaveLength(6); // five planets and Ketu

    fireEvent.click(leo.getByRole('button', { name: 'Ketu' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Leo, 5° .*Ashwini.*Moon's path crosses the Sun's path/);
    fireEvent.click(screen.getByRole('button', { name: /Saturn/ }));
    expect(screen.getByRole('status')).toHaveTextContent(/move backwards/);
  });

  it('switches to the North Indian chart and remembers the choice', async () => {
    const first = await open();
    expect(box('Scorpio, lagna').getByText('Lagna')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'North Indian' }));
    expect(box('House 1, Scorpio, lagna').queryByRole('button')).not.toBeInTheDocument();
    expect(box('House 10, Leo').getAllByRole('button')).toHaveLength(6);
    expect(localStorage.getItem(CHART_STYLE_KEY)).toBe('north');

    first.unmount();
    await open();
    expect(screen.getByRole('button', { name: 'North Indian' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group', { name: 'House 10, Leo' })).toBeInTheDocument();
  });

  it('plays the day from the loaded data and pauses', async () => {
    const { slider } = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Play the day' }));
    await waitFor(() => expect(Number(slider.value)).toBeGreaterThanOrEqual(2));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('button', { name: 'Play the day' })).toBeInTheDocument();

    // At the end, Play starts again from sunrise.
    fireEvent.keyDown(slider, { key: 'End' });
    fireEvent.click(screen.getByRole('button', { name: 'Play the day' }));
    expect(Number(slider.value)).toBeLessThan(240);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not play when the device asks for reduced motion', async () => {
    reducedMotion(true);
    await open();
    expect(screen.getByRole('button', { name: 'Play the day' })).toBeDisabled();
    expect(screen.getByText(/asks for reduced motion/)).toBeInTheDocument();
  });

  it('shows a failed load, retries, and says why there is no lagna', async () => {
    lagna = false;
    localStorage.setItem(CHART_STYLE_KEY, 'north');
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: { message: 'Sky is busy' } }) });
    render(<SelectedTimeProvider><PlanetsPage settings={settings} /></SelectedTimeProvider>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sky is busy');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Too far north/)).toHaveTextContent('North Indian chart cannot be drawn');
  });

  it.each([['Planets', PlanetsPage], ['the two Moons', MoonCompare]])('labels saved data on %s until the network is back', async (_, Page) => {
    vi.stubGlobal('caches', fakeCaches());
    const series = fetchMock.getMockImplementation()!;
    // the two Moons also need the book's numbers
    const online = async (url: string) => {
      const { snapshots } = await (await series(url)).json();
      const book = { sun_longitude: 0, moon_longitude: 0, mean_sun_longitude: 0, mean_moon_longitude: 0 };
      return { ok: true, json: async () => ({ snapshots: snapshots.map((s: object) => ({ ...s, surya_siddhanta: book })) }) };
    };
    fetchMock.mockImplementation(online);
    const page = <SelectedTimeProvider><Page settings={settings} /></SelectedTimeProvider>;
    const view = render(page);
    expect(await screen.findByRole('slider')).toBeInTheDocument();
    expect(screen.queryByText('Offline: saved data.')).not.toBeInTheDocument();
    view.unmount();

    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(page);
    expect((await screen.findByText('Offline: saved data.')).parentElement).toHaveTextContent('at Hyderabad (17.39, 78.49)');

    fetchMock.mockImplementation(online);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(screen.queryByText('Offline: saved data.')).not.toBeInTheDocument());
  });

  it('says so when WebGL is missing, and the chart still works', async () => {
    const { slider } = await open();
    const sky = within(screen.getByRole('region', { name: 'Sky' }));
    expect(screen.getByRole('region', { name: 'Sky' })).toHaveTextContent(/needs WebGL.*box chart still works/);
    expect(sky.queryByRole('button')).not.toBeInTheDocument();
    fireEvent.keyDown(slider, { key: 'End' });
    fireEvent.click(box('Taurus').getByRole('button', { name: /Moon/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Taurus');
  });

  const openSky = async () => {
    webgl.fake = true;
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => ({ snapshots: HYDERABAD_DAY }) }));
    const view = await open();
    return { ...view, sky: within(screen.getByRole('region', { name: 'Sky' })) };
  };
  const skyRow = (name: string) =>
    within(screen.getByRole('list', { name: 'Bodies in the sky' })).getByRole('button', { name: new RegExp(`^${name}`) });
  const lastScene = () => webgl.scenes[webgl.scenes.length - 1];

  it('shows the same sign and nakshatra in the sky and the chart at every slider position', async () => {
    const { slider } = await openSky();
    expect(Number(slider.max)).toBe(HYDERABAD_DAY.length - 1);
    for (let i = 0; i < HYDERABAD_DAY.length; i++) {
      fireEvent.change(slider, { target: { value: String(i) } });
      for (const { id, name } of GRAHAS.filter(g => g.id !== 'rahu' && g.id !== 'ketu')) {
        const body = HYDERABAD_DAY[i].bodies.find(b => b.id === id)!;
        const [sign, nakshatra] = [SIGNS[body.sign - 1], nakshatraName(body.nakshatra)];
        expect(skyRow(name.split(' ')[0])).toHaveTextContent(`: ${sign} · ${nakshatra}`);
        fireEvent.click(signBox(sign).getByRole('button', { name }));
        expect(screen.getByRole('status')).toHaveTextContent(`Sign: ${sign},`);
        expect(screen.getByRole('status')).toHaveTextContent(`(star group): ${nakshatra}.`);
      }
    }
  });

  it('selects a body in the chart and the sky together', async () => {
    const { container } = await openSky();
    const chartButton = (name: RegExp) => signBox('Leo').getByRole('button', { name });
    const marker = (id: string) => container.querySelector<HTMLElement>(`[data-body="${id}"]`)!;
    const ring = () => lastScene().getObjectByName('selected')?.position;

    fireEvent.click(chartButton(/Sun/));
    expect(skyRow('Sun')).toHaveAttribute('aria-pressed', 'true');
    expect(ring()).toEqual(lastScene().getObjectByName('sun')!.position);

    fireEvent.click(skyRow('Moon'));
    expect(chartButton(/Sun/)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Moon (Chandra)' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(marker('sun'));
    expect(chartButton(/Sun/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Sun (Surya)');
  });

  it('draws the sky at the API positions, with the Sun on the horizon at sunrise', async () => {
    const { slider, sky } = await openSky();
    const [first] = HYDERABAD_DAY;
    for (const body of skyObjects(first)) {
      const { x, y } = lastScene().getObjectByName(body.id)!.position;
      expect({ x, y }).toEqual(place(body.horizontal_coords));
    }
    // 180° of altitude fill the picture, so 1° is SIZE / 180 and the horizon is half way down.
    expect(Math.abs(lastScene().getObjectByName('sun')!.position.y - SIZE / 2)).toBeLessThan(SIZE / 180);
    const horizon = lastScene().getObjectByName('horizon') as Mesh;
    horizon.geometry.computeBoundingBox();
    const { min, max } = horizon.geometry.boundingBox!;
    expect([horizon.position.x + min.x, horizon.position.x + max.x, horizon.position.y]).toEqual([0, SIZE, SIZE / 2]);
    const material = (name: string) => (lastScene().getObjectByName(name) as Mesh).material as MeshBasicMaterial;
    expect([material('sun').opacity, material('jupiter').opacity]).toEqual([DIM_OPACITY, 1]);
    expect(sky.getByText(/Below the horizon now \(shown dim\): Sun/)).toBeInTheDocument();
    expect(sky.getByText('Moon: Full Moon, 100% lit.')).toBeInTheDocument();
    expect(lastScene().getObjectByName('moon-lit')).toBeDefined();
    expect(sky.getByText('24 Shatabhisha')).toBeInTheDocument();
    for (let n = 1; n <= 27; n++) expect(lastScene().getObjectByName(`nakshatra-${n}`)).toBeDefined();
    const names = within(sky.getByRole('list', { name: 'Nakshatra names' })).getAllByRole('listitem');
    expect(names).toHaveLength(27);
    expect(names.filter(item => item.getAttribute('aria-current'))).toEqual([names[23]]);

    // The settings are closed at first and change the picture only.
    expect(sky.getByText('Sky settings').closest('details')).not.toHaveAttribute('open');
    expect(lastScene().getObjectByName('grid')).toBeUndefined();
    fireEvent.click(sky.getByLabelText('Coordinate grid'));
    expect(lastScene().getObjectByName('grid')).toBeDefined();
    fireEvent.click(sky.getByLabelText('Planet names on the picture'));
    fireEvent.click(sky.getByLabelText('Nakshatra numbers on the picture'));
    expect(sky.queryByText('Su')).not.toBeInTheDocument();
    expect(sky.queryByText('1', { selector: 'span' })).not.toBeInTheDocument();

    // Dragging redraws from the same data: one request.
    fireEvent.change(slider, { target: { value: '3' } });
    expect(lastScene().getObjectByName('sun')!.position.y).toBeLessThan(SIZE / 4);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Before dawn the stars are out, and the Moon's nakshatra star opens its explanation.
    fireEvent.change(slider, { target: { value: String(Number(slider.getAttribute('max')) - 20) } });
    fireEvent.click(sky.getByRole('button', { name: 'Hydor (Lambda Aquarii)' }));
    expect(screen.getByRole('dialog', { name: 'Why is it called Shatabhisha?' })).toBeInTheDocument();
    // jsdom has no layout. Of two tap boxes that overlap, the later one is on top: that must be the Moon's.
    const [starTarget, moonTarget] = ['[data-star="moon"]', '[data-body="moon"]'].map(q => document.querySelector(q)!);
    expect(starTarget.compareDocumentPosition(moonTarget)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('zooms, pans and resets the sky, and tells a drag from a tap', async () => {
    // jsdom has no PointerEvent, so pointer ids and positions would be lost.
    vi.stubGlobal('PointerEvent', class extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
      }
    });
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const { container, sky } = await openSky();
    const find = (query: string) => container.querySelector<HTMLElement>(query)!;
    const frame = find('[data-frame="sky"]');
    vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 400 } as DOMRect);
    const transform = () => find('[data-picture="sky"]').style.transform;
    const reset = sky.getByRole('button', { name: 'Reset view' });
    const sun = find('[data-body="sun"]');
    const finger = (pointerId: number, clientX: number, clientY = 200) => ({ pointerId, clientX, clientY });
    expect(reset).toBeDisabled();
    expect(frame).toHaveClass('touch-pan-x', 'touch-pan-y');

    // Two fingers spread to twice as far apart: one redraw, at the end.
    const drawn = webgl.scenes.length;
    fireEvent.pointerDown(sun, finger(1, 150));
    fireEvent.pointerDown(frame, finger(2, 250));
    fireEvent.pointerMove(frame, finger(1, 100));
    fireEvent.pointerMove(frame, finger(2, 300));
    expect(webgl.scenes).toHaveLength(drawn);
    fireEvent.pointerUp(frame, finger(1, 100));
    fireEvent.pointerUp(frame, finger(2, 300));
    expect(webgl.scenes).toHaveLength(drawn + 1);
    expect(webgl.ratios[webgl.ratios.length - 1]).toBeCloseTo(2 * window.devicePixelRatio);
    expect(transform()).toBe('translate(-50%, -50%) scale(2)');
    expect(frame).toHaveClass('touch-none');
    expect(sun.style.minWidth).toBe('22px'); // 44px on screen at 2x

    // One finger drags the picture; the click that follows selects nothing.
    fireEvent.pointerDown(sun, finger(3, 200));
    fireEvent.pointerMove(sun, finger(3, 240));
    fireEvent.pointerUp(sun, finger(3, 240));
    fireEvent.click(sun, { detail: 1 });
    expect(transform()).toBe('translate(-40%, -50%) scale(2)');
    expect(skyRow('Sun')).toHaveAttribute('aria-pressed', 'false');
    expect(vibrate).not.toHaveBeenCalled();

    // A tap that wobbles a little still selects.
    fireEvent.pointerDown(sun, finger(4, 200));
    fireEvent.pointerMove(sun, finger(4, 203));
    fireEvent.pointerUp(sun, finger(4, 203));
    fireEvent.click(sun, { detail: 1 });
    expect(skyRow('Sun')).toHaveAttribute('aria-pressed', 'true');
    expect(vibrate).toHaveBeenCalledTimes(1);

    fireEvent.click(reset);
    expect(transform()).toBe('translate(0%, 0%) scale(1)');
    expect(webgl.ratios[webgl.ratios.length - 1]).toBe(window.devicePixelRatio);

    // The wheel zooms, and is left to the page when there is nothing left to zoom out.
    expect(fireEvent.wheel(frame, { deltaY: 100 })).toBe(true);
    expect(fireEvent.wheel(frame, { deltaY: -100, clientX: 200, clientY: 200 })).toBe(false);
    expect(reset).toBeEnabled();
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('opens from the app view switcher and from the header Sky View button', async () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Planets view' }));
    expect(await screen.findByRole('slider')).toBeInTheDocument();

    first.unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Sky View/ }));
    expect(await screen.findByRole('slider')).toBeInTheDocument();
  });
});
