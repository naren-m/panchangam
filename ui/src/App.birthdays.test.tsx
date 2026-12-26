import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import App from './App';
import { STORAGE_KEY } from './services/birthdayStorage';
import { popularLocations } from './services/locationData';

// Keep the panchangam data loader off the network, so every fetch below is a birthday request.
vi.mock('./hooks/useProgressivePanchangam', () => ({
  useProgressivePanchangam: () => ({
    data: {},
    loading: false,
    isProgressiveLoading: false,
    progress: 0,
    todayLoaded: true,
    loadedCount: 0,
    totalCount: 0,
    error: null,
    errorState: { hasError: false, message: null, isNetworkError: false },
    loadingPhase: { phase: 'complete', description: '' },
    retry: vi.fn(),
  }),
}));

const now = new Date();
const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-15`;

const answer = (warnings: string[] = []) => ({
  birth: { tithi: { name: 'Dvitiya', paksha: 'Krishna' }, lunar_month: 'Shravana', is_adhika_month: false },
  birthdays: [thisMonth, '2031-08-01', '2032-08-19', '2033-08-09', '2034-07-30'].map(date => ({ date })),
  warnings,
});

const ok = (warnings?: string[]) => new Response(JSON.stringify(answer(warnings)), { status: 200 });

const fetchMock = vi.fn();

const saved = {
  id: 'p1',
  name: 'Lakshmi',
  birthDate: '1990-08-07',
  birthTime: '04:35',
  place: { name: 'Vijayawada', latitude: 16.5062, longitude: 80.648, timezone: 'Asia/Kolkata' },
};

const seed = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, people: [saved] }));

const openBirthdays = async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Birthdays view' }));
  await screen.findByRole('region', { name: 'Birthdays' });
};

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const fillPerson = (name: string) => {
  type('Name', name);
  type('Birth date', '1990-08-07');
  type('Birth place', 'manual');
  type('Latitude', '16.5062');
  type('Longitude', '80.648');
  type('Time zone', 'Asia/Kolkata');
};

const addButton = () => screen.getByRole('button', { name: 'Add person' });
const importFile = (text: string) =>
  fireEvent.change(screen.getByLabelText('Import'), { target: { files: [new File([text], 'birthdays.json')] } });

describe('Birthdays', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset().mockImplementation(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds, keeps across a reload, edits and deletes a person', async () => {
    await openBirthdays();
    expect(screen.getByText('Saved on this device only.')).toBeInTheDocument();
    fillPerson('Lakshmi');
    fireEvent.click(addButton());
    expect(screen.getByRole('heading', { name: 'Lakshmi' })).toBeInTheDocument();

    cleanup();
    await openBirthdays();
    expect(screen.getByRole('heading', { name: 'Lakshmi' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Lakshmi' }));
    expect(screen.getByLabelText('Latitude')).toHaveValue('16.5062');
    type('Name', 'Sita');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('heading', { name: 'Sita' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lakshmi' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Sita' }));
    expect(screen.queryByRole('heading', { name: 'Sita' })).not.toBeInTheDocument();
    cleanup();
    await openBirthdays();
    expect(screen.queryByRole('heading', { name: 'Sita' })).not.toBeInTheDocument();
  });

  it('deletes all only after the confirm', async () => {
    seed();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await openBirthdays();

    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(screen.getByRole('heading', { name: 'Lakshmi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));

    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('heading', { name: 'Lakshmi' })).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('sends only the birth details, in the body, never the name or anything in a URL', async () => {
    const pageUrl = window.location.href;
    seed();
    await openBirthdays();
    await screen.findByText(/Next Indian birthday/);

    expect(fetchMock).toHaveBeenCalled();
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url).toBe(`${window.location.origin}/api/v1/indian-birthday`);
      expect(init.method).toBe('POST');
      expect(init.body).not.toContain('Lakshmi');
      expect(init.body).not.toContain('Vijayawada');
      const { from, ...body } = JSON.parse(init.body);
      // The calendar asks for its year; the Birthdays page sends no from.
      expect(body).toEqual({
        birth_date: '1990-08-07',
        birth_time: '04:35',
        timezone: 'Asia/Kolkata',
        birth_place: { lat: 16.5062, lng: 80.648 },
        residence: { lat: 37.4323, lng: -121.9066, timezone: 'America/Los_Angeles' },
        years: from ? 2 : 5,
      });
    }
    fillPerson('Ravi');
    fireEvent.click(addButton());
    expect(window.location.href).toBe(pageUrl);
  });

  it('shows why, five dates, and the one-day-off warning when the birth time is unknown', async () => {
    fetchMock.mockImplementation(async () => ok(['birth_time_unknown_result_can_be_one_day_off']));
    await openBirthdays();
    fillPerson('Ravi');
    fireEvent.click(addButton());

    expect(await screen.findByText('Born on Krishna Dvitiya in the month of Shravana.')).toBeInTheDocument();
    expect(screen.getByText(/can be one day off/)).toBeInTheDocument();
    expect(screen.getByText(/Next Indian birthday: .*15/)).toBeInTheDocument();
    const later = screen.getByRole('list', { name: 'Later birthdays' });
    expect(within(later).getAllByRole('listitem')).toHaveLength(4);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('birth_time');
  });

  it.each([
    ['blocked reads', 'getItem', 'SecurityError', /blocking storage/],
    ['blocked writes', 'setItem', 'SecurityError', /blocking storage/],
    ['full storage', 'setItem', 'QuotaExceededError', /Storage on this device is full/],
  ] as const)('shows a message for %s', async (_case, method, errorName, message) => {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('no', errorName);
    });
    await openBirthdays();
    if (method === 'setItem') {
      fillPerson('Ravi');
      fireEvent.click(addButton());
      // Nothing was saved, so nothing is listed and the typed values stay.
      expect(screen.queryByRole('heading', { name: 'Ravi' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('Name')).toHaveValue('Ravi');
    } else {
      expect(addButton()).toBeDisabled();
    }
    expect(screen.getByRole('alert')).toHaveTextContent(message);
  });

  it.each([
    ['is unreachable', () => Promise.reject(new TypeError('offline')), /Could not reach the birthday service/],
    ['returns an error', async () => new Response('', { status: 500 }), /returned an error \(500\)/],
  ])('shows a message when the API %s, and can retry', async (_case, failure, message) => {
    fetchMock.mockImplementation(failure);
    seed();
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Birthdays view' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    fetchMock.mockImplementation(async () => ok());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Next Indian birthday/)).toBeInTheDocument();
  });

  it('groups birth places by country, India first, sorted by name', async () => {
    await openBirthdays();
    const select = screen.getByLabelText('Birth place');
    const groups = within(select).getAllByRole('group') as HTMLOptGroupElement[];

    expect(groups.map(group => group.label)).toEqual([
      'India', 'Australia', 'Canada', 'New Zealand', 'Singapore',
      'United Arab Emirates', 'United Kingdom', 'United States',
    ]);
    for (const group of groups) {
      const options = within(group).getAllByRole('option') as HTMLOptionElement[];
      const names = options.map(option => option.text);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      for (const option of options) expect(popularLocations[Number(option.value)].name).toBe(option.text);
    }
  });

  // Browsers list the old name Asia/Calcutta, not Asia/Kolkata.
  const listsZones = () => ['Asia/Calcutta', 'Europe/London'];
  const chennai = popularLocations.find(location => location.name === 'Chennai, Tamil Nadu')!;

  it.each([
    ['a bundled place', chennai, listsZones],
    ['a place typed by hand', saved.place, listsZones],
    ['a place typed by hand, with no zone list', saved.place, undefined],
  ])('opens a saved person with %s', async (_case, place, supportedValuesOf) => {
    vi.stubGlobal('Intl', Object.assign(Object.create(Intl), { supportedValuesOf }));
    const { name, latitude, longitude, timezone } = place;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(
      { version: 1, people: [{ ...saved, place: { name, latitude, longitude, timezone } }] }));
    await openBirthdays();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Lakshmi' }));

    const select = screen.getByLabelText<HTMLSelectElement>('Birth place');
    if (place === chennai) {
      expect(select.selectedOptions[0]).toHaveTextContent(chennai.name);
      expect(screen.queryByLabelText('Time zone')).not.toBeInTheDocument();
      return;
    }
    expect(select).toHaveValue('manual');
    const zone = screen.getByLabelText<HTMLInputElement>('Time zone');
    expect(zone).toHaveValue('Asia/Kolkata');
    if (supportedValuesOf) {
      const suggested = Array.from(zone.list!.options, option => option.value);
      expect(suggested).toEqual(expect.arrayContaining(['Asia/Calcutta', 'Asia/Kolkata']));
    } else {
      expect(zone).not.toHaveAttribute('list');
    }
  });

  it('marks a saved birthday on the visible month only', async () => {
    seed();
    render(<App />);

    const mark = await screen.findByLabelText('Indian birthday: Lakshmi');
    expect(mark.parentElement).toHaveTextContent(/^15/);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(screen.queryByLabelText('Indian birthday: Lakshmi')).not.toBeInTheDocument());
  });

  const sentBodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

  it('marks a past month, asking once from the start of the visible year', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 9, 10) });
    fetchMock.mockImplementation(async () => new Response(
      JSON.stringify({ ...answer(), birthdays: [{ date: '2027-08-18' }, { date: '2028-08-06' }] }), { status: 200 }));
    seed();
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));

    expect((await screen.findByLabelText('Indian birthday: Lakshmi')).parentElement).toHaveTextContent(/^18/);
    expect(sentBodies()).toEqual([expect.objectContaining({ from: '2027-01-01', years: 2 })]);
  });

  it('asks from today on the Birthdays page, for the next birthday and four more', async () => {
    seed();
    await openBirthdays();
    expect(await screen.findByText(/Next Indian birthday/)).toBeInTheDocument();

    expect(within(screen.getByRole('list', { name: 'Later birthdays' })).getAllByRole('listitem')).toHaveLength(4);
    // The first request is the calendar's, made before the view changed.
    const page = sentBodies().filter(body => !('from' in body));
    expect(page).toEqual([expect.objectContaining({ years: 5 })]);
  });

  it('imports a valid export', async () => {
    await openBirthdays();
    importFile(JSON.stringify({ version: 1, people: [saved] }));

    expect(await screen.findByRole('heading', { name: 'Lakshmi' })).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Lakshmi');
  });

  it.each([
    ['not JSON', 'nope'],
    ['another version', JSON.stringify({ version: 2, people: [] })],
    ['a bad date', JSON.stringify({ version: 1, people: [{ ...saved, birthDate: '1990-02-31' }] })],
    ['a bad latitude', JSON.stringify({ version: 1, people: [{ ...saved, place: { ...saved.place, latitude: 91 } }] })],
    ['a bad time zone', JSON.stringify({ version: 1, people: [{ ...saved, place: { ...saved.place, timezone: 'Mars/Base' } }] })],
  ])('rejects an import that is %s', async (_case, text) => {
    await openBirthdays();
    importFile(text);

    expect(await screen.findByRole('alert')).toHaveTextContent('not a valid birthdays export');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
