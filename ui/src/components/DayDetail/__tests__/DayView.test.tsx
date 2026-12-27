import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FiveAngas } from '../FiveAngas';
import { DayBar } from '../DayBar';
import { MuhurtaTimeline } from '../MuhurtaTimeline';
import { DayDetailModal } from '../DayDetailModal';
import { TraditionalPeriods } from '../TraditionalPeriods';
import { LunarMonthLine } from '../LunarMonthLine';
import type { LimbInterval, Muhurta, PanchangamData, Settings } from '../../../types/panchangam';

const settings: Settings = {
  calculation_method: 'Drik',
  locale: 'en',
  region: 'IN',
  time_format: '12',
  location: { name: 'Chennai', latitude: 13, longitude: 80, timezone: 'Asia/Kolkata', region: 'IN' },
};

const iv = (kind: string, name: string, start: string, end: string): LimbInterval =>
  ({ kind, number: 1, name, start, end });

const IST = '+05:30';
const base: PanchangamData = {
  date: '2025-01-13',
  tithi: 'Purnima',
  nakshatra: 'Shatabhisha',
  yoga: 'Siddhi',
  karana: 'Bava',
  sunrise_time: '06:30:00',
  sunset_time: '18:00:00',
  events: [
    { name: 'Rahu Kalam', time: '08:00:00', event_type: 'RAHU_KALAM', quality: 'inauspicious' },
    { name: 'Yamagandam', time: '10:00:00-11:00:00', event_type: 'YAMAGANDAM', quality: 'inauspicious' },
    { name: 'Abhijit', time: '11:45:00', event_type: 'ABHIJIT_MUHURTA', quality: 'auspicious' },
  ],
  vara: 'Monday',
  planetary_ruler: 'Moon',
  timezone: 'Asia/Kolkata',
  limb_intervals: [
    iv('tithi', 'Purnima', `2025-01-13T06:30:00${IST}`, `2025-01-13T09:48:00${IST}`),
    iv('tithi', 'Krishna Pratipada', `2025-01-13T09:48:00${IST}`, `2025-01-14T06:30:00${IST}`),
    iv('nakshatra', 'Shatabhisha', `2025-01-13T06:30:00${IST}`, `2025-01-14T03:12:00${IST}`),
    iv('nakshatra', 'Purva Bhadrapada', `2025-01-14T03:12:00${IST}`, `2025-01-14T06:30:00${IST}`),
    iv('yoga', 'Siddhi', `2025-01-13T06:30:00${IST}`, `2025-01-13T11:00:00${IST}`),
    iv('yoga', 'Vyatipata', `2025-01-13T11:00:00${IST}`, `2025-01-13T20:00:00${IST}`),
    iv('yoga', 'Variyan', `2025-01-13T20:00:00${IST}`, `2025-01-14T06:30:00${IST}`),
    iv('karana', 'Bava', `2025-01-13T06:30:00${IST}`, `2025-01-14T06:30:00${IST}`),
  ],
};
const noIntervals: PanchangamData = { ...base, limb_intervals: undefined };
const NOT_TODAY = new Date('2025-01-20T00:00:00Z');

