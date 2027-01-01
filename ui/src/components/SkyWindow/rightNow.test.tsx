// The widget and the Day and Month tabs, on days as the app's own API answers them.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADITYAS, ASHTANGA, DAY_PARTS, OBSERVANCES } from '../../data/dinakarma';
import type { SkySnapshot } from '../../services/skyViewApi';
import type { PanchangamData } from '../../types/panchangam';
import { DayTab } from './DayTab';
import { dayTimes } from './dayTimes';
import { MonthTab } from './MonthTab';
import { NowWidget } from './NowWidget';
import engine from './rightNow.fixture.json';
import { cityName, rightNow } from './rightNow';
import { PLACES, toMoment } from './skyMath';
import { DayPicker, SkyTabs } from './SkyTabs';

const place = (name: string) => PLACES.find(p => p.name === name)!;
const day = (key: keyof typeof engine.days) => engine.days[key] as unknown as PanchangamData;
const MILPITAS = place('Milpitas'), BANGALORE = place('Bangalore');
const at = (iso: string) => Date.parse(iso);
/** One instant: 10:30 PM on Dec 31 in Milpitas, noon on Jan 1 in Bangalore. */
const INSTANT = at('2027-01-01T06:30:00Z');
const sky = (name: keyof typeof engine.skies) =>
  toMoment(engine.skies[name] as unknown as SkySnapshot, place(name).longitude);

const widget = (name: 'Milpitas' | 'Bangalore', now: number, key: keyof typeof engine.days | null, live = false, slim = false) => {
  const facts = rightNow(place(name), now, now === INSTANT ? sky(name) : null, key ? day(key) : undefined);
  render(<NowWidget place={place(name)} now={now} live={live} facts={facts} slim={slim} onDay={() => {}} widgetRef={null} />);
  return screen.getByRole('complementary', { name: 'Right now' });
};

afterEach(() => { vi.useRealTimers(); });

describe('the right-now widget', () => {
  it('shows each place its own date, lagna and period at one instant', () => {
    const here = widget('Milpitas', INSTANT, 'Milpitas 2026-12-31');
    expect(here).toHaveTextContent('10:30 PMMilpitas, Thu, Dec 31, 2026');
    for (const line of ['YearParabhava, Shaka 1948', 'MasaMargashirsha', 'SuryaAmshu', 'PakshaKrishna', 'TithiNavami', 'At this timeRatri', 'Rest.']) {
      expect(here).toHaveTextContent(line);
    }
    expect(here).toHaveTextContent(/LagnaSimha until \d+:\d\d/);
    expect(engine.skies.Milpitas.lagna.sign).toBe(5);

    const facts = rightNow(BANGALORE, INSTANT, sky('Bangalore'), day('Bangalore 2027-01-01'));
    expect(facts.part!.name).toBe('Madhyahna');
    expect(facts.lagna!.rashi + 1).toBe(engine.skies.Bangalore.lagna.sign);
    expect(facts.running.map(({ name }) => name)).toEqual(['Rahu Kalam']);
  });

  it('before sunrise is in Brahma Muhurta, on the panchangam day before', () => {
    const shown = widget('Milpitas', at('2027-01-01T13:40:00Z'), 'Milpitas 2026-12-31');
    expect(shown).toHaveTextContent('5:40 AMMilpitas, Fri, Jan 1, 2027');
    expect(shown).toHaveTextContent('Brahma MuhurtaUntil 6:24 AM. Wake, remember God, study.');
  });

  it('names Rahu Kalam while it runs, and not a minute after', () => {
    const names = (iso: string) => rightNow(MILPITAS, at(iso), null, day('Milpitas 2026-12-31')).running.map(({ name }) => name);
    // 1:22:28 PM for an eighth of 9 h 37 min
    expect(names('2026-12-31T21:23:00Z')).toContain('Rahu Kalam');
    expect(names('2026-12-31T22:34:00Z')).toContain('Rahu Kalam');
    expect(names('2026-12-31T22:35:00Z')).not.toContain('Rahu Kalam');
  });

  it('changes the month, its Surya and the tithi together at the end of Amavasya', () => {
    const facts = (iso: string) => rightNow(MILPITAS, at(iso), null, day('Milpitas 2027-01-07'));
    expect(facts('2027-01-07T20:24:00Z')).toMatchObject({ tithi: 'Amavasya', masa: { index: 8 } });
    expect(facts('2027-01-07T20:25:00Z')).toMatchObject({ tithi: 'Pratipada', paksha: 'Shukla', masa: { index: 9 } });
  });

  it('says what it can before the day has loaded, and ticks by the second while live', () => {
    vi.useFakeTimers({ now: INSTANT });
    const shown = widget('Milpitas', INSTANT, null, true);
    expect(shown).toHaveTextContent('10:30:00 PM');
    expect(shown).toHaveTextContent('TithiNavami');
    expect(shown).not.toHaveTextContent('Running now');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(shown).toHaveTextContent('10:30:02 PM');
  });

  it('names the nearest city for the person\'s own position, and none when it is far', () => {
    const mine = (latitude: number, longitude: number) => cityName({ ...MILPITAS, name: 'your location', latitude, longitude });
    expect(cityName(BANGALORE)).toBe('Bangalore');
    expect(mine(12.95, 77.6)).toBe('Near Bangalore');
    expect(mine(-50, -140)).toBe('Your location');
  });
});

