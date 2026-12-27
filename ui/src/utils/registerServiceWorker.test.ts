import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './registerServiceWorker';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('registerServiceWorker', () => {
  it.each([[true, 1], [false, 0]])('in a production build: %s', (production, times) => {
    const register = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } });
    registerServiceWorker(production);
    window.dispatchEvent(new Event('load'));
    expect(register).toHaveBeenCalledTimes(times);
    if (times) expect(register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' });
  });
});
