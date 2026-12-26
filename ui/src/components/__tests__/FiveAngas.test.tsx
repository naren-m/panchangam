import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FiveAngas } from '../DayDetail/FiveAngas';
import { PanchangamData, Settings } from '../../types/panchangam';

describe('FiveAngas Component', () => {
  const mockData: PanchangamData = {
    date: '2024-01-15',
    tithi: 'Chaturthi (4)',
    nakshatra: 'Uttara Bhadrapada (26)',
    yoga: 'Siddha (21)',
    karana: 'Gara (6)',
    vara: 'Monday',
    planetary_ruler: 'Moon',
    sunrise_time: '06:30:00',
    sunset_time: '18:30:00',
    events: [],
    festivals: [],
  };

  const mockSettings: Settings = {
    location: {
      latitude: 12.9716,
      longitude: 77.5946,
      timezone: 'Asia/Kolkata',
      name: 'Bangalore',
      region: 'Karnataka',
    },
    calculation_method: 'Drik',
    locale: 'en',
    region: 'Karnataka',
    time_format: '12',
  };

  it('renders all five Panchangam elements', () => {
    render(<FiveAngas data={mockData} settings={mockSettings} />);
    
    expect(screen.getByText('Tithi')).toBeInTheDocument();
    expect(screen.getByText('Nakshatra')).toBeInTheDocument();
    expect(screen.getByText('Yoga')).toBeInTheDocument();
    expect(screen.getByText('Karana')).toBeInTheDocument();
    expect(screen.getByText('Vara')).toBeInTheDocument();
  });

  it('displays correct values for each element', () => {
    render(<FiveAngas data={mockData} settings={mockSettings} />);
    
    expect(screen.getByText('Chaturthi (4)')).toBeInTheDocument();
    expect(screen.getByText('Uttara Bhadrapada (26)')).toBeInTheDocument();
    expect(screen.getByText('Siddha (21)')).toBeInTheDocument();
    expect(screen.getByText('Gara (6)')).toBeInTheDocument();
    expect(screen.getByText(/Monday.*Moon/)).toBeInTheDocument();
  });

  it('displays descriptions for each element', () => {
    render(<FiveAngas data={mockData} settings={mockSettings} />);
    
    expect(screen.getByText('Lunar day phase')).toBeInTheDocument();
    expect(screen.getByText('Lunar mansion')).toBeInTheDocument();
    expect(screen.getByText('Sun-Moon combination')).toBeInTheDocument();
    expect(screen.getByText('Half-tithi period')).toBeInTheDocument();
    expect(screen.getByText('Weekday and ruler')).toBeInTheDocument();
  });

  it('renders icons for each element', () => {
    const { container } = render(<FiveAngas data={mockData} settings={mockSettings} />);
    
    // Check for SVG icons (lucide-react renders SVGs)
    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThanOrEqual(5);
  });

  it('handles missing optional data gracefully', () => {
    const incompleteData: PanchangamData = {
      ...mockData,
      vara: '',
      planetary_ruler: '',
    };
    
    render(<FiveAngas data={incompleteData} settings={mockSettings} />);
    
    // Should still render without errors
    expect(screen.getByText('Vara')).toBeInTheDocument();
  });

  describe('name explanations', () => {
    const open = async (name: string, via: 'click' | 'Enter' | ' ' = 'click', data: PanchangamData = mockData) => {
      const user = userEvent.setup();
      render(<FiveAngas data={data} settings={mockSettings} />);
      const button = screen.getByRole('button', { name });
      if (via === 'click') await user.click(button);
      else { button.focus(); await user.keyboard(via === 'Enter' ? '{Enter}' : ' '); }
      return { user, button };
    };

    it.each([
      ['Chaturthi (4)', 'click', 'Why is it called Chaturthi?'],
      ['Uttara Bhadrapada (26)', 'Enter', 'Why is it called Uttara Bhadrapada?'],
      [/Monday/, ' ', 'Why is it called Somavara?'],
      ['Siddha (21)', 'Enter', 'Why is it called Siddha?'],
      ['Gara (6)', ' ', 'Why is it called Gara?'],
    ] as const)('opens %s with %s and shows the three parts and the not-checked note', async (name, via, title) => {
      await open(name as string, via);
      const dialog = screen.getByRole('dialog', { name: title });
      const headings = within(dialog).getAllByRole('heading', { level: 3 }).map(h => h.textContent);
      expect(headings.slice(0, 3)).toEqual(['What does the word mean?', 'What is happening in the sky?', 'Why this one, now?']);
      expect(within(dialog).getByRole('note')).toHaveTextContent(/Not checked yet/);
    });

    it.each([
      ['Bharani (2)', 'A story about its god', 'origin not certain; Katha Upanishad 1.1.9, Sacred Books of the East 15'],
      ['Uttara Phalguni (12)', 'A story about these stars',
        'Monier-Williams, A Sanskrit-English Dictionary; Mahabharata, Virata Parva 44, Ganguli'],
    ])('shows the story of %s under its heading, with a source link in a new tab', async (nakshatra, heading, sources) => {
      await open(nakshatra, 'click', { ...mockData, nakshatra });
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: heading })).toBeInTheDocument();
      expect(dialog).toHaveTextContent(`Sources: ${sources}`);
      const link = within(dialog).getByRole('link');
      expect(sources).toContain(link.textContent);
      expect(link).toHaveAttribute('href', expect.stringMatching(/^https:/));
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('closes with Escape and with the close button, and returns focus to the name', async () => {
      const { user, button } = await open('Chaturthi (4)');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(button).toHaveFocus();
      await user.click(button);
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(button).toHaveFocus();
    });

    it('still closes with Escape after the user clicks inside the dialog text', async () => {
      const { user } = await open('Chaturthi (4)');
      await user.click(screen.getByText('What does the word mean?'));
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
