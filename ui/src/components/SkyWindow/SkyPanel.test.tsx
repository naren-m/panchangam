import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import prototype from '../../../../docs/prototypes/204-sky-window/index.html?raw';
import { NAKSHATRA_EXPLANATIONS } from '../../data/nameExplanations';
import { VERSES } from '../../data/suryaSiddhanta';
import { panchangamApiClient } from '../../services/api/panchangamApiClient';
import { fetchSkyViewSeries, type SkySnapshot } from '../../services/skyViewApi';
import type { PanchangamData } from '../../types/panchangam';
import { skyNumbers, tithiName, tithiWhy, wordMeaning } from './panelText';
import { PANEL_VERSES, type VerseKey } from './panelVerses';
import { NAKSHATRAS, PLACES, type Hit } from './skyMath';
import { SkyWindow } from './SkyWindow';

const picture = vi.hoisted(() => ({ hits: [] as unknown[] }));
vi.mock('../../services/skyViewApi', () => ({ fetchSkyViewSeries: vi.fn() }));
vi.mock('./groundScene', () => ({
  createGroundScene: () => ({ resize: () => {}, draw: () => {}, hits: () => picture.hits, dispose: () => {} }),
}));

// The approved prototype is the specification, so its own code says what the words and sums are.
const line = (start: string) => prototype.split('\n').find(text => text.startsWith(start))!;
const between = (start: string, end: string) => prototype.slice(prototype.indexOf(start), prototype.indexOf(end));
const words = [
  'const TITHI=', 'const NAK=', 'const tName=', 'const ORD=', 'const why=', 'const NUM=', 'const MEAN=', 'const NAKM=',
  'NAK.forEach(', 'TITHI.forEach(',
].map(line).join('\n');
const original = new Function(`${words}\nreturn { tName, why, MEAN, TITHI, NAK };`)() as {
  tName: (i: number) => string; why: (i: number) => string; MEAN: Record<string, string>; TITHI: string[]; NAK: string[];
};
const originalVerses = new Function('S', 'P', 'PLACES', `${words}\n${between('const VERSES=', 'const LOOKS=')}\nreturn VERSES;`) as (
  S: object, P: number, PLACES: string[][],
) => { k: VerseKey; tab: string; id: string; s: () => string; n?: string }[];

const text = (html: string) => {
  const element = document.createElement('div');
  element.innerHTML = html.replace(/<br\s*\/?>/g, '\n');
  return element.textContent;
};

const NOW = Date.parse('2026-12-26T19:50:00Z');
const snapshot = (ms: number) => ({
  timestamp: new Date(ms).toISOString(),
  ayanamsa: { name: 'Lahiri', degrees: 24.23 },
  local_sidereal_time: 273,
  nodes: { rahu: { sidereal_longitude: 300 } },
  bodies: [
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0 } },
    { id: 'moon', ecliptic_coords: { longitude: 134, latitude: 1 } },
  ],
}) as unknown as SkySnapshot;

const at = (day: number, time: string) => `2026-12-${day}T${time}:00-08:00`;
const interval = (kind: string, number: number, name: string, start: string, end: string) => ({ kind, number, name, start, end });
const day = (date: number, limbs: PanchangamData['limb_intervals']) => ({
  date: `2026-12-${date}`,
  timezone: 'America/Los_Angeles',
  muhurtas: [{ start: at(date, '07:20'), end: at(date + 1, '07:20') }],
  limb_intervals: limbs,
}) as PanchangamData;
const DAYS: Record<string, PanchangamData> = {
  '2026-12-25': day(25, [
    interval('tithi', 17, 'Dvithiya', at(25, '05:00'), at(26, '10:00')),
    interval('nakshatra', 8, 'Pushya', at(25, '04:00'), at(26, '07:00')),
  ]),
  '2026-12-26': day(26, [
    interval('tithi', 18, 'Thuthiya', at(25, '10:00'), at(26, '10:00')),
    interval('tithi', 19, 'Chathurthi', at(26, '10:00'), at(26, '21:41')),
    interval('nakshatra', 9, 'Ashlesha', at(26, '07:00'), at(27, '05:05')),
    interval('yoga', 18, 'Variyana', at(26, '06:00'), at(27, '06:00')),
    interval('karana', 4, 'Taitila', at(26, '10:00'), at(26, '16:00')),
  ]),
};

const list = () => Object.fromEntries([...document.querySelectorAll('#facts dt')]
  .map(term => [term.textContent, term.nextElementSibling!.textContent]));
const note = () => document.getElementById('tip')!;
const button = (name: string) => screen.getByRole('button', { name });
const canvas = () => screen.getByRole('img', { name: /^You on top/ });
const pointer = (type: string, pointerType: string, x = 100, y = 100) => fireEvent(canvas(), Object.assign(
  new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerType },
));

