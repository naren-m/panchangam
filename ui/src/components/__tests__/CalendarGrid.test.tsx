import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CalendarGrid } from '../Calendar/CalendarGrid';
import { PanchangamData, Settings } from '../../types/panchangam';

describe('CalendarGrid Component', () => {
  const mockOnDateClick = vi.fn();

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

  const mockPanchangamData: Record<string, PanchangamData> = {
    '2024-01-15': {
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
    },
  };

  const defaultProps = {
    year: 2024,
    month: 0, // January
    panchangamData: mockPanchangamData,
    settings: mockSettings,
    onDateClick: mockOnDateClick,
  };

  it('renders calendar grid with weekday headers', () => {
    render(<CalendarGrid {...defaultProps} />);

    // Check for weekday headers
    expect(screen.getByText(/sun/i)).toBeInTheDocument();
    expect(screen.getByText(/mon/i)).toBeInTheDocument();
    expect(screen.getByText(/tue/i)).toBeInTheDocument();
    expect(screen.getByText(/wed/i)).toBeInTheDocument();
    expect(screen.getByText(/thu/i)).toBeInTheDocument();
    expect(screen.getByText(/fri/i)).toBeInTheDocument();
    expect(screen.getByText(/sat/i)).toBeInTheDocument();
  });

  it('renders dates for the specified month', () => {
    const { container } = render(<CalendarGrid {...defaultProps} />);

    // Should have date cells (usually 35-42 cells for a month view)
    // Date cells are divs with cursor-pointer class
    const dateCells = container.querySelectorAll('.cursor-pointer');
    expect(dateCells.length).toBeGreaterThan(0);
  });

  it('calls onDateClick when a date is clicked', () => {
    const { container } = render(<CalendarGrid {...defaultProps} />);

    const dateCells = container.querySelectorAll('.cursor-pointer');
    fireEvent.click(dateCells[0]);

    expect(mockOnDateClick).toHaveBeenCalledTimes(1);
    expect(mockOnDateClick).toHaveBeenCalledWith(expect.any(Date));
  });

  it('renders calendar without errors when Panchangam data is available', () => {
    const { container } = render(<CalendarGrid {...defaultProps} />);

    // Calendar should render successfully with the data provided
    const dateCells = container.querySelectorAll('.cursor-pointer');
    expect(dateCells.length).toBeGreaterThan(0);

    // Note: Panchangam data display depends on DateCell component
    // and whether dates are in current month view
  });

  it('handles empty Panchangam data gracefully', () => {
    const propsWithNoData = {
      ...defaultProps,
      panchangamData: {},
    };

    const { container } = render(<CalendarGrid {...propsWithNoData} />);

    // Should still render the grid without errors
    const dateCells = container.querySelectorAll('.cursor-pointer');
    expect(dateCells.length).toBeGreaterThan(0);
  });

  it('renders correct number of date cells', () => {
    const { container } = render(<CalendarGrid {...defaultProps} />);

    const dateCells = container.querySelectorAll('.cursor-pointer');
    // Calendar grids typically show 35 or 42 cells (5 or 6 weeks)
    expect(dateCells.length).toBeGreaterThanOrEqual(28); // At least 4 weeks
    expect(dateCells.length).toBeLessThanOrEqual(42); // At most 6 weeks
  });

  it.each([
    [['Chaitra Kamada Ekadashi', 'Rama Navami'], 'Rama Navami'],
    [['Ashadha Purnima', 'Guru Purnima'], 'Guru Purnima'],
    [['Adhika Jyeshtha Purnima', 'Republic Day'], 'Republic Day'],
    [['Navami', 'Rama Navami'], 'Rama Navami'],
    [['Ashwin Amavasya', 'Diwali'], 'Diwali'],
    [['Magha Purnima'], 'Magha Purnima'],
  ])('shows one festival name from %j', (festivals, shown) => {
    const data = { ...mockPanchangamData['2024-01-15'], festivals };
    render(<CalendarGrid {...defaultProps} panchangamData={{ '2024-01-15': data }} />);

    expect(screen.getByText(shown)).toBeInTheDocument();
    for (const other of festivals.filter(f => f !== shown)) {
      expect(screen.queryByText(other)).not.toBeInTheDocument();
    }
  });

  // Each row is one day: what the cell says to a screen reader and which marks a phone shows.
  const moonEvent = (name: string) => ({
    name: `Moon Phase: ${name}`, time: '00:00:00', event_type: 'MOON_PHASE' as const, quality: 'neutral' as const,
  });
  const right = 'M 10 1 A 9 9 0 0 1 10 19';
  it.each([
    {
      day: 'a plain day with no Moon event', changes: {}, birthdays: undefined,
      label: 'Chaturthi', path: null, mirrored: false,
    },
    {
      day: 'a festival and a birthday under a waxing crescent',
      changes: {
        tithi: 'Shukla Saptami - Shukla Paksha Day 7 (purnimanta)',
        festivals: ['Republic Day', 'Ratha Saptami'],
        events: [moonEvent('Waxing Crescent (25.0% illuminated)')],
      },
      birthdays: ['Lakshmi', 'Ravi'],
      label: 'Shukla Saptami, festival: Republic Day, Ratha Saptami, Indian birthday: Lakshmi, Ravi',
      path: `${right} A 4.5 9 0 0 0 10 1 Z`, mirrored: false,
    },
    {
      day: 'a waning gibbous Moon', changes: { events: [moonEvent('Waning Gibbous (75.0% illuminated)')] },
      birthdays: undefined, label: 'Chaturthi', path: `${right} A 4.5 9 0 0 1 10 1 Z`, mirrored: true,
    },
    {
      day: 'the last quarter', changes: { events: [moonEvent('Last Quarter (50.0% illuminated)')] },
      birthdays: undefined, label: 'Chaturthi', path: `${right} A 0 9 0 0 0 10 1 Z`, mirrored: true,
    },
  ])('labels and marks $day', ({ changes, birthdays, label, path, mirrored }) => {
    const data = { ...mockPanchangamData['2024-01-15'], ...changes };
    render(
      <CalendarGrid
        {...defaultProps}
        panchangamData={{ '2024-01-15': data }}
        birthdayNames={birthdays && { '2024-01-15': birthdays }}
      />,
    );
    const cell = screen.getByRole('button', { name: /15 January.* 2024/ });

    expect(cell.getAttribute('aria-label')).toMatch(/^Monday,? 15 January,? 2024, /);
    expect(cell.getAttribute('aria-label')!.split(/2024, /)[1]).toBe(label);
    expect(cell).toHaveAttribute('tabindex', '0');

    const moon = within(cell).queryByTestId('moon-shape');
    expect(moon?.querySelector('path')?.getAttribute('d') ?? null).toBe(path);
    expect(moon?.querySelector('path')?.hasAttribute('transform') ?? false).toBe(mirrored);
    expect(within(cell).queryByTestId('birthday-mark') !== null).toBe(birthdays !== undefined);
    expect(cell.querySelector('.bg-red-500') !== null).toBe(data.festivals!.length > 0);

    mockOnDateClick.mockClear();
    fireEvent.keyDown(cell, { key: 'Enter' });
    fireEvent.keyDown(cell, { key: ' ' });
    fireEvent.keyDown(cell, { key: 'a' });
    expect(mockOnDateClick).toHaveBeenCalledTimes(2);
  });
});
