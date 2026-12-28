import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { Root } from '../../Root';
import { PADA_EXPLANATION } from '../../data/nameExplanations';
import { requestCache } from '../../services/api/requestCache';
import { STORAGE_KEY, type SavedPerson } from '../../services/birthdayStorage';
import { fakeCaches } from '../../test/fakeCaches';
import { birthSky, moonDay } from './birthSky';
import type { GroundView } from './groundScene';
import { tithiName, wordMeaning } from './panelText';
import { NAKSHATRAS, RASHIS, aimAt, altaz, dirE, frameAt, nakshatraIndex, padaOf, rashiIndex, tithiSlice, type SkyMoment } from './skyMath';

const webgl = vi.hoisted(() => ({ views: [] as unknown[] }));
vi.mock('./groundScene', () => ({
  createGroundScene: () => ({ resize: () => {}, draw: (view: GroundView) => webgl.views.push(view), hits: () => [], dispose: () => {} }),
}));

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-26T19:50:00Z');
const vijayawada = { name: 'Vijayawada, India', latitude: 16.5062, longitude: 80.648, timezone: 'Asia/Kolkata' };
const milpitas = { name: 'Milpitas, California', latitude: 37.4323, longitude: -121.9066, timezone: 'America/Los_Angeles' };
const tromso = { name: 'Tromso, Norway', latitude: 69.6492, longitude: 18.9553, timezone: 'Europe/Oslo' };

/** An invented birth, and what the API answers for that moment and place. */
interface Birth {
  person: Omit<SavedPerson, 'id' | 'name'>;
  moment: string;
  /** /sky-view: tropical Sun and Moon, Moon's latitude, ayanamsa, local sidereal time. */
  sky: [number, number, number, number, number];
  /** /sky-view and /panchangam: tithi 1 to 30, nakshatra 1 to 27, pada 1 to 4, rashi 1 to 12. */
  names: [number, number, number, number];
  byDay: boolean;
  moonBelow: boolean;
  /** The Sun is down, but the sky is still too bright for the stars. */
  twilight: boolean;
}

const birth = (
  birthDate: string, birthTime: string, place: SavedPerson['place'], moment: string,
  sky: Birth['sky'], names: Birth['names'], byDay: boolean, moonBelow: boolean, twilight = false,
): Birth => ({ person: { birthDate, birthTime, place }, moment, sky, names, byDay, moonBelow, twilight });

const BIRTHS: Record<string, Birth> = {
  'by day': birth('2014-11-13', '09:00', vijayawada, '2014-11-13T03:30:00Z',
    [230.671826, 124.401898, -5.0221, 24.060443, 185.3247], [22, 8, 3, 4], true, false),
  'by night': birth('2014-11-08', '21:00', vijayawada, '2014-11-08T15:30:00Z',
    [226.148702, 67.680322, -3.9223, 24.060271, .8893], [17, 4, 2, 2], false, false),
  'by night, with the Moon below the horizon': birth('2014-10-12', '20:30', vijayawada, '2014-10-12T15:00:00Z',
    [199.209965, 72.724223, -4.2568, 24.059237, 326.7563], [20, 4, 3, 2], false, true),
  'a minute before the nakshatra changed': birth('2015-06-16', '17:09', milpitas, '2015-06-17T00:09:00Z',
    [85.528329, 90.721865, -4.9924, 24.068705, 145.2824], [1, 5, 4, 3], true, false),
  'a minute after it changed': birth('2015-06-16', '17:11', milpitas, '2015-06-17T00:11:00Z',
    [85.529655, 90.740331, -4.9926, 24.068705, 145.7838], [1, 6, 1, 3], true, false),
  'in India in 1943, on war time': birth('1943-07-10', '06:00', vijayawada, '1943-07-09T23:30:00Z',
    [106.859269, 188.631525, 4.1569, 23.063816, .1759], [7, 13, 2, 6], false, true),
  'in California, on daylight saving time': birth('1990-07-04', '14:15', milpitas, '1990-07-04T21:15:00Z',
    [102.624979, 247.271102, -4.5331, 23.720164, 119.4588], [13, 17, 4, 8], true, true),
  'in the year 1900, on local mean time': birth('1900-06-15', '06:00', vijayawada, '1900-06-15T00:38:50Z',
    [83.440301, 287.215369, 3.117, 22.462194, 353.1985], [17, 20, 4, 9], true, false),
  // the Sun's centre is at -0.66° and at -0.89°, and it is down below -0.833°
  'in the last minute of the day': birth('2014-11-30', '17:32', vijayawada, '2014-11-30T12:02:00Z',
    [248.199102, 352.305529, 2.2415, 24.061108, 330.4312], [9, 25, 3, 11], true, false),
  'in the first minute after sunset': birth('2014-11-30', '17:33', vijayawada, '2014-11-30T12:03:00Z',
    [248.199805, 352.315266, 2.2407, 24.061108, 330.6819], [9, 25, 3, 11], false, false, true),
  'at noon in the polar night': birth('2010-12-21', '12:00', tromso, '2010-12-21T11:00:00Z',
    [269.467699, 90.935771, .1668, 24.006034, 273.8639], [16, 6, 1, 3], false, false, true),
};