describe('FiveAngas change times', () => {
  it.each([
    ['one change', 'Tithi changes', 'until 9:48 AM, then Krishna Pratipada'],
    ['two changes', 'Yoga changes', 'until 11:00 AM, then Vyatipata'],
    ['two changes, second', 'Yoga changes', 'until 8:00 PM, then Variyan'],
    ['end on the next date', 'Nakshatra changes', 'until 3:12 AM tomorrow, then Purva Bhadrapada'],
  ])('%s', (_n, list, text) => {
    render(<FiveAngas data={base} settings={settings} now={NOT_TODAY} />);
    const items = screen.getByRole('list', { name: list });
    expect(items).toHaveTextContent(text);
  });

  it('shows all five limbs, vara included', () => {
    render(<FiveAngas data={base} settings={settings} now={NOT_TODAY} />);
    for (const n of ['Tithi', 'Nakshatra', 'Yoga', 'Karana', 'Vara']) {
      expect(screen.getByText(n)).toBeInTheDocument();
    }
  });

  it('uses the place time zone, not the runner zone', () => {
    const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
    const prev = env.TZ;
    env.TZ = 'Pacific/Auckland';
    try {
      const ny: PanchangamData = {
        ...base,
        timezone: 'America/New_York',
        limb_intervals: [
          iv('tithi', 'Purnima', '2025-01-13T11:00:00Z', '2025-01-13T14:48:00Z'),
          iv('tithi', 'Krishna Pratipada', '2025-01-13T14:48:00Z', '2025-01-14T11:00:00Z'),
        ],
      };
      render(<FiveAngas data={ny} settings={settings} now={NOT_TODAY} />);
      expect(screen.getByRole('list', { name: 'Tithi changes' })).toHaveTextContent('until 9:48 AM, then');
    } finally {
      if (prev === undefined) delete env.TZ;
      else env.TZ = prev;
    }
  });

  it('reads the offset when there is no zone name', () => {
    render(
      <FiveAngas data={{ ...base, timezone: undefined }} settings={settings} now={NOT_TODAY} />,
    );
    expect(screen.getByRole('list', { name: 'Tithi changes' })).toHaveTextContent('until 9:48 AM');
  });

  it('shows values with no times and no 00:00:00 when intervals are missing', () => {
    const { container } = render(<FiveAngas data={noIntervals} settings={settings} />);
    expect(screen.getByText('Purnima')).toBeInTheDocument();
    expect(screen.queryByText(/until/)).toBeNull();
    expect(container.textContent).not.toMatch(/00:00:00|Invalid Date/);
  });

  it('marks the current interval when the date is today in the place zone', () => {
    // 05:00 UTC is 10:30 in Kolkata, inside the second tithi.
    render(<FiveAngas data={base} settings={settings} now={new Date('2025-01-13T05:00:00Z')} />);
    expect(screen.getAllByText(/^Now:/)[0]).toHaveTextContent('Now: Krishna Pratipada');
    const current = [...document.querySelectorAll('li[aria-current="true"]')].map(li => li.textContent);
    // The wording sits on the current limb's line, never after the next limb's name.
    expect(current).toEqual([
      '▶ Now, Krishna Pratipada until 6:30 AM tomorrow.',
      '▶ Now, until 3:12 AM tomorrow. Then Purva Bhadrapada.',
      '▶ Now, until 11:00 AM. Then Vyatipata.',
      '▶ Now, until 6:30 AM tomorrow.',
    ]);
  });

  // 05:00 UTC is 10:30 IST: Purnima ended at 09:48, so Krishna Pratipada is the current tithi.
  const TODAY = new Date('2025-01-13T05:00:00Z');
  const card = <FiveAngas data={base} settings={settings} now={TODAY} />;
  const bar = <DayBar data={base} settings={settings} now={TODAY} />;
  const list = (name: string) => within(screen.getByRole('list', { name }));

  it.each([
    ['the "Now:" tithi', card, () => within(screen.getAllByText(/^Now:/)[0]).getByRole('button', { name: 'Krishna Pratipada' }),
      'click', 'first tithi of the waning half', 'The Moon is'],
    ['the next nakshatra on the card', card, () => list('Nakshatra changes').getAllByRole('button', { name: 'Purva Bhadrapada' })[0],
      'Enter', 'Why is it called Purva Bhadrapada?', 'starts at 3:12 AM tomorrow, when the Moon is 320°'],
    ['an ended tithi on the bar', bar, () => screen.getByRole('button', { name: /^Tithi Purnima, / }),
      ' ', 'Why is it called Purnima?', 'started at 6:30 AM, when the Moon was 168° ahead of the Sun'],
    ['the current nakshatra on the bar', bar, () => screen.getByRole('button', { name: /^Nakshatra Shatabhisha, .*, current$/ }),
      'click', 'Why is it called Shatabhisha?', 'The Moon is'],
    ['a "changes to" name under the bar', bar, () => screen.getByRole('button', { name: 'Purva Bhadrapada' }),
      ' ', 'Why is it called Purva Bhadrapada?', 'starts at 3:12 AM tomorrow'],
    ['the yoga on the card', card, () => list('Yoga changes').getByRole('button', { name: 'Vyatipata' }),
      'Enter', 'Why is it called Vyatipata?', 'longitudes of the Sun and Moon add to'],
    ['a later yoga on the bar', bar, () => screen.getByRole('button', { name: /^Yoga Variyan, / }),
      ' ', 'Why is it called Variyana?', 'starts at 8:00 PM, when the longitudes of the Sun and Moon add to 226°40′'],
    ['the karana on the bar', bar, () => screen.getByRole('button', { name: /^Karana Bava, / }),
      'click', 'Why is it called Bava?', 'in half-tithi number 1 of 60'],
    ['the current yoga on the bar', bar, () => screen.getByRole('button', { name: /^Yoga Siddhi, .*, current$/ }),
      'click', 'Why is it called Siddhi?', 'so it is Siddhi, yoga number 16 of 27'],
    ['a karana on another day', <DayBar data={base} settings={settings} now={NOT_TODAY} />,
      () => screen.getByRole('button', { name: /^Karana Bava, / }), 'click', 'Why is it called Bava?',
      'started at 6:30 AM, when the Moon was 0° ahead of the Sun'],
    ['the North India month', <LunarMonthLine month={{ amanta: 'Margashirsha', purnimanta: 'Pausha', amanta_full_moon_nakshatra: 6, purnimanta_full_moon_nakshatra: 8 }} />,
      () => screen.getByRole('button', { name: 'Pausha' }), 'Enter', 'Why is it called Pausha?', 'falls in Pushya, the nakshatra the month is named after'],
    ['the South India month, listed second', <LunarMonthLine system="purnimanta" month={{ amanta: 'Margashirsha', purnimanta: 'Pausha', amanta_full_moon_nakshatra: 6, purnimanta_full_moon_nakshatra: 8 }} />,
      () => screen.getByRole('button', { name: 'Margashirsha' }), 'click', 'Why is it called Margashirsha?', 'falls in Ardra, next door to Mrigashira'],
    ['the month', <LunarMonthLine month={{ amanta: 'Margashirsha', purnimanta: 'Pausha', amanta_full_moon_nakshatra: 6 }} />,
      () => screen.getByRole('button', { name: 'Margashirsha' }), ' ', 'Why is it called Margashirsha?', 'नक्षत्रनाम्ना मासास्तु'],
  ] as const)('opens the explanation from %s and gives focus back', async (_n, view, find, via, title, why) => {
    const user = userEvent.setup();
    render(view);
    const button = find();
    if (via === 'click') await user.click(button);
    else {
      button.focus();
      await user.keyboard(via === 'Enter' ? '{Enter}' : ' ');
    }
    const dialog = screen.getByRole('dialog');
    // Portalled to the body, so it does not inherit the card's bold, right-aligned text.
    expect(dialog.parentElement!.parentElement).toBe(document.body);
    expect(dialog).toHaveTextContent(title);
    expect(dialog).toHaveTextContent(why);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('does not mark a current value when it is another date at the place', () => {
    // 20:00 UTC on the 12th is already the 13th at 01:30 IST... use a date well away instead.
    render(<FiveAngas data={base} settings={settings} now={new Date('2025-01-12T10:00:00Z')} />);
    expect(screen.queryByText(/^Now:/)).toBeNull();
  });
});

describe('DayBar', () => {
  it('gives every mark and period an accessible name', () => {
    render(<DayBar data={base} settings={settings} now={NOT_TODAY} />);
    expect(screen.getByRole('button', { name: /Tithi Krishna Pratipada, 9:48 AM to 6:30 AM/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rahu Kalam, 8:00 AM to 9:26 AM' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Abhijit, 11:45 AM to 12:31 PM' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Yamagandam, 10:00 AM to 11:00 AM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vyatipata' }).closest('li')).toHaveTextContent('Yoga changes to Vyatipata at 11:00 AM');
    expect(screen.getByRole('button', { name: /^Yoga Vyatipata, / })).toBeInTheDocument();
  });

  it('uses the 8th day muhurta for Abhijit when the API sends muhurtas', () => {
    const withMuhurtas: PanchangamData = {
      ...base,
      muhurtas: [{ number: 8, name: 'Abhijit', is_night: false, start: `2025-01-13T11:40:00${IST}`, end: `2025-01-13T12:28:00${IST}` }],
    };
    render(<DayBar data={withMuhurtas} settings={settings} now={NOT_TODAY} />);
    expect(screen.getByRole('img', { name: 'Abhijit, 11:40 AM to 12:28 PM' })).toBeInTheDocument();
  });

  it('marks the current time and current interval, with text', () => {
    render(<DayBar data={base} settings={settings} now={new Date('2025-01-13T05:00:00Z')} />);
    expect(screen.getByRole('img', { name: 'Current time 10:30 AM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tithi Krishna Pratipada.*, current/ })).toHaveAttribute('aria-current', 'true');
  });

  it('drops limb rows but keeps periods when intervals are missing', () => {
    const { container } = render(<DayBar data={noIntervals} settings={settings} now={NOT_TODAY} />);
    expect(screen.queryByText('Tithi')).toBeNull();
    expect(screen.getByRole('img', { name: 'Rahu Kalam, 8:00 AM to 9:26 AM' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/00:00:00|Invalid Date/);
  });
});

describe('Abhijit on the day bar and the period cards', () => {
  it.each([
    ['a Wednesday', 'inauspicious' as const, 'Abhijit (Durmuhurtam)', /it is Durmuhurtam/],
    ['another day', 'auspicious' as const, 'Abhijit', /see it as a good time/],
  ])('on %s', (_day, quality, label, explanation) => {
    const events: PanchangamData['events'] = [{ name: 'Abhijit Muhurta', time: '11:52:00', event_type: 'ABHIJIT_MUHURTA', quality }];
    render(<>
      <DayBar data={{ ...base, events }} settings={settings} now={NOT_TODAY} />
      <TraditionalPeriods events={events} settings={settings} />
    </>);
    expect(screen.getByRole('img', { name: new RegExp(`^${label.replace(/[()]/g, '\\$&')}, `) })).toBeInTheDocument();
    expect(screen.getByText(explanation)).toBeInTheDocument();
  });
});

describe('MuhurtaTimeline', () => {
  // Each muhurta is 24 minutes, starting at 06:30, so every range is different.
  const at = (minutes: number) => {
    const h = String(Math.floor(minutes / 60) % 24).padStart(2, '0');
    return `2025-01-13T${h}:${String(minutes % 60).padStart(2, '0')}:00${IST}`;
  };
  const muhurtas: Muhurta[] = Array.from({ length: 30 }, (_, i) => ({
    number: i + 1,
    name: `Muhurta ${i + 1}`,
    is_night: i >= 15,
    start: at(390 + 24 * i),
    end: at(390 + 24 * (i + 1)),
  }));

  it('hides the muhurtas until the user taps', () => {
    render(<MuhurtaTimeline events={[]} settings={settings} muhurtas={muhurtas} date="2025-01-13" timezone="Asia/Kolkata" />);
    expect(screen.queryByText(/Muhurta 1$/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show the 30 muhurtas' }));
    expect(within(document.getElementById('muhurta-list')!).getAllByRole('listitem')).toHaveLength(30);
    expect(screen.getByText('6:30 AM to 6:54 AM')).toBeInTheDocument();
    // Muhurta 16 is the first night one: 390 + 24 * 15 = 750 minutes = 12:30 PM.
    expect(screen.getByText('12:30 PM to 12:54 PM')).toBeInTheDocument();
  });

  it('warns of Durmuhurtam and labels only the sourced muhurtas', () => {
    // 2025-01-13 is a Monday: Durmuhurtam is muhurtas 9 and 12.
    render(<MuhurtaTimeline events={[]} settings={settings} muhurtas={muhurtas} date="2025-01-13" timezone="Asia/Kolkata" />);
    const warning = screen.getByRole('region', { name: 'Durmuhurtam' });
    expect(warning).toHaveTextContent('Warning: Durmuhurtam on this day');
    expect(within(warning).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'Muhurta 9, Muhurta 9: 9:42 AM to 10:06 AM',
      'Muhurta 12, Muhurta 12: 10:54 AM to 11:18 AM',
    ]);
    expect(warning).toHaveTextContent('Source: Muhurta Chintamani, Vivaha Prakarana (unverified).');

    fireEvent.click(screen.getByRole('button', { name: 'Show the 30 muhurtas' }));
    const rows = within(document.getElementById('muhurta-list')!).getAllByRole('listitem');
    const labelled = rows.flatMap((row, i) => {
      const label = within(row).queryByText(/^(Good|Bad)$/)?.textContent;
      return label ? [[i + 1, label]] : [];
    });
    expect(labelled).toEqual([[9, 'Bad'], [12, 'Bad'], [29, 'Good']]);
    expect(rows[28]).toHaveTextContent('source: Vagbhata, Ashtanga Hridayam, Sutrasthana 2.1 (unverified)');
    expect(rows[8]).toHaveTextContent('source: Muhurta Chintamani, Vivaha Prakarana (unverified)');
  });
});

describe('DayDetailModal with events as the API sends them', () => {
  // The API sends one HH:MM:SS per event, never a start-end range.
  const apiEvents: PanchangamData['events'] = [
    { name: 'Sunrise', time: '07:20:42', event_type: 'SUNRISE', quality: 'neutral' },
    { name: 'Tithi: Purnima', time: '03:44:00', event_type: 'TITHI', quality: 'neutral' },
    { name: 'Nakshatra: Shatabhisha', time: '01:00:00', event_type: 'NAKSHATRA', quality: 'neutral' },
    { name: 'Yoga: Siddhi', time: '14:45:00', event_type: 'YOGA', quality: 'neutral' },
    { name: 'Karana: Bava', time: '02:00:00', event_type: 'KARANA', quality: 'neutral' },
    { name: 'Raasi: Kumbha', time: '00:00:00', event_type: 'RAASI' as never, quality: 'neutral' },
    { name: 'Moon Phase: Full', time: '00:00:00', event_type: 'MOON_PHASE', quality: 'neutral' },
    { name: 'Rahu Kalam', time: '08:47:00', event_type: 'RAHU_KALAM', quality: 'inauspicious' },
    { name: 'Yamagandam', time: '11:41:00', event_type: 'YAMAGANDAM', quality: 'inauspicious' },
    { name: 'Gulika Kalam', time: '14:35:00', event_type: 'GULIKA_KALAM', quality: 'inauspicious' },
    { name: 'Abhijit Muhurta', time: '12:14:00', event_type: 'ABHIJIT_MUHURTA', quality: 'auspicious' },
  ];
  const modal = (data: PanchangamData, calendar_system?: Settings['calendar_system']) =>
    render(<DayDetailModal date={new Date(2025, 0, 13)} data={data} settings={{ ...settings, calendar_system }} onClose={() => {}} />);

  const amantaFirst = 'Pausha. In North India: Magha.';
  const purnimantaFirst = 'Magha. In South India (Amanta): Pausha.';

  const holi = {
    name: 'Holi',
    what: 'The spring festival of colors.',
    how: 'It is the day after the evening when the Moon of Phalguna is full.',
  };

  const tamilMonth = { name: 'Aadi', calendar: 'Tamil solar month', convention: 'The year starts with Chithirai.' };
  const tamilLine = 'Tamil solar month: Aadi. The year starts with Chithirai.';

  it.each([
    ['with limb_intervals', base, false, ['Ugadi'], [], undefined, amantaFirst],
    ['with a regional month', { ...base, regional_month: tamilMonth }, false, [], [], 'amanta', tamilLine],
    ['without limb_intervals', noIntervals, true, ['Ugadi'], [], 'purnimanta', purnimantaFirst],
    ['on Holi', { ...base, date: '2027-03-22' }, false, ['Holi', 'Phalguna Purnima'], [holi], 'amanta', amantaFirst],
    ['with no festival', base, false, [], [], 'solar', amantaFirst],
  ] as const)('opens and lists the right rows %s', (_n, data, limbRowsStay, festivals, festival_info, system, monthLine) => {
    const sent = [
      ...apiEvents,
      ...festivals.map(f => ({ name: `Festival: ${f}`, time: '00:00:00', event_type: 'FESTIVAL' as const, quality: 'auspicious' as const })),
    ];
    const { container } = modal({ ...data, events: sent, festivals: [...festivals], festival_info: [...festival_info],
      lunar_month: { amanta: 'Pausha', purnimanta: 'Magha' } }, system);
    expect(screen.getByRole('region', { name: 'Lunar month' })).toHaveTextContent(monthLine);
    // Each festival is shown once, above the five angas, and not as a timed event.
    const angas = screen.getByText('Vara');
    for (const name of festivals) {
      const heading = screen.getByRole('heading', { name });
      expect(screen.getAllByText(name)).toHaveLength(1);
      expect(heading.compareDocumentPosition(angas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    for (const { what, how } of festival_info) {
      expect(screen.getByText(what)).toBeInTheDocument();
      expect(screen.getByText(how)).toBeInTheDocument();
    }
    expect(screen.queryByText(/Festival: /)).toBeNull();
    expect(screen.queryAllByText('Families and regions can keep a different day.')).toHaveLength(festivals.length ? 1 : 0);
    expect(screen.queryAllByText(/^Not checked yet/)).toHaveLength(festival_info.length ? 1 : 0);
    expect(screen.queryAllByText('Festivals & Observances')).toHaveLength(festivals.length ? 1 : 0);
    expect(screen.getByText('Daily Events & Timings')).toBeInTheDocument();
    expect(screen.getByText('7:20 AM')).toBeInTheDocument();
    for (const name of ['Tithi: Purnima', 'Nakshatra: Shatabhisha', 'Yoga: Siddhi', 'Karana: Bava']) {
      if (limbRowsStay) expect(screen.getByText(name)).toBeInTheDocument();
      else expect(screen.queryByText(name)).toBeNull();
    }
    // Raasi and moon phase stay, with no time.
    const raasi = screen.getByText('Raasi: Kumbha').parentElement as HTMLElement;
    const moon = screen.getByText('Moon Phase: Full').parentElement as HTMLElement;
    expect(raasi.textContent).toBe('Raasi: Kumbha');
    expect(moon.textContent).toBe('Moon Phase: Full');
    expect(container.textContent).not.toMatch(/12:00 AM/);
    // Each period is in one list only, with its explanation, its custom in words and its time.
    const periods = screen.getByText('Traditional Time Periods').parentElement as HTMLElement;
    const events = screen.getByText('Daily Events & Timings').parentElement as HTMLElement;
    for (const [name, time, how, custom] of [
      ['Rahu Kalam', '8:47 AM', 'One of eight equal parts', 'by custom: a time to wait'],
      ['Yamagandam', '11:41 AM', 'One of eight equal parts', 'by custom: a time to wait'],
      ['Gulika Kalam', '2:35 PM', 'One of eight equal parts', 'by custom: a time to wait'],
      ['Abhijit Muhurta', '12:14 PM', 'The middle one of 15 equal parts', 'by custom: a good time'],
    ]) {
      const card = within(periods).getByRole('heading', { name }).closest('.border') as HTMLElement;
      expect(card).toHaveTextContent(time);
      expect(card).toHaveTextContent(how);
      expect(card).toHaveTextContent(custom);
      expect(events).not.toHaveTextContent(name);
    }
    expect(events).toHaveTextContent('The Sun comes up over the horizon.');
    // With no muhurtas, the timeline lists the events and uses the same words.
    fireEvent.click(screen.getByRole('button', { name: 'Show the 30 muhurtas' }));
    expect(screen.getAllByText('by custom: a time to wait')).toHaveLength(6);
    expect(container.textContent).not.toMatch(/auspicious|avoid|time for|influences|affects/i);
  });
});

describe('naazhikai', () => {
  const data: PanchangamData = {
    ...base,
    events: [...base.events, { name: 'Sunrise', time: '06:30:00', event_type: 'SUNRISE', quality: 'neutral' }],
    muhurtas: [{ number: 1, name: 'Rudra', is_night: false, start: `2025-01-13T06:30:00${IST}`, end: `2025-01-13T07:18:00${IST}` }],
  };
  const modal = (naazhikai: boolean) => (
    <DayDetailModal date={new Date(2025, 0, 13)} data={data} settings={{ ...settings, naazhikai }} onClose={() => {}} />
  );

  it('switches the day-detail times to naazhikai and back', () => {
    const { container, rerender } = render(modal(false));
    fireEvent.click(screen.getByRole('button', { name: 'Show the 30 muhurtas' }));
    expect(container).not.toHaveTextContent('naazhikai');

    rerender(modal(true));
    for (const text of [
      'Sunrise0 naazhikai 0 vinaazhikai (6:30 AM)', // timings
      'Sunset28 naazhikai 45 vinaazhikai (6:00 PM)',
      'until 8 naazhikai 15 vinaazhikai (9:48 AM), then Krishna Pratipada', // five angas
      'Tithi changes to Krishna Pratipada at 8 naazhikai 15 vinaazhikai (9:48 AM)', // day bar
      'Rahu Kalam3 naazhikai 45 vinaazhikai (8:00 AM)', // traditional periods
      '(6:30 AM) to 2 naazhikai 0 vinaazhikai (7:18 AM)', // muhurtas
      'Sunrise0 naazhikai 0 vinaazhikai (6:30 AM)The Sun comes up', // events list
    ]) expect(container).toHaveTextContent(text);

    rerender(modal(false));
    expect(container).not.toHaveTextContent('naazhikai');
    expect(container).toHaveTextContent('until 9:48 AM, then Krishna Pratipada');
  });
});