describe('the Day tab', () => {
  it('lists the nine parts and the times to know, marks those that run, and goes to one tapped', () => {
    const onGo = vi.fn(), now = at('2026-12-31T20:00:00Z');
    render(<DayTab timeZone={MILPITAS.timezone} facts={rightNow(MILPITAS, now, null, day('Milpitas 2026-12-31'))} onGo={onGo} />);
    const running = screen.getAllByRole('button').filter(b => b.getAttribute('aria-current') === 'time').map(b => b.textContent);
    expect(running).toEqual([expect.stringContaining('Madhyahna, midday'), expect.stringContaining('Abhijit Muhurta')]);
    expect(screen.getByRole('button', { name: /Rahu Kalam/ })).toHaveTextContent('1:22 PMRahu Kalamto 2:34 PM. Avoid new starts');
    expect(screen.getByRole('button', { name: /Nishita/ })).toHaveTextContent('Shivaratri puja hour');
    fireEvent.click(screen.getByRole('button', { name: /Brahma Muhurta/ }));
    // a minute inside the 29th muhurta
    expect(onGo).toHaveBeenCalledWith(at(day('Milpitas 2026-12-31').muhurtas![28].start) + 60_000);
  });

  it('shows every daily verse, labelled as an old text, with its credit', () => {
    const { container } = render(<DayTab timeZone={MILPITAS.timezone} facts={rightNow(MILPITAS, INSTANT, null, undefined)} onGo={() => {}} />);
    expect(screen.getByText(/times of this day are not here yet/)).toBeInTheDocument();
    for (const { deva, meaning } of Object.values(ASHTANGA.day).flat()) {
      expect(container).toHaveTextContent(deva);
      expect(container).toHaveTextContent(meaning);
    }
    expect(container).toHaveTextContent('It is for reading, not health advice.');
    expect(screen.getByRole('link', { name: 'CC BY-SA 3.0' })).toBeInTheDocument();
    expect(container).toHaveTextContent('no Sanskrit reader has checked them yet');
  });

  it('marks Abhijit as one to skip on a Wednesday, and has no times without the 30 muhurtas', () => {
    const abhijit = (key: keyof typeof engine.days) => dayTimes(day(key))!.times.find(({ name }) => name === 'Abhijit Muhurta')!.avoid;
    expect([abhijit('Milpitas 2026-12-30'), abhijit('Milpitas 2026-12-31')]).toEqual([true, false]);
    expect(dayTimes({ ...day('Milpitas 2026-12-31'), muhurtas: [] })).toBeNull();
  });
});

