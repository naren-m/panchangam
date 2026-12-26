import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import App from '../../App';
import { BookPage } from './BookPage';
import { BookChapters } from './BookChapters';
import { SelectedTimeProvider } from '../../hooks/useSelectedTime';
import type { Settings } from '../../types/panchangam';
import type { DaySky } from '../../hooks/useDaySky';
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

// The real Sun stands still and the real Moon gains 12° in the day: 0.5° an hour.
const dayWithBookGap = (gap: number): DaySky => ({
  sunrise: '2020-08-28T00:00:00Z',
  nextSunrise: '2020-08-29T00:00:00Z',
  snapshots: [0, 12].map((moved, i) => ({
    timestamp: `2020-08-${28 + i}T00:00:00Z`,
    ayanamsa: { name: 'Lahiri', degrees: 24 },
    bodies: [
      { id: 'sun', sidereal_longitude: 90 } as DaySky['snapshots'][number]['bodies'][number],
      { id: 'moon', sidereal_longitude: 180 + moved } as DaySky['snapshots'][number]['bodies'][number],
    ],
    nodes: {} as DaySky['snapshots'][number]['nodes'],
    surya_siddhanta: {
      sun_longitude: 90, moon_longitude: 180 + moved + gap, mean_sun_longitude: 90, mean_moon_longitude: 180,
    },
  })),
});

describe('Read the book page', () => {
  it.each([
    [1, "The book's tithi changes 2 h 0 min earlier than the sky's today."],
    [-0.75, "The book's tithi changes 1 h 30 min later than the sky's today."],
    [0.25, "The book's tithi changes 30 min earlier than the sky's today."],
    [0, "The book's tithi changes at the same time as the sky's today."],
  ])('shows both Moons, the rebuild note and the change line for a gap of %s°', (gap, line) => {
    sky.data = dayWithBookGap(gap);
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
    expect(compare).toHaveTextContent(line);
    expect(within(compare).getByTestId('sky-moon')).toHaveStyle({ left: '50%' });
    expect(parseFloat(within(compare).getByTestId('book-moon').style.left)).toBeCloseTo(((180 + gap) / 360) * 100, 3);

    fireEvent.change(within(compare).getByRole('slider'), { target: { value: '1' } });
    expect(parseFloat(within(compare).getByTestId('sky-moon').style.left)).toBeCloseTo((192 / 360) * 100, 3);
    sky.data = undefined;
  });

  it('opens from the navigation and accepts only the correct number in the puzzle', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Read the book view' }));
    const page = await screen.findByRole('region', { name: 'Read the book' });

    expect(within(page).getAllByRole('note')).toHaveLength(VERSES.length);
    expect(within(page).getByRole('link', { name: 'CC BY-SA 4.0' }))
      .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
    expect(within(page).getByRole('link', { name: 'Sanskrit Wikisource' })).toBeInTheDocument();
    expect(within(within(page).getByRole('article', { name: 'Verse 12.53' })).getByText(/Corrected:/))
      .toHaveTextContent('क्वोर्धवं is shown as क्वोर्ध्वं');
    expect(within(page).getByRole('article', { name: 'Verse 3.09' }))
      .toHaveTextContent('drifts steadily one way, by about 50.3″ a year');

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
    expect(within(screen.getByRole('list')).getAllByRole('link').map(link => link.textContent)).toEqual(ids);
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
    expect(verses.getAllByRole('link')).toHaveLength(90);
    expect(document.getElementById('book-12-53')).toHaveTextContent('क्वोर्धवं');
    expect(document.getElementById('book-12-53')).toHaveTextContent('people think their own place is on top');
    expect(document.getElementById('book-12-52')).toHaveTextContent('No meaning yet');
    expect(document.getElementById('book-12-32')).toHaveTextContent('centre of everything is the old view');

    fireEvent.click(verses.getByRole('button', { name: '13. Building the model' }));
    expect(verses.getAllByRole('link')).toHaveLength(25);
    window.history.replaceState(null, '', '/');
  });
});
