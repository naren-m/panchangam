import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import App from '../../App';
import { VERSES } from '../../data/suryaSiddhanta';

vi.mock('../../hooks/useProgressivePanchangam', () => ({
  useProgressivePanchangam: () => ({
    data: {}, loading: false, isProgressiveLoading: false, progress: 0, todayLoaded: true,
    loadedCount: 0, totalCount: 0, error: null,
    errorState: { hasError: false, message: null, isNetworkError: false },
    loadingPhase: { phase: 'complete', description: '' }, retry: vi.fn(),
  }),
}));

describe('Read the book page', () => {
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
  });
});
