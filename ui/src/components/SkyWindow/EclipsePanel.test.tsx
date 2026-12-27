import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComingEclipse } from '../../services/eclipseApi';
import type { SkySnapshot } from '../../services/skyViewApi';
import { toEclipseMoment, type EclipseMoment } from './eclipseMath';
import { EclipsePanel } from './EclipsePanel';
import { ECLIPSE_VERSES } from './eclipseVerses';
import fixture from './eclipses.fixture.json';
import { PLACES } from './skyMath';
import type { EclipseView } from './useEclipse';

afterEach(() => { vi.restoreAllMocks(); });

const [home] = PLACES;
const coming = fixture.coming.Milpitas as ComingEclipse[];
const middle = (day: keyof typeof fixture.skies) => toEclipseMoment(fixture.skies[day][1] as unknown as SkySnapshot, home);
const ring = middle('2027-02-06'), redMoon = middle('2028-12-31');

describe('the sums under the verses', () => {
  /** The red Moon's eclipse, with the Moon moved on by some degrees. */
  const moved = (degrees: number): EclipseMoment => ({ ...redMoon, moon: redMoon.moon + degrees });
  it.each<[string, string, EclipseMoment, string[]]>([
    ['2.06', 'north of the path', redMoon, ['Rahu is at', 'Ketu is opposite', 'north of the Sun\'s path now', 'never more than about 5°']],
    ['2.06', 'south of the path', ring, ['south of the Sun\'s path now']],
    ['4.06', 'close', ring, ['from Rahu.', 'That is close enough.']],
    ['4.06', 'on the edge', { ...ring, sun: ring.rahu + 15 }, ['15.0° from Rahu', 'That is on the edge.']],
    ['4.06', 'far', { ...ring, sun: ring.rahu + 200 }, ['20.0° from Ketu', 'That is too far.']],
    ['4.09', 'any time', ring, ['No demon is needed', '402,708 km away now', '366 times farther']],
    ['6.23', 'outside the shadow', ring, ['covers 0% of the Moon', 'the usual one']],
    ['6.23', 'a little in', moved(-.75), ['The book says: smoky.']],
    ['6.23', 'mostly in', moved(-.55), ['black, or dark copper']],
    ['6.23', 'all in', redMoon, ['covers 100% of the Moon', 'tawny']],
  ])('%s, %s', (id, _, moment, words) => {
    const { sum, verse } = ECLIPSE_VERSES.find(v => v.id === id)!;
    const { container } = render(<p>{sum(moment)}</p>);
    for (const part of words) expect(container.textContent).toContain(part);
    expect(verse.reviewed).toBe(false);
  });
});

describe('the disc', () => {
  /** What was painted: each colour with the shape it fills. */
  const paints = (moment: EclipseMoment, eclipse: ComingEclipse | null, place = home) => {
    const done: { fill: unknown; arc: number[] }[] = [], scales: number[][] = [];
    let fill: unknown, arc: number[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({}, {
      get: (_, name) => (...args: number[]) => {
        if (name === 'arc') arc = args;
        if (name === 'scale') scales.push(args);
        if (name === 'fill') done.push({ fill, arc });
        if (name === 'fillRect') done.push({ fill, arc: [] });
        return { addColorStop: () => {} };
      },
      set: (_, name, value) => { if (name === 'fillStyle') fill = value; return true; },
    }) as never);
    const view = { eclipse, coming, home, place, ground: false, stand: null, middle: 0, reach: 1, offset: 0, moment, whole: false, playing: false, turned: false } as EclipseView;
    render(<EclipsePanel view={view} verse="when" onVerse={() => {}} onEclipse={() => {}} bookRef={null} />);
    return { done, scales };
  };
  const from = (i: number, step: number) => {
    const { steps, ...place } = fixture.ground[i];
    const at = { ...place, timezone: 'UTC' };
    return [at, toEclipseMoment(steps[step].sky as unknown as SkySnapshot, at)] as const;
  };

  it('covers the Sun with a black Moon of the true size, and lights the corona when total', () => {
    const [luxor, total] = from(1, 3);
    const { done } = paints(total, coming[1], luxor);
    const [glow, sun, moon] = done.slice(1);
    expect(glow.fill).toBeTypeOf('object');
    expect([sun.fill, sun.arc[2]]).toEqual(['#fff1cf', 96]);
    expect(moon.fill).toBe('#05070b');
    // larger than the Sun, and nearly over it
    expect(moon.arc[2]).toBeGreaterThan(96);
    expect(Math.hypot(moon.arc[0], moon.arc[1])).toBeLessThan(6);
  });

  it('moves the Moon from the west, to the right, with north up; the south sees it turned', () => {
    const [accra, early] = from(0, 1);
    const { done, scales } = paints(early, coming[0], accra);
    const moon = done.find(d => d.fill === '#05070b')!;
    expect(moon.arc[0]).toBeGreaterThan(60);
    expect(scales[0]).toEqual([1, 1]);
    expect(paints(early, coming[0], { ...accra, latitude: -34 }).scales[0]).toEqual([-1, -1]);
  });

  it('shows the Moon with the Earth\'s shadow on it, and only its phase while time races', () => {
    const shades = ({ done }: ReturnType<typeof paints>) => done.filter(d => typeof d.fill === 'object').length;
    // the seas of the Moon are the rest
    expect(shades(paints(redMoon, coming[6])) - shades(paints({ ...redMoon, moon: redMoon.moon + 90 }, null))).toBe(1);
  });
});