const save = (people: SavedPerson[]) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, people }));
const asha = (data: Birth, more: Partial<SavedPerson> = {}): SavedPerson => ({ id: 'id-1', name: 'Asha', ...data.person, ...more });

const requests: { url: URL; init: RequestInit }[] = [];
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

/** Answers like the API, or when `down` settles: the Moon moves half a degree an hour, and passes the birth's own place at its moment. */
function answerFrom({ moment, sky: [sun, moon, latitude, degrees, sidereal], names }: Birth, down: () => boolean | Promise<boolean> = () => false) {
  const born = Date.parse(moment);
  vi.stubGlobal('fetch', vi.fn(async (address: string, init: RequestInit = {}) => {
    const url = new URL(address);
    requests.push({ url, init });
    if (await down()) return new Response('{}', { status: 503 });
    const get = (name: string) => url.searchParams.get(name)!;
    if (url.pathname.endsWith('/sky-view')) {
      const start = Date.parse(`${get('date')}T${get('time')}Z`), step = Number(get('step_minutes')) * 60_000;
      return json({ snapshots: Array.from({ length: Number(get('count')) }, (_, i) => {
        const ms = start + i * step, hours = (ms - born) / HOUR;
        return {
          timestamp: new Date(ms).toISOString(), ayanamsa: { name: 'Lahiri', degrees }, nodes: { rahu: { sidereal_longitude: 0 } },
          local_sidereal_time: sidereal + hours * 15.041,
          bodies: [
            { id: 'sun', ecliptic_coords: { longitude: sun + hours * .04, latitude: 0 } },
            { id: 'moon', ecliptic_coords: { longitude: moon + hours * .55, latitude } },
          ],
        };
      }) });
    }
    if (url.pathname.endsWith('/panchangam')) {
      // a sky day from 6 in the morning, whose last names hold a little past the birth
      const from = Date.parse(`${get('date')}T06:00:00Z`) - Math.round(Number(get('lng')) / 15) * HOUR;
      const limb = (kind: string, number: number) => ({ kind, number, name: 'x',
        start: new Date(from - 24 * HOUR).toISOString(), end: new Date(from + 30 * HOUR).toISOString() });
      return json({
        date: get('date'), timezone: get('tz'), tithi: 'x', nakshatra: 'x', yoga: 'x', karana: 'x', sunrise_time: '06:00:00', sunset_time: '18:00:00', events: [],
        muhurtas: [{ start: new Date(from).toISOString(), end: new Date(from + 24 * HOUR).toISOString() }],
        limb_intervals: [limb('TITHI', names[0]), limb('NAKSHATRA', names[1])],
      });
    }
    return json({
      birth: { tithi: { name: 'Shashthi', paksha: 'Krishna' }, lunar_month: 'Kartika', is_adhika_month: false },
      birthdays: [], warnings: [],
    });
  }));
}

const view = () => webgl.views[webgl.views.length - 1] as GroundView;
const button = (name: string) => screen.getByRole('button', { name });
const title = () => screen.getByRole('heading', { level: 1 });
const lines = () => [...document.querySelectorAll('.said p')].map(p => p.textContent);
const facts = () => Object.fromEntries([...document.querySelectorAll('#facts dt')]
  .map(term => [term.textContent, term.nextElementSibling!.textContent]));