describe('the Month tab', () => {
  const month = (now: number, onGo = vi.fn()) => {
    const { container } = render(<MonthTab timeZone={MILPITAS.timezone} now={now} facts={rightNow(MILPITAS, now, null, undefined)} onGo={onGo} />);
    return container;
  };

  it('has the month, its Surya, the season with all its verses, and the coming sankranti', () => {
    const onGo = vi.fn(), shown = month(INSTANT, onGo);
    expect(shown).toHaveTextContent('This month\'s Surya is Amshu. The next month, Pausha, begins after Amavasya on Thu, Jan 7.');
    expect(shown).toHaveTextContent('Common custom. These still need a source.');
    expect(shown).toHaveTextContent('The changeover runs from Sat, Jan 30 to Sat, Feb 13.');
    for (const { deva } of ASHTANGA.seasons.Hemanta) expect(shown).toHaveTextContent(deva);
    // the lines on meat, fat and liquor are there too
    expect(shown).toHaveTextContent('Rich meat broths, meat from well-fed animals, and liquor.');
    expect(shown).toHaveTextContent('New grain, animal fat and oil; warm water for washing.');
    expect(shown).toHaveTextContent(/The Sun enters Makara on Thu, Jan 14 at about 7:\d\d AM/);
    fireEvent.click(screen.getByRole('button', { name: /See the sky/ }));
    const went = onGo.mock.calls[0][0] as number;
    // on the sankranti itself, and until its holy time ends, it stays the one on show
    expect(month(went)).toHaveTextContent('The Sun entered Makara');
    expect(month(went + 8 * 3_600_000)).toHaveTextContent('The Sun enters Kumbha');
  });

  it('says when it is the changeover, and adds the verse that names a month', () => {
    const shown = month(at('2027-08-28T20:00:00Z'));
    expect(shown).toHaveTextContent('Shravana');
    expect(shown).toHaveTextContent(ASHTANGA.namedMonths.deva);
    expect(month(at('2027-02-04T20:00:00Z'))).toHaveTextContent('We are in the changeover now.');
  });

  it('leaves the festivals of an extra month to the regular one', () => {
    const shown = month(at('2026-05-20T20:00:00Z'));
    expect(shown).toHaveTextContent('Adhika Jyeshtha');
    expect(shown).toHaveTextContent('The next month, Jyeshtha,');
    expect(shown).not.toHaveTextContent(OBSERVANCES[2][0]);
  });
});

describe('the data', () => {
  it('covers the whole day and the whole year, and every verse it points to exists', () => {
    DAY_PARTS.forEach((part, i) => expect(part.from).toBe(i ? DAY_PARTS[i - 1].to : 0));
    expect(DAY_PARTS[DAY_PARTS.length - 1].to).toBe(30);
    const verses = Object.values(ASHTANGA.day).flat().map(({ verse }) => verse);
    for (const { verse } of DAY_PARTS) expect(verses).toContain(verse);
    expect(OBSERVANCES).toHaveLength(12);
    expect(ADITYAS.map(({ verse }) => verse).sort()).toEqual(Array.from({ length: 12 }, (_, i) => 33 + i));
  });
});

describe('the tabs and the date field', () => {
  it('moves with the arrow keys, around the ends', () => {
    const onTab = vi.fn();
    render(<SkyTabs tab="Sky" onTab={onTab} />);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    fireEvent.keyDown(list, { key: 'Home' });
    expect(onTab.mock.calls).toEqual([['Month'], ['Day']]);
    expect(within(list).getByRole('tab', { name: 'Day' })).toHaveFocus();
  });

  it('passes on whole dates in range, and follows the day on show when it is not in use', () => {
    const onPick = vi.fn();
    const { rerender } = render(<DayPicker date="2026-12-31" onPick={onPick} />);
    const field = screen.getByLabelText('Go to a day');
    fireEvent.change(field, { target: { value: '0202-11-08' } });
    fireEvent.change(field, { target: { value: '2026-11-08' } });
    expect(onPick.mock.calls).toEqual([['2026-11-08']]);
    rerender(<DayPicker date="2026-11-09" onPick={onPick} />);
    expect(field).toHaveValue('2026-11-09');
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    expect(field).toHaveValue('2026-11-09');
  });
});