async function open() {
  const view = render(<SkyWindow />);
  await waitFor(() => expect(list().Nakshatra).toBeDefined());
  await waitFor(() => expect(list()["Moon's rashi"]).toBeDefined());
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  picture.hits = [];
  vi.spyOn(panchangamApiClient, 'getPanchangam').mockImplementation(async ({ date }) => DAYS[date] ?? day(27, []));
  vi.mocked(fetchSkyViewSeries).mockResolvedValue([snapshot(NOW - 43_200_000), snapshot(NOW - 39_600_000),
    ...Array.from({ length: 25 }, (_, i) => snapshot(NOW + (i - 12) * 3_600_000))].sort((a, b) => a.timestamp.localeCompare(b.timestamp)));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('the words of the panel', () => {
  it.each(Array.from({ length: 30 }, (_, i) => [i + 1, i] as const))('tithi %i has the prototype\'s name, line and meanings', (_, i) => {
    expect(tithiName(i)).toBe(original.tName(i));
    expect(tithiWhy(i)).toBe(original.why(i));
    for (const word of tithiName(i).split(' ')) expect(wordMeaning(word)).toBe(original.MEAN[word]);
  });

  it('gives every nakshatra and paksha label the prototype\'s meaning', () => {
    expect(NAKSHATRAS).toEqual(original.NAK);
    expect(NAKSHATRA_EXPLANATIONS).toHaveLength(27);
    for (const word of [...NAKSHATRAS, 'Shukla Paksha', 'Krishna Paksha']) {
      expect(wordMeaning(word), word).toBe(original.MEAN[word]);
    }
  });

  // tropical Sun and Moon: before and after full Moon, and one tithi complete
  it.each([[10, 150.4], [275, 134], [300, 315]])('does the four sums as the prototype does, Sun %f and Moon %f', (sun, moon) => {
    const numbers = skyNumbers({ ms: NOW, sun, moon, moonLatitude: 1, ayanamsa: 24.23, rahu: 300, gast: 0 });
    const expected = originalVerses(
      { sun, moon, diff: numbers.diff, ti: numbers.tithi, ms: numbers.sidereal, ni: numbers.nakshatra, lit: numbers.lit },
      0, PLACES.map(place => [place.name]),
    );
    expect(PANEL_VERSES.map(v => [v.key, v.tab, v.id, v.note])).toEqual(expected.map(v => [v.k, v.tab, v.id, v.n]));
    PANEL_VERSES.forEach((v, i) => {
      expect(text(renderToStaticMarkup(<>{v.sum(numbers, 'Milpitas')}</>))).toBe(text(expected[i].s()));
    });
  });
});

describe('the panel', () => {
  it('lists the day view\'s names and times, for the sky day on show', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = await open();
    expect(screen.getByRole('heading', { level: 2, name: 'Krishna Paksha Chaturthi' })).toBeInTheDocument();
    expect(document.getElementById('tEnd')).toHaveTextContent(/^until 9:41 PM$/);
    expect(document.getElementById('why')).toHaveTextContent('this is the 4th tithi on the way');
    // no verse describes this sky, so nothing stands between the tithi and its line
    expect(document.querySelector('.tithi')!.nextElementSibling!.id).toBe('why');
    expect(screen.queryByText(/The book speaks/)).not.toBeInTheDocument();
    expect(document.getElementById('lit')).toHaveTextContent('This is its face from Milpitas.');
    expect(list()).toEqual({
      Nakshatra: 'Ashlesha, until Sun 5:05 AM', "Moon's rashi": 'Karka', Yoga: 'Variyana', Karana: 'Taitila',
      Vara: 'Shanivara', 'Tithi at sunrise': 'Krishna Paksha Tritiya',
    });
    const why = document.getElementById('two-names')!;
    expect(why).toHaveTextContent('So one rashi holds two and a quarter nakshatras.');
    expect(why).toHaveTextContent('do not match exactly');
    expect(why).toHaveTextContent('Verse 1.28. Meaning not checked yet');

    // 6:50 AM is before sunrise, so the sky day is still Friday's
    fireEvent.change(screen.getByRole('slider'), { target: { value: '-300' } });
    await waitFor(() => expect(list().Vara).toBe('Shukravara'));
    expect(list().Nakshatra).toBe('Pushya, until 7:00 AM');
    unmount();

    // offline, the client answers with a day that has no sunrise; the picture's own days still load
    let calls = 0;
    vi.mocked(panchangamApiClient.getPanchangam).mockImplementation(async ({ date }) => (
      // the picture asks for three days first, then the panel for two
      ++calls > 3 ? { date } as PanchangamData : DAYS[date] ?? day(27, [])));
    render(<SkyWindow />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the sky numbers');
  });

  // the sidereal Sun and Moon are the tropical ones less 24.23°, and Rahu is at 300°
  it.each([
    ['an eclipse, over the lost Moon and the paksha', 324, 324.5, '4.06', 'An eclipse may be near.'],
    ['the Sun\'s turn, over the lost Moon', 294.5, 300, '14.09',
      'The Sun turns to its northern or southern course. The book uses sidereal Makara and Karka. The real solstice now comes about three weeks earlier.'],
    ['the lost Moon', 275, 280, '10.01', 'The Moon is lost near the Sun.'],
    ['the end of a paksha', 275, 90, '14.14', 'The end of a paksha.'],
  ])('says one line about %s, which opens the verse', async (_, sun, moon, id, words) => {
    vi.mocked(fetchSkyViewSeries).mockResolvedValue([-1, 1].map(hour => {
      const sky = snapshot(NOW + hour * 3_600_000);
      sky.bodies[0].ecliptic_coords.longitude = sun;
      sky.bodies[1].ecliptic_coords.longitude = moon;
      return sky;
    }));
    await open();
    const lines = screen.getAllByText(/The book speaks about this moment/);
    expect(lines).toHaveLength(1);
    expect(document.querySelector('.tithi')!.nextElementSibling).toBe(lines[0]);
    expect(lines[0].textContent).toBe(`The book speaks about this moment: ${words} Read verse ${id}`);
    fireEvent.click(button(`Read verse ${id}`));
    expect(document.querySelector('.verse .mean')).toHaveTextContent(VERSES.find(v => v.id === id)!.meaning);
    // two corrections of one kind have one note
    expect(document.querySelector('.verse .note')!.textContent!.match(/The copy writes/g) ?? []).toHaveLength(id === '4.06' ? 1 : 0);
    expect(button('Back to verse 12.53')).toHaveFocus();
  });

  it.each([
    ['mouse', (word: HTMLElement) => fireEvent.pointerOver(word)],
    ['keyboard', (word: HTMLElement) => act(() => word.focus())],
    ['finger', (word: HTMLElement) => fireEvent.click(word)],
  ])('shows a meaning by %s and closes it with Escape', async (_, reach) => {
    await open();
    const meanings: Record<string, string> = { ...original.MEAN, Karka: 'Crab. Its constellation is Cancer.' };
    for (const name of ['Krishna', 'Paksha', 'Chaturthi', 'Ashlesha', 'Karka'] as const) {
      expect(note()).not.toBeVisible();
      reach(button(name));
      expect(note()).toBeVisible();
      expect(note()).toHaveTextContent(`${name}${meanings[name]}`);
      expect(button(name)).toHaveAttribute('aria-describedby', 'tip');
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(note()).not.toBeVisible();
      act(() => button(name).blur());
    }
    // leaving the word, or pressing elsewhere, closes it too
    reach(button('Krishna'));
    act(() => button('Krishna').focus());
    act(() => button('Krishna').blur());
    expect(note()).not.toBeVisible();
    reach(button('Paksha'));
    fireEvent.pointerDown(document.body);
    expect(note()).not.toBeVisible();
  });

  it('opens verses and meanings from the picture', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await open();
    canvas().setPointerCapture = () => {};
    const tap = (hit: Hit, pointerType = 'touch') => {
      picture.hits = [hit];
      pointer('pointerdown', pointerType);
      pointer('pointerup', pointerType);
    };
    const verseShown = () => document.querySelector('.verse .note')!.textContent!.split('.').slice(0, 2).join('.');
    for (const [verse, id] of [['moon', '10.09'], ['tithi', '2.66'], ['nak', '2.64'], ['you', '12.53']] as const) {
      tap({ x: 110, y: 100, verse });
      expect(verseShown()).toBe(`Verse ${id}`);
    }
    expect(scrolled).toHaveBeenCalledTimes(4);
    // on a verse from the list, a tap in the picture goes back to the button's own
    fireEvent.click(button('More from the book'));
    fireEvent.click(screen.getByRole('button', { name: /^13\.15/ }));
    expect(verseShown()).toBe('Verse 13.15');
    tap({ x: 110, y: 100, verse: 'you' });
    expect(verseShown()).toBe('Verse 12.53');
    // too far from anything, and a drag, open nothing
    tap({ x: 400, y: 100, verse: 'moon' });
    pointer('pointerdown', 'mouse');
    pointer('pointermove', 'mouse', 160);
    pointer('pointerup', 'mouse', 160);
    expect(verseShown()).toBe('Verse 12.53');

    tap({ x: 110, y: 100, word: 'Shukla Paksha' });
    expect(note()).toHaveTextContent(original.MEAN['Shukla Paksha']);
    fireEvent.keyDown(document.body, { key: 'Escape' });

    picture.hits = [{ x: 100, y: 100, word: 'Rohini' }];
    pointer('pointermove', 'mouse');
    expect(note()).toHaveTextContent(original.MEAN.Rohini);
    expect(canvas()).toHaveStyle({ cursor: 'help' });
    pointer('pointermove', 'mouse', 300);
    expect(note()).not.toBeVisible();

    // a name in the picture, reached with the keyboard
    const name = document.createElement('span');
    name.tabIndex = 0;
    name.dataset.w = 'Krishna Paksha';
    document.getElementById('tags')!.append(name);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => name.focus());
    // tabbing to a word scrolls the page to it, and its note stays
    fireEvent.scroll(document);
    expect(note()).toHaveTextContent(original.MEAN['Krishna Paksha']);
    // after a press, scrolling closes it
    fireEvent.pointerDown(name);
    expect(note()).toBeVisible();
    fireEvent.scroll(document);
    expect(note()).not.toBeVisible();
  });

  it.each([
    ['You on top', '12.53', [
      '13.15', '13.03', '12.54', '12.32', '12.38', '12.39', '12.40', '12.41', '12.55', '12.70', '12.71', '12.72',
    ]],
    ['Tithi', '2.66', ['14.12', '14.14', '2.69']],
    ['Nakshatra', '2.64', ['2.65', '3.09', '3.10', '14.09']],
    ['The Moon\'s face', '10.09', ['10.01', '10.15']],
  ])('"%s" opens its own list of verses, each with a way back and to its chapter', async (tab, first, ids) => {
    await open();
    fireEvent.click(button(tab));
    const toggle = button('More from the book');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const items = () => [...screen.getByRole('list').querySelectorAll('button')];
    expect(items().map(item => item.querySelector('b')!.textContent)).toEqual(ids);

    const verse = () => document.querySelector<HTMLElement>('.verse')!;
    const href = (id: string) => `#book-${id.split('.').map(Number).join('-')}`;
    const link = () => screen.getByRole('link', { name: /in its chapter$/ });
    expect(link()).toHaveAttribute('href', href(first));
    ids.forEach((id, i) => {
      const entry = VERSES.find(v => v.id === id)!;
      expect(entry, id).toBeDefined();
      expect(items()[i]).toHaveTextContent(entry.sanskrit[0].split(' ')[0]);
      fireEvent.click(items()[i]);
      expect(verse().querySelector('.sa')).toHaveTextContent(entry.sanskrit[0]);
      expect(verse().querySelector('.mean')).toHaveTextContent(entry.meaning);
      expect(verse().querySelector('.words')).toHaveTextContent(entry.words[0][1]);
      expect(verse().querySelector('.sum')).not.toBeInTheDocument();
      expect(verse()).toHaveTextContent(`Verse ${id}. Meaning not checked yet by a Sanskrit reader.`);
      for (const { note: corrected } of entry.corrections ?? []) expect(verse()).toHaveTextContent(corrected);
      expect(verse()).toHaveTextContent('CC BY-SA 4.0');
      expect(within(verse()).getByRole('link', { name: 'Sanskrit Wikisource' })).toHaveAttribute('href', entry.source.url);
      expect(link()).toHaveAttribute('href', href(id));
      expect(button(`Back to verse ${first}`)).toHaveFocus();
    });

    fireEvent.click(button(`Back to verse ${first}`));
    expect(verse()).toHaveTextContent(`Verse ${first}.`);
    expect(verse().querySelector('.sum')).toBeInTheDocument();
    expect(button(tab)).toHaveFocus();

    // pressing a button again, or another one, starts at its own verse
    for (const [again, id] of [[tab, first], tab === 'Tithi' ? ['Nakshatra', '2.64'] : ['Tithi', '2.66']]) {
      fireEvent.click(button(tab));
      fireEvent.click(items()[0]);
      fireEvent.click(button(again));
      expect(verse()).toHaveTextContent(`Verse ${id}.`);
      expect(screen.queryByRole('button', { name: /^Back to verse/ })).not.toBeInTheDocument();
    }
  });

  it('follows the device until the button is used, and remembers the choice after a reload', async () => {
    let deviceLight = true;
    let changed = () => {};
    vi.stubGlobal('matchMedia', () => ({
      get matches() { return deviceLight; },
      addEventListener: (_: string, listener: () => void) => { changed = listener; },
      removeEventListener: () => {},
    }));
    const look = () => document.querySelector('.sky-window')!.getAttribute('data-look');
    const first = await open();
    expect(look()).toBe('atlas');
    expect(document.body.style.background).toContain('rgb(243, 243, 240)');
    deviceLight = false;
    act(() => changed());
    expect(look()).toBe('obs');
    fireEvent.click(button('Light mode'));
    expect(look()).toBe('atlas');
    first.unmount();

    await open();
    expect(look()).toBe('atlas');
    fireEvent.click(button('Dark mode'));
    expect(look()).toBe('obs');
  });
});
