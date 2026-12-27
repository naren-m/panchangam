import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../../Root';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import { fetchSkyViewSeries, type SkySnapshot } from '../../services/skyViewApi';
import type { PanchangamData } from '../../types/panchangam';
import type { GroundView } from './groundScene';
import { SkyWindow } from './SkyWindow';

const webgl = vi.hoisted(() => ({ fake: true, views: [] as unknown[] }));
vi.mock('../../services/skyViewApi', () => ({ fetchSkyViewSeries: vi.fn() }));
// jsdom has no WebGL. With `fake` off, the real renderer meets the missing context and throws.
vi.mock('./groundScene', async importOriginal => {
  const real = await importOriginal<typeof import('./groundScene')>();
  return {
    createGroundScene: (...args: Parameters<typeof real.createGroundScene>) => (webgl.fake
      ? { resize: () => {}, draw: (view: GroundView) => webgl.views.push(view), dispose: () => {} }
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
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0 } },
    { id: 'moon', ecliptic_coords: { longitude: 135, latitude: 1 } },
  ],
}) as unknown as SkySnapshot;

const view = () => webgl.views[webgl.views.length - 1] as GroundView;
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // a phone's stage
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(506);
  webgl.fake = true;
  webgl.views = [];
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
  document.documentElement.removeAttribute('style');
  document.body.removeAttribute('style');
});

describe('SkyWindow', () => {
  it('draws the API sky, and the buttons find, see through and return to now', async () => {
    let fontsArrive = () => {};
    const ready = new Promise<void>(resolve => { fontsArrive = resolve; });
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });

    render(<SkyWindow />);
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));

    const drawn = webgl.views.length;
    await act(async () => fontsArrive());
    expect(webgl.views).toHaveLength(drawn + 1);

    expect(view().moment).toMatchObject({ sun: 275, moon: 135, moonLatitude: 1, ayanamsa: 24.23 });
    expect(view().moment.gast).toBeCloseTo((273 + 121.9) % 360, 6);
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

    const canvas = screen.getByRole('img');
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

    fireEvent.change(screen.getByLabelText('Standing in'), { target: { value: '6' } });
    expect(screen.getByRole('heading', { name: 'The sky above Sydney' })).toBeInTheDocument();
    await waitFor(() => expect(view().place.name).toBe('Sydney'));
    expect(fetchSkyViewSeries).toHaveBeenCalledWith(expect.objectContaining({ latitude: -33.87, longitude: 151.21 }));
  });

  it('is at #sky-window, and shows a message without WebGL', async () => {
    webgl.fake = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.location.hash = '#sky-window';
    const page = [document.documentElement, document.body];
    page.forEach(element => { element.style.background = 'rgb(1, 2, 3)'; });

    const { unmount } = render(<Root />);

    expect(await screen.findByText(/The picture could not load here/)).toBeInTheDocument();
    fireEvent.click(button('See through'));
    expect(button('See through')).toHaveAttribute('aria-pressed', 'true');

    page.forEach(element => expect(element.style.backgroundColor).toBe('rgb(16, 18, 21)'));
    unmount();
    page.forEach(element => expect(element.style.backgroundColor).toBe('rgb(1, 2, 3)'));
  });
});