const words = () => [...document.querySelectorAll('#facts .w')].map(word => word.getAttribute('data-w'));
/** The camera's turn to the Moon of the moment on show. */
const facingMoon = ({ person: { place } }: Birth) => {
  const { moment: { moon, moonLatitude, gast } } = view();
  return aimAt(altaz(dirE(moon, moonLatitude), frameAt({ ...place, label: '' }, gast)), 390, 506);
};
const pictureHidden = () => {
  const { hidden } = document.getElementById('tags')!;
  expect(document.getElementById('gl')!.style.visibility).toBe(hidden ? 'hidden' : '');
  return hidden;
};
const altitudeLines = ({ byDay, moonBelow, names }: Birth) => [
  ...(byDay ? ['The stars were there all along. The Sun was too bright to see them.'] : []),
  ...(moonBelow ? [`The Moon was below your feet, in ${NAKSHATRAS[names[1] - 1]}.`] : []),
];

async function choose(name = 'Asha') {
  if (!document.getElementById('birth-choice') || document.getElementById('birth-choice')!.hidden) fireEvent.click(await screen.findByRole('button', { name: 'Birth sky' }));
  webgl.views = [];
  fireEvent.click(within(screen.getByRole('list', { name: 'Whose birth sky' })).getByRole('button', { name }));
}

let calm: boolean;
let clock: number;
let frames: FrameRequestCallback[];
const seek = (ms: number) => act(() => {
  clock = ms;
  frames.splice(0).forEach(frame => frame(ms));
});

beforeEach(() => {
  localStorage.clear();
  requestCache.clear();
  requests.length = 0;
  webgl.views = [];
  calm = true;
  clock = 0;
  frames = [];
  window.location.hash = '';
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: calm && query.includes('reduced-motion') }));
  vi.stubGlobal('scrollTo', () => {});
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(506);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('the names of a birth moment', () => {
  it.each(Object.entries(BIRTHS))('%s: the moment and every name are the API\'s', (_, data) => {
    const { moments: [ms] } = birthSky(asha(data));
    expect(new Date(ms).toISOString()).toBe(data.moment.replace('Z', '.000Z'));
    const [sun, moon, , ayanamsa] = data.sky;
    expect([tithiSlice(sun, moon) + 1, nakshatraIndex(moon, ayanamsa) + 1, padaOf(moon, ayanamsa), rashiIndex(moon, ayanamsa) + 1])
      .toEqual(data.names);
  });

  it('says what each new word means, and that nobody has checked it yet', () => {
    expect(PADA_EXPLANATION.reviewed).toBe(false);
    for (const word of ['Pada', 'Somavara', 'Shanivara']) {
      expect(wordMeaning(word)).toMatch(/^[A-Z].+\. Meaning not checked yet by a Sanskrit reader\.$/);
    }
    // a rashi says the same here as everywhere else
    expect(wordMeaning('Vrishabha')).toBe('Bull. Its constellation is Taurus.');
    expect(wordMeaning('nothing')).toBe('');
  });

  it('finds each place the Moon was in on a day, and when it moved on', () => {
    // half a degree an hour, from 1° before a rashi's end that is no nakshatra's end
    const at = (hour: number): SkyMoment => ({ ms: hour * HOUR, sun: 0, moon: 24 + 29 + hour / 2, moonLatitude: 0, ayanamsa: 24, rahu: 0, gast: 0 });
    const moments = Array.from({ length: 40 }, (_, i) => at(i - 5));
    const day = { start: 0, end: 24 * HOUR };
    const found = moonDay(moments, day)!;
    expect(found.rashis.map(stay => [stay.name, Math.round(stay.from / HOUR), Math.round(stay.to / HOUR)]))
      .toEqual([['Mesha', 0, 2], ['Vrishabha', 2, 24]]);
    expect(found.nakshatras.map(stay => [stay.name, +(stay.from / HOUR).toFixed(2), +(stay.to / HOUR).toFixed(2)]))
      .toEqual([['Krittika', 0, 22], ['Rohini', 22, 24]]);
    expect(moonDay(moments.slice(0, 20), day)).toBeNull();
  });
});

