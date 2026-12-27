import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { FiveAngas } from '../DayDetail/FiveAngas';
import { DayBar } from '../DayDetail/DayBar';
import { EventsList } from '../DayDetail/EventsList';
import { DateCell } from '../Calendar/DateCell';
import type { PanchangamData, Settings } from '../../types/panchangam';

const at = (time: string) => `2024-01-15T${time}+05:30`;

const data: PanchangamData = {
  date: '2024-01-15',
  timezone: 'Asia/Kolkata',
  tithi: 'Chathurthi - Shukla Paksha Day 4 (Amanta)',
  nakshatra: 'Rohini (4)',
  yoga: 'Siddha (21)',
  karana: 'Gara (6)',
  vara: 'Monday',
  planetary_ruler: 'Moon',
  sunrise_time: '06:30:00',
  sunset_time: '18:30:00',
  events: [{ name: 'Vara: Monday', time: '06:30:00', event_type: 'VARA', quality: 'neutral' }],
  limb_intervals: [
    { kind: 'tithi', number: 19, name: 'Chathurthi', start: at('06:30:00'), end: at('12:00:00') },
    { kind: 'tithi', number: 20, name: 'Panchami', start: at('12:00:00'), end: at('23:00:00') },
  ],
};

const settings = (locale: Settings['locale']): Settings => ({
  location: { latitude: 12.9, longitude: 77.5, timezone: 'Asia/Kolkata', name: 'Bangalore', region: 'Karnataka' },
  calculation_method: 'Drik',
  locale,
  region: 'Karnataka',
  time_format: '12',
});

const now = new Date(at('08:00:00'));

const views = {
  angas: (s: Settings) => <FiveAngas data={data} settings={s} now={now} />,
  bar: (s: Settings) => <DayBar data={data} settings={s} now={now} />,
  events: (s: Settings) => <EventsList events={data.events} settings={s} />,
  cell: (s: Settings) => (
    <DateCell date={new Date(2024, 0, 15)} data={data} isCurrentMonth settings={s} onClick={() => {}} />
  ),
};

describe('anga names in the chosen language', () => {
  // Each entry is one lang-marked element, in page order.
  it.each<[keyof typeof views, Settings['locale'], string[]]>([
    ['angas', 'hi', [
      'शुक्ल चतुर्थी', 'कृष्ण चतुर्थी', 'कृष्ण पंचमी', 'कृष्ण पंचमी', 'रोहिणी (4)', 'सिद्ध (21)', 'गर (6)', 'सोमवार', 'चंद्र',
    ]],
    ['bar', 'hi', ['कृष्ण चतुर्थी', 'कृष्ण पंचमी', 'कृष्ण पंचमी']],
    ['events', 'hi', ['सोमवार']],
    ['cell', 'ta', ['வளர்பிறை சதுர்த்தி', 'ரோகிணி (4)']],
    ['angas', 'en', []],
    ['bar', 'en', []],
    ['events', 'en', []],
    ['cell', 'en', []],
  ])('%s in %s marks %j', (view, locale, names) => {
    const { container } = render(views[view](settings(locale)));
    const marked = Array.from(container.querySelectorAll('[lang]'));
    expect(marked.map(e => e.textContent)).toEqual(names);
    marked.forEach(e => expect(e).toHaveAttribute('lang', locale));
  });
});
