import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DateCell } from '../Calendar/DateCell';
import { EventsList } from '../DayDetail/EventsList';
import { LunarTimings } from '../DayDetail/LunarTimings';
import { TableView } from '../TableView/TableView';
import { naazhikaiLabel } from '../../utils/naazhikai';
import type { PanchangamData, Settings } from '../../types/panchangam';

const settings: Settings = {
  calculation_method: 'Drik',
  locale: 'en',
  region: 'global',
  time_format: '12',
  location: { name: 'Reykjavik', latitude: 64.15, longitude: -21.94, timezone: 'Atlantic/Reykjavik', region: '' },
};

const day = (sunrise: string, sunset: string): PanchangamData => ({
  date: '2027-06-17', tithi: 'Chathurdashi', nakshatra: 'Anuradha (17)', yoga: 'Sadhya (22)', karana: 'Gara (6)',
  vara: 'Thursday', planetary_ruler: 'Jupiter', sunrise_time: sunrise, sunset_time: sunset,
  events: [
    { name: 'Sunrise', time: sunrise, event_type: 'SUNRISE', quality: 'neutral' },
    { name: 'Sunset', time: sunset, event_type: 'SUNSET', quality: 'neutral' },
  ],
});

// Sunrise and sunset as the API sends them, and the text for a sunset with its day.
describe.each([
  ['after midnight', '02:56:13', '00:00:54', '12:00 AM', true],
  ['before midnight', '02:55:00', '23:59:10', '11:59 PM', false],
  ['polar day placeholder', '00:00:00', '23:59:59', '11:59 PM', false],
  ['polar night placeholder', '12:00:00', '12:00:00', '12:00 PM', false],
])('sunset %s', (_n, sunrise, sunset, clock, nextDay) => {
  const data = day(sunrise, sunset);
  const text = nextDay ? `${clock} next day` : clock;

  it('names the next day in the day view, the events and the table, and only for the sunset', () => {
    const { container } = render(
      <>
        <LunarTimings data={data} settings={settings} />
        <EventsList events={data.events} settings={settings} />
        <TableView year={2027} month={5} panchangamData={{ [data.date]: data }} settings={settings} onDateClick={() => {}} />
      </>,
    );
    expect(container.textContent).toContain(`Sunset${text}Lunar Events`);
    expect(container.textContent).toContain(`Sunset${text}The Sun goes down`);
    expect(screen.getAllByRole('cell', { name: text }).length).toBeGreaterThan(0);
    expect(container.textContent!.match(/next day/g) ?? []).toHaveLength(nextDay ? 3 : 0);
  });

  it('marks the calendar cell with +1', () => {
    render(<DateCell date={new Date(2027, 5, 17)} data={data} isCurrentMonth settings={settings} onClick={() => {}} />);
    const mark = screen.queryByTitle('next day');
    if (nextDay) expect(mark).toHaveTextContent('+1');
    else expect(mark).toBeNull();
  });
});

it('keeps the day beside the clock time when naazhikai are shown', () => {
  const data = day('02:56:13', '00:00:54');
  const { container } = render(<LunarTimings data={data} settings={settings} label={naazhikaiLabel(data.sunrise_time)} />);
  expect(container).toHaveTextContent('52 naazhikai 40 vinaazhikai (12:00 AM next day)');
});