describe('the birth sky', () => {
  it.each(Object.entries(BIRTHS))('%s: with reduced motion nothing fades, and "See through" reaches both states', async (_, data) => {
    save([asha(data)]);
    answerFrom(data);
    render(<Root />);
    await screen.findByRole('button', { name: 'Birth sky' });
    expect(document.body.innerHTML).not.toContain('Asha');
    await choose();
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    await waitFor(() => expect(facts().Vara).toBeDefined());

    expect(title()).toHaveTextContent(/^The sky when Asha was born$/);
    expect(view().moment.ms).toBe(Date.parse(data.moment));
    expect(view()).toMatchObject(facingMoon(data));
    expect(title()).toHaveFocus();
    const [tithi, nakshatra, pada, rashi] = data.names;
    expect(document.getElementById('tName')).toHaveTextContent(tithiName(tithi - 1));
    expect(facts()).toMatchObject({ "Moon's rashi": RASHIS[rashi - 1] });
    expect(facts().Nakshatra).toContain(`${NAKSHATRAS[nakshatra - 1]}, pada ${pada} of 4`);
    expect(words()).toEqual([NAKSHATRAS[nakshatra - 1], 'Pada', RASHIS[rashi - 1], facts().Vara]);
    words().forEach(word => expect(wordMeaning(word!)).not.toBe(''));

    // long after any wait, only what is needed to see the stars or a hidden Moon by night is on
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(frames).toHaveLength(0);
    const on = !data.byDay && (data.moonBelow || data.twilight);
    expect(view().see).toBe(on);
    expect(lines()).toEqual(data.byDay ? [] : altitudeLines(data));
    if (!on) fireEvent.click(button('See through'));
    expect(view()).toMatchObject({ see: true, through: 1 });
    expect(lines()).toEqual(altitudeLines(data));
    fireEvent.click(button('See through'));
    expect(view().see).toBe(false);
    expect(lines()).toEqual(data.byDay ? [] : altitudeLines(data));
  });

  it.each(['by night, with the Moon below the horizon', 'in the first minute after sunset', 'at noon in the polar night'])('%s: the stars show at once, also without reduced motion', async name => {
    calm = false;
    const data = BIRTHS[name];
    save([asha(data)]);
    answerFrom(data);
    render(<Root />);
    await choose();
    await waitFor(() => expect(view()).toMatchObject({ see: true, through: 1 }));
    expect(lines()).toEqual(altitudeLines(data));
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(frames).toHaveLength(0);
    expect(view()).toMatchObject({ see: true, through: 1 });
  });

  it.each([
    ['another birth, offline', () => choose('Kiran'), 'The sky when Kiran was born', true],
    ['another birth, on a slow answer', () => choose('Kiran'), 'The sky when Kiran was born', false],
    ['the present, on a slow answer', async () => { fireEvent.click(button('Back to now')); }, 'The sky above Milpitas', false],
  ])('hides the picture of one birth until the next sky is there: %s', async (_, leave, heading, offline) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const data = BIRTHS['by day'];
    save([asha(data), asha(BIRTHS['by night'], { id: 'id-2', name: 'Kiran' })]);
    let answer: (down: boolean) => void = () => {}, down: boolean | Promise<boolean> = false;
    answerFrom(data, () => down);
    render(<Root />);
    await choose();
    await waitFor(() => expect(view()?.moment.ms).toBe(Date.parse(data.moment)));
    expect(pictureHidden()).toBe(false);

    down = offline || new Promise<boolean>(resolve => { answer = resolve; });
    await leave();
    // offline, wait until the client has given up on the sky and on the panel
    if (offline) await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryAllByRole('alert')).toHaveLength(offline ? 1 : 0);
    expect(title()).toHaveTextContent(heading);
    expect(pictureHidden()).toBe(true);

    down = false;
    answer(false);
    if (offline) act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(pictureHidden()).toBe(false));
    expect(view().moment.ms).not.toBe(Date.parse(data.moment));
    // the panel asks again too, and the message goes
    await waitFor(() => expect(facts().Vara).toBeDefined());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores an answer about the own location that comes after a birth was chosen', async () => {
    let found: PositionCallback = () => {};
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: (ok: PositionCallback) => { found = ok; } } }));
    save([asha(BIRTHS['by night'])]);
    answerFrom(BIRTHS['by night']);
    render(<Root />);
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }));
    await choose();
    act(() => found({ coords: { latitude: 51.5, longitude: -.1 } } as GeolocationPosition));
    await waitFor(() => expect(facts().Vara).toBeDefined());
    expect(title()).toHaveTextContent('The sky when Asha was born');
    fireEvent.click(button('Back to now'));
    expect(title()).toHaveTextContent('The sky above Milpitas');
  });

  it('shows the true day first, then fades it, and any use of the page ends the reveal', async () => {
    calm = false;
    const data = BIRTHS['by day'];
    save([asha(data)]);
    answerFrom(data);
    render(<Root />);
    await choose();
    await waitFor(() => expect(webgl.views.length).toBeGreaterThan(0));
    expect(view().see).toBe(false);
    expect(lines()).toEqual([]);
    // the lines over the buttons keep names off them
    expect(view().buttons).toBeDefined();
    // an eclipse starts from the present sky
    expect(screen.queryByRole('button', { name: 'Next eclipse' })).toBeNull();

    act(() => { vi.advanceTimersByTime(2500); });
    expect(view()).toMatchObject({ see: true, through: 0 });
    expect(button('See through')).toHaveAttribute('aria-pressed', 'true');
    expect(lines()).toEqual(altitudeLines(data));
    seek(1300);
    expect(view().through).toBeCloseTo(.5, 6);
    seek(2600);
    expect(view().through).toBe(1);
    expect(frames).toHaveLength(0);

    // the present sky is not seen through, and the focus is not lost with the button
    button('Back to now').focus();
    fireEvent.click(button('Back to now'));
    expect(button('See through')).toHaveAttribute('aria-pressed', 'false');
    expect(title()).toHaveFocus();
    await choose();
    await waitFor(() => expect(view()?.moment.ms).toBe(Date.parse(data.moment)));

    // away from the birth moment the title and the line would be wrong
    fireEvent.change(screen.getByRole('slider'), { target: { value: '60' } });
    expect(title()).toHaveTextContent('The sky above Vijayawada');
    expect(lines()).toEqual([]);

    // chosen again: a tap during the wait means the person has taken over
    await choose();
    await waitFor(() => expect(view()?.see).toBe(false));
    fireEvent.click(button('See through'));
    fireEvent.click(button('See through'));
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(view().see).toBe(false);

    // the same moment from outside, with the slider starting there
    await act(async () => { fireEvent.click(button('Pull back to space')); });
    seek(20_000);
    expect(view()).toMatchObject({ zoom: 1, space: true, moment: { ms: Date.parse(data.moment) } });
    expect(screen.getByRole('slider')).toHaveValue('0');

    // chosen from space, it opens on the ground
    await choose();
    await waitFor(() => expect(view()).toMatchObject({ zoom: 0, space: false }));

    fireEvent.click(button('Back to now'));
    expect(title()).toHaveTextContent('The sky above Milpitas');
    expect(screen.getByText(/11:50 AM \(now\)/)).toBeInTheDocument();
    expect(button('Now')).toBeDisabled();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(button('See through')).toHaveAttribute('aria-pressed', 'false');
  });

  it('without a birth time shows only what is certain, and asks for the time in the saved form', async () => {
    const data = BIRTHS['by day'];
    save([asha(data, { birthTime: undefined }), asha(data, { id: 'id-2', name: 'Kiran', birthTime: undefined })]);
    answerFrom(data);
    render(<Root />);
    await choose();
    await waitFor(() => expect(facts().Nakshatra).toBeDefined());

    expect(title()).toHaveTextContent('The day Asha was born');
    expect(document.getElementById('when')).toHaveTextContent(/^Vijayawada, Thu, Nov 13, 2014$/);
    expect(screen.getByText('To see the sky when Asha was born, add the birth time.')).toBeInTheDocument();
    // the fake Moon passes the end of Pushya (106°40′ sidereal) 11 h 30 min after 9 in the morning
    expect(facts()).toMatchObject({ Nakshatra: 'Pushya, until 8:30 PMAshlesha, from 8:30 PM', "Moon's rashi": 'Karka, all day' });
    expect(webgl.views).toHaveLength(0);
    for (const name of ['See through', 'Pull back to space', 'Find the Moon']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.queryByText(/pada/)).not.toBeInTheDocument();
    // the wheel cannot go to space either
    fireEvent.wheel(document.getElementById('gl')!, { deltaY: 100 });
    expect(title()).toHaveTextContent('The day Asha was born');

    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    onTestFinished(() => { delete (Element.prototype as Partial<Element>).scrollIntoView; });
    // the second time the form is open already, and the button still leads to it
    for (const times of [1, 2]) {
      button('Add the birth time').focus();
      fireEvent.click(button('Add the birth time'));
      expect(scrolled).toHaveBeenCalledTimes(times);
      expect(screen.getByLabelText('Birth time (optional)')).toHaveFocus();
    }
    expect(screen.getByLabelText('Name')).toHaveValue('Asha');
    expect(screen.getByLabelText('Birth date')).toHaveValue('2014-11-13');
    button('Cancel').focus();
    fireEvent.click(button('Cancel'));
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(button('Birth sky')).toHaveFocus();
    fireEvent.click(button('Add the birth time'));
    fireEvent.change(screen.getByLabelText('Birth time (optional)'), { target: { value: '09:00' } });
    fireEvent.click(button('Save changes'));
    await waitFor(() => expect(view()?.moment.ms).toBe(Date.parse(data.moment)));
    expect(title()).toHaveTextContent('The sky when Asha was born');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).people).toMatchObject([
      { id: 'id-1', birthTime: '09:00' }, { id: 'id-2' },
    ]);
  });

  it('is honest about a time that never came, and one that came twice', async () => {
    const data = BIRTHS['by night'];
    save([
      asha(data, { birthDate: '2015-03-08', birthTime: '02:30', place: milpitas }),
      asha(data, { id: 'id-2', name: 'Kiran', birthDate: '2014-11-02', birthTime: '01:30', place: milpitas }),
    ]);
    answerFrom(data);
    render(<Root />);
    await choose();
    expect(screen.getByText(/The clocks went forward that day and skipped 2:30 AM/)).toBeInTheDocument();
    expect(button('Change the birth time')).toBeInTheDocument();

    await choose('Kiran');
    await waitFor(() => expect(view()?.moment.ms).toBe(Date.parse('2014-11-02T08:30:00Z')));
    expect(screen.getByText(/so 1:30 AM came twice\. This is the first one\./)).toBeInTheDocument();
    fireEvent.click(button('Show the second'));
    await waitFor(() => expect(view().moment.ms).toBe(Date.parse('2014-11-02T09:30:00Z')));
    expect(screen.getByText(/This is the second one\./)).toBeInTheDocument();
    expect(title()).toHaveTextContent('The sky when Kiran was born');
  });

  it('adds someone new with the same form and storage, and a chosen place ends the birth sky', async () => {
    const data = BIRTHS['by night'];
    answerFrom(data);
    render(<Root />);
    fireEvent.click(await screen.findByRole('button', { name: 'Birth sky' }));
    // nobody is saved, so the form is open at once
    const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const fill = () => {
      type('Name', 'Asha');
      type('Birth date', '2014-11-08');
      type('Birth time (optional)', '21:00');
      type('Birth place', 'manual');
      type('Place name (optional)', "Asha's house");
      type('Latitude', '16.5062');
      type('Longitude', '80.648');
      type('Time zone', 'Asia/Kolkata');
    };
    fill();

    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new DOMException('', 'QuotaExceededError'); });
    fireEvent.click(button('Add person'));
    expect(screen.getByRole('alert')).toHaveTextContent('Storage on this device is full');
    expect(title()).toHaveTextContent('The sky above Milpitas');
    full.mockRestore();
    // closed and opened again, the old message is gone
    fireEvent.click(button('Birth sky'));
    fireEvent.click(button('Birth sky'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fill();

    fireEvent.click(button('Add person'));
    await waitFor(() => expect(view()?.moment?.ms).toBe(Date.parse(data.moment)));
    expect(title()).toHaveTextContent('The sky when Asha was born');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).people).toHaveLength(1);
    expect(screen.getByLabelText('Standing in')).toHaveDisplayValue("Asha's house");

    fireEvent.click(button('Birth sky'));
    fireEvent.click(button('Someone new'));
    expect(screen.getByLabelText('Name')).toHaveValue('');

    screen.getByLabelText('Standing in').focus();
    fireEvent.change(screen.getByLabelText('Standing in'), { target: { value: '1' } });
    expect(screen.getByLabelText('Standing in')).toHaveFocus();
    expect(title()).toHaveTextContent('The sky above London');
    expect(document.getElementById('when')).toHaveTextContent(/\(now\)$/);
  });

  it('opens from the Birthdays page, and is still there after going away and back', async () => {
    // by day with the Moon down, where the ordinary page opens on the Sun
    const data = BIRTHS['in California, on daylight saving time'];
    save([asha(data)]);
    answerFrom(data);
    window.location.hash = '#calendar';
    render(<Root />);
    fireEvent.click(button('Switch to Birthdays view'));
    fireEvent.click(await screen.findByRole('button', { name: 'See the birth sky of Asha' }));
    await waitFor(() => expect(title()).toHaveTextContent('The sky when Asha was born'));
    expect(title()).toHaveFocus();
    await waitFor(() => expect(view()).toMatchObject(facingMoon(data)));

    const go = (hash: string) => act(async () => { window.location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await go('#calendar');
    await go('#sky-window');
    expect(title()).toHaveTextContent('The sky when Asha was born');
    fireEvent.click(button('Back to now'));
    await go('#calendar');
    await go('#sky-window');
    expect(title()).toHaveTextContent('The sky above Milpitas');

    // a person who was deleted is gone from here too
    await choose();
    await go('#calendar');
    localStorage.clear();
    await go('#sky-window');
    expect(title()).toHaveTextContent('The sky above Milpitas');
  });
});

