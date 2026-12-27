import { afterEach, describe, expect, it, vi } from 'vitest';
import { tapFeedback } from './haptics';
import { FULL_VIEW, clampView, isDrag, panBy, pinch, zoomAt, type View } from './skyGestures';

const middle = { x: 0.5, y: 0.5 };
const twice: View = { scale: 2, x: -0.5, y: -0.5 };

describe('sky gestures', () => {
  it.each<[string, View, View]>([
    ['clamps the zoom to 4x', zoomAt(FULL_VIEW, 10, middle), { scale: 4, x: -1.5, y: -1.5 }],
    ['does not zoom below 1x', zoomAt(twice, 0.1, middle), FULL_VIEW],
    ['keeps the point under the finger', zoomAt(FULL_VIEW, 2, { x: 0.25, y: 0.75 }), { scale: 2, x: -0.25, y: -0.75 }],
    ['pans a zoomed picture', panBy(twice, 0.25, -0.25), { scale: 2, x: -0.25, y: -0.75 }],
    ['stops at the edges', panBy(twice, 3, -3), { scale: 2, x: 0, y: -1 }],
    ['cannot pan when not zoomed', panBy(FULL_VIEW, 0.3, -0.3), FULL_VIEW],
    ['brings a stray view back', clampView({ scale: 9, x: 1, y: -9 }), { scale: 4, x: 0, y: -3 }],
    ['zooms as two fingers spread',
      pinch(FULL_VIEW, [{ x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 }], [{ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }]), twice],
    ['follows the middle of two fingers',
      pinch(twice, [{ x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 }], [{ x: 0.5, y: 0.6 }, { x: 0.7, y: 0.6 }]),
      { scale: 2, x: -0.4, y: -0.4 }],
    ['ignores the spread of fingers that start together', pinch(twice, [middle, middle], [middle, middle]), twice],
  ])('%s', (_, got, want) => {
    expect(got.scale).toBeCloseTo(want.scale);
    expect(got.x).toBeCloseTo(want.x);
    expect(got.y).toBeCloseTo(want.y);
  });

  it('tells a drag from a tap', () => {
    expect(isDrag({ x: 0, y: 0 }, { x: 5, y: 5 })).toBe(false);
    expect(isDrag({ x: 0, y: 0 }, { x: 0, y: 9 })).toBe(true);
  });
});

describe('tapFeedback', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('buzzes where the browser can, and does nothing where it cannot', () => {
    vi.stubGlobal('navigator', {});
    expect(() => tapFeedback()).not.toThrow();
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    tapFeedback();
    expect(vibrate).toHaveBeenCalledWith(10);
  });
});
