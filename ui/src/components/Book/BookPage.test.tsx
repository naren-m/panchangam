import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import App from '../../App';
import { BookPage } from './BookPage';
import { BookChapters } from './BookChapters';
import { SelectedTimeProvider } from '../../hooks/useSelectedTime';
import type { Settings } from '../../types/panchangam';
import type { DaySky } from '../../hooks/useDaySky';
import type { TithiChange } from '../../services/skyViewApi';
import { VERSES } from '../../data/suryaSiddhanta';

vi.mock('../../hooks/useProgressivePanchangam', () => ({
  useProgressivePanchangam: () => ({
    data: {}, loading: false, isProgressiveLoading: false, progress: 0, todayLoaded: true,
    loadedCount: 0, totalCount: 0, error: null,
    errorState: { hasError: false, message: null, isNetworkError: false },
    loadingPhase: { phase: 'complete', description: '' }, retry: vi.fn(),
  }),
}));

const sky = vi.hoisted(() => ({ data: undefined as DaySky | undefined }));
vi.mock('../../hooks/useDaySky', () => ({
  useDaySky: () => ({ data: sky.data, error: undefined, retry: vi.fn() }),
}));

// Counts the downloads of the full text.
const bookLoaded = vi.hoisted(() => vi.fn());
vi.mock('../../data/suryaSiddhantaBook.json', async importOriginal => {
  bookLoaded();
  return await importOriginal();
});

// The real Sun stands still. The real Moon starts 90° ahead of it and gains 6° in each of two steps.
const dayWith = (gap: number, changes: TithiChange[] | null): DaySky => ({
  sunrise: '2020-08-28T00:00:00Z',
  nextSunrise: '2020-08-29T00:00:00Z',
  snapshots: [0, 6, 12].map((moved, i) => ({
    local_sidereal_time: 0,
    timestamp: ['2020-08-28T00:00:00Z', '2020-08-28T12:00:00Z', '2020-08-29T00:00:00Z'][i],
    ayanamsa: { name: 'Lahiri', degrees: 24 },
    bodies: [
      { id: 'sun', sidereal_longitude: 90 } as DaySky['snapshots'][number]['bodies'][number],
      { id: 'moon', sidereal_longitude: 180 + moved } as DaySky['snapshots'][number]['bodies'][number],
    ],
    nodes: {} as DaySky['snapshots'][number]['nodes'],
    surya_siddhanta: {
      sun_longitude: 90, moon_longitude: 180 + moved + gap, mean_sun_longitude: 90, mean_moon_longitude: 180,
    },
    tithi_changes: changes,
  })),
});

const change = (sky: string, book: string): TithiChange => ({
  boundary_degrees: 96, sky_time: `2020-08-${sky}:30Z`, book_time: `2020-08-${book}:10Z`,
});