describe('what leaves the browser', () => {
  const NAME = 'Ashalata', HOUSE = "Grandmother's house";
  const data = BIRTHS['by day'];
  // the birth time at the place and in UTC
  const secret = new RegExp(`${NAME}|Grandmother|id-1|09:00|9:00|03:30`, 'i');

  it.each([['live', false], ['when the API is down', true]])('is only dates, times and places: %s', async (_, down) => {
    const logged: unknown[][] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => { logged.push(args); });
    }
    const caches = fakeCaches();
    vi.stubGlobal('caches', caches);
    save([asha(data, { name: NAME, place: { ...vijayawada, name: HOUSE } })]);
    let lost = false;
    answerFrom(data, () => lost);
    render(<Root />);
    await waitFor(() => expect(facts().Vara).toBeDefined());
    // the ordinary sky is saved for offline use; that is not about anybody
    const keptBefore = [...caches.stores.values()].flatMap(store => [...store.keys()]);
    expect(keptBefore.length).toBeGreaterThan(0);

    requests.length = 0;
    lost = down;
    await choose(NAME);
    if (down) {
      expect((await screen.findByRole('alert', {}, { timeout: 20_000 })).textContent).toBe('Could not load the sky numbers. Check your connection.');
    } else {
      await waitFor(() => expect(facts().Vara).toBeDefined());
      await act(async () => { fireEvent.click(button('Pull back to space')); });
      await waitFor(() => expect(requests.some(({ url }) => url.searchParams.get('count') === '249')).toBe(true));
    }

    expect(requests.length).toBeGreaterThan(2);
    for (const { url, init } of requests) {
      expect(['/api/v1/sky-view', '/api/v1/panchangam']).toContain(url.pathname);
      const asked = Object.fromEntries(url.searchParams);
      const { date, time, lat, lng, tz, ...rest } = asked;
      expect([lat, lng, tz]).toEqual(['16.5062', '80.648', 'Asia/Kolkata']);
      expect(date).toMatch(/^\d{4}-\d\d-\d\d$/);
      if (url.pathname.endsWith('/sky-view')) {
        expect(Object.keys(rest).sort()).toEqual(['count', 'step_minutes']);
        expect(time).toMatch(/^\d\d:\d\d:\d\d$/);
      } else {
        expect(rest).toEqual({ region: '', method: 'Drik', locale: 'en' });
      }
      expect(decodeURIComponent(url.href)).not.toMatch(secret);
      expect(init.body).toBeUndefined();
      expect(JSON.stringify(init.headers).replace(/"X-(Timestamp|Request-ID)":"[^"]*"/g, '')).not.toMatch(secret);
      expect(init.cache).toBe('no-store');
    }

    // nor in the address, the page's title, a log, an error message, or anything saved for offline use
    expect(window.location.href).not.toMatch(secret);
    expect(window.location.href).not.toContain('2014');
    expect(document.title).not.toMatch(secret);
    const written = logged.flat().map(item => (item instanceof Error ? `${item.message} ${item.stack}` : JSON.stringify(item) ?? String(item))).join('\n');
    expect(written).not.toMatch(new RegExp(`${NAME}|Grandmother|2014-11`));
    expect([...caches.stores.values()].flatMap(store => [...store.keys()])).toEqual(keptBefore);
  }, 40_000);
});