describe('Read the book page', () => {
  it.each<[string, number, TithiChange[] | null, string[], string, string?]>([
    ['a later book', -0.75, [change('29T03:44', '29T09:23')],
      ["Today the sky's tithi changes at 03:44 tomorrow. The book says 09:23 tomorrow, 5 h 39 min later."],
      "The book's Moon is 0.8° behind the sky's."],
    ['two changes', 3, [change('28T09:49', '28T08:53'), change('28T20:00', '28T20:00')],
      ["changes at 09:49. The book says 08:53, 56 min earlier.", "changes at 20:00. The book says 20:00, the same time."],
      "The book's Moon is 3.0° ahead of the sky's."],
    ['no change', 0, [], ["The sky's tithi does not change from today's sunrise to the next one."],
      'The two Moons are less than 0.1° apart.'],
    ['unknown changes', 1, null, ['The tithi change times are not available right now.'],
      "The book's Moon is 1.0° ahead of the sky's."],
    ['a line at the right edge', 8, [], [], "The book's Moon is 8.0° ahead of the sky's.", 'tithi 10'],
    ['a line at the left edge', -8, [], [], "The book's Moon is 8.0° behind the sky's.", 'tithi 7'],
  ])('shows the change times and the two Moons for %s', (_, gap, changes, lines, apart, nearEdge) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2020-08-28T06:00:00Z'));
    sky.data = dayWith(gap, changes);
    render(
      <SelectedTimeProvider>
        <BookPage settings={{
          time_format: '24',
          location: { name: 'Test', latitude: 0, longitude: 0, timezone: 'UTC' },
        } as Settings} />
      </SelectedTimeProvider>);

    const compare = screen.getByRole('region', { name: "The book's Moon and the real Moon" });
    expect(compare).toHaveTextContent('our own rebuild');
    expect(compare).toHaveTextContent('90°');
    expect(compare).toHaveTextContent('77.28°');
    expect(compare).toHaveTextContent('come from tradition, not from a verse we quote');
    expect(compare).toHaveTextContent('Some small corrections are left out');
    expect(compare).toHaveTextContent(apart);

    // The close-up is 30° wide, centred between the Moons, and never under 8 px for each degree.
    const left = (testId: string) => parseFloat(within(compare).getByTestId(testId).style.left);
    expect(within(compare).getByRole('img')).toHaveStyle({ minWidth: '240px' });
    expect(left('book-moon') - left('sky-moon')).toBeCloseTo((gap / 30) * 100, 3);
    expect((left('book-moon') + left('sky-moon')) / 2).toBeCloseTo(50, 3);
    const edges = within(compare).getAllByTestId('tithi-edge');
    expect(edges.map(edge => edge.textContent)).toContain('tithi 9');
    // Tithi 9 starts at 96°, and the sky's Moon is at 90°.
    const edge = edges.find(e => e.textContent === 'tithi 9')!;
    expect(parseFloat(edge.style.left) - left('sky-moon')).toBeCloseTo((6 / 30) * 100, 3);

    if (nearEdge) {
      const at = parseFloat(edges.find(e => e.textContent === nearEdge)!.style.left);
      expect(Math.min(at, 100 - at)).toBeLessThan(5);
    }

    // The 4rem track holds the 3rem line and the 1rem label.
    expect(within(compare).getByRole('img')).toHaveClass('h-16');

    for (const position of ['0', '1', '2']) {
      fireEvent.change(within(compare).getByRole('slider'), { target: { value: position } });
      for (const line of lines) expect(compare).toHaveTextContent(line);
      for (const tithi of within(compare).getAllByTestId('tithi-edge')) {
        const [line, label] = Array.from(tithi.children) as HTMLElement[];
        expect(line).toHaveClass('h-12');
        expect(label).toHaveClass('block', 'leading-4');
        expect(label).toHaveTextContent(/^tithi \d+$/);
        // A shift of (50 - left)% of its own width keeps the label inside the track at any position.
        const shift = parseFloat(label.style.transform.replace('translateX(', ''));
        expect(shift + parseFloat(tithi.style.left)).toBeCloseTo(50, 3);
      }
    }
    sky.data = undefined;
    vi.useRealTimers();
  });

  it('opens from the navigation and accepts only the correct number in the puzzle', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Read the book view' }));
    const page = await screen.findByRole('region', { name: 'Read the book' });

    expect(within(page).getAllByRole('note')).toHaveLength(VERSES.length);
    expect(within(page).getAllByText(
      'We compared the word splits with our Sanskrit Analyzer. No Sanskrit reader has checked them yet.',
    )).toHaveLength(1);
    expect(within(page).getByRole('link', { name: 'CC BY-SA 4.0' }))
      .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
    expect(within(page).getByRole('link', { name: 'Sanskrit Wikisource' })).toBeInTheDocument();
    expect(within(within(page).getByRole('article', { name: 'Verse 12.53' })).getByText(/Corrected:/))
      .toHaveTextContent('क्वोर्धवं is shown as क्वोर्ध्वं');
    expect(within(page).getByRole('article', { name: 'Verse 3.09' }))
      .toHaveTextContent('drifts steadily one way, by about 50.3″ a year');

    const day = within(page).getByRole('article', { name: 'Verse 12.57' });
    expect(day).toHaveTextContent('Describes: can be checked against the sky');
    expect(day).toHaveTextContent('Not sure: सदा वृद्धिः');
    expect(within(day).getByRole('link', { name: '12.56' })).toHaveAttribute('href', '#book-12-56');

    const puzzle = within(page).getByRole('region', { name: 'Number code puzzle' });
    const words = within(within(puzzle).getByRole('list', { name: 'Number words' })).getAllByRole('listitem');
    expect(words).toHaveLength(8);
    expect(words[0]).toHaveTextContent('रस = 6. Rasa is a taste.');
    expect(words[7]).toHaveTextContent('मार्गण = 5. Margana is another word for arrow');

    const guess = (value: string) => {
      fireEvent.change(within(puzzle).getByLabelText('Your number'), { target: { value } });
      fireEvent.click(within(puzzle).getByRole('button', { name: 'Check' }));
      return within(puzzle).getByRole('status');
    };

    // 63335775 is the digits read left to right.
    for (const wrong of ['63335775', '57753335', '']) {
      expect(guess(wrong)).toHaveTextContent('Not yet');
      expect(puzzle).not.toHaveTextContent('27.32167');
    }
    expect(guess('57,753,336')).toHaveTextContent('Correct');
    expect(puzzle).toHaveTextContent('1,577,917,828 days ÷ 57,753,336 trips = 27.32167 days');
    expect(puzzle).toHaveTextContent('27.32166');

    expect(page).toHaveTextContent('one copy, not a critical edition');
    await act(() => new Promise(resolve => setTimeout(resolve, 50)));
    expect(bookLoaded).not.toHaveBeenCalled();
  });

  it.each([
    ['12.53', ['12.53']],
    ['क्वोर्धवं', ['12.53']],
    ['नद्धास्', ['2.02']],
    ['NAKSHATRA stretch', ['2.64']],
  ])('finds "%s"', async (query, ids) => {
    render(<BookChapters />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
    expect(await screen.findByText(`Verses found: ${ids.length}`)).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getAllByRole('listitem').map(item => item.id))
      .toEqual(ids.map(id => `book-${id.split('.').map(Number).join('-')}`));
  });

  it('lists the verses that speak of a term, by button and by search, and says a program found them', async () => {
    render(<BookChapters />);
    const NOTICE = 'Found by a program. Some may be wrong or missing.';
    const shown = () => screen.queryAllByRole('listitem').filter(item => item.id).map(item => item.id.slice(5));
    const button = (name: string) => within(screen.getByRole('group', { name: 'Verses that speak of' })).getByRole('button', { name });
    const search = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
    expect(screen.queryByText(NOTICE)).toBeNull();

    fireEvent.click(button('tithis'));
    expect(await screen.findByText(/Verses found: \d+/)).toHaveTextContent(`Verses found: ${shown().length}`);
    expect(shown()).toEqual(expect.arrayContaining(['2-64', '2-66', '14-12', '14-14']));
    expect(shown()).not.toContain('1-37');
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(button('tithis')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button('the Moon'));
    expect(shown()).toEqual(expect.arrayContaining(['2-66', '10-1', '14-12']));
    expect(button('tithis')).toHaveAttribute('aria-pressed', 'false');

    // 4.02 has no English, so only the term finds it. Mercury's search word is not in the Sanskrit or the English.
    for (const [query, id] of [['Moon', '4-2'], ['the moon', '4-2'], ['budha', '9-8']]) {
      search(query);
      expect(shown()).toContain(id);
      expect(screen.getByText(NOTICE)).toBeInTheDocument();
    }
    expect(button('the Moon')).toHaveAttribute('aria-pressed', 'false');
    search('stretch');
    expect(shown()).toContain('2-64');
    expect(screen.queryByText(NOTICE)).toBeNull();

    fireEvent.click(button('Mount Meru'));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    fireEvent.click(button('Mount Meru'));
    expect(shown()).toEqual([]);
    expect(screen.getByRole('button', { name: '1. Average motion' })).toBeInTheDocument();
  });

  it.each(['on load', 'from another view', 'on the book'])('opens a link to verse 12.53 %s', async when => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
    const follow = () => {
      window.history.replaceState(null, '', '#book-12-53');
      act(() => { window.dispatchEvent(new HashChangeEvent('hashchange')); });
    };
    if (when === 'on load') window.history.replaceState(null, '', '#book-12-53');
    render(<App />);
    if (when === 'on the book') {
      fireEvent.click(screen.getByRole('button', { name: 'Switch to Read the book view' }));
      await screen.findByRole('region', { name: 'All chapters' });
    }
    if (when !== 'on load') follow();

    const chapter = await screen.findByRole('button', { name: '12. The Earth and the universe' });
    expect(chapter).toHaveAttribute('aria-expanded', 'true');
    await vi.waitFor(() => expect(scrolled).toEqual(['book-12-53']));
    const verses = within(screen.getByRole('region', { name: 'All chapters' }));
    const rows = (chapter: number) => document.querySelectorAll(`li[id^="book-${chapter}-"]`);
    expect(rows(12)).toHaveLength(90);
    expect(document.getElementById('book-12-53')).toHaveTextContent('क्वोर्धवं');
    expect(document.getElementById('book-12-53')).toHaveTextContent('people think their own place is on top');
    expect(document.getElementById('book-12-52')).toHaveTextContent('Describes: can be checked against the sky');
    expect(document.getElementById('book-12-64')).toHaveTextContent('Not sure: ');
    // A related link opens its verse, the same as a verse number does.
    // Wait for the browser's own hashchange, so that it does not arrive during the next case.
    const followed = new Promise(resolve => window.addEventListener('hashchange', resolve, { once: true }));
    fireEvent.click(within(document.getElementById('book-12-53')!).getByRole('link', { name: '12.54' }));
    await act(async () => { await followed; });
    expect(window.location.hash).toBe('#book-12-54');
    expect(scrolled).toContain('book-12-54');
    expect(document.getElementById('book-12-32')).toHaveTextContent('centre of everything is the old view');

    fireEvent.click(verses.getByRole('button', { name: '13. Building the model' }));
    expect(rows(13)).toHaveLength(25);
    expect(document.getElementById('book-13-1')).toHaveTextContent('No meaning yet');
    window.history.replaceState(null, '', '/');
  });
});
