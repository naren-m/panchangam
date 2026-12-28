import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import App from './App';
import type { Location, Settings } from './types/panchangam';

const hookMocks = vi.hoisted(() => ({
  useProgressivePanchangam: vi.fn(),
  useDayDetail: vi.fn(),
}));

vi.mock('./hooks/useProgressivePanchangam', () => ({
  useProgressivePanchangam: hookMocks.useProgressivePanchangam,
}));

vi.mock('./hooks/useDayDetail', () => ({
  useDayDetail: hookMocks.useDayDetail,
}));

vi.mock('./components/Calendar/CalendarDisplayManager', () => ({
  CalendarDisplayManager: () => <div data-testid="calendar-display" />,
}));

vi.mock('./components/Settings/SettingsPanel', () => ({
  SettingsPanel: ({
    settings,
    onSettingsChange,
  }: {
    settings: Settings;
    onSettingsChange: (settings: Settings) => void;
  }) => (
    <div role="dialog" aria-label="Settings panel">
      <span>Calendar system: {settings.calendar_system ?? 'purnimanta'}</span>
      <button
        type="button"
        onClick={() => onSettingsChange({ ...settings, locale: 'ta', time_format: '24' })}
      >
        Use Tamil and 24-hour
      </button>
      <button
        type="button"
        onClick={() => onSettingsChange({ ...settings, calendar_system: 'solar' })}
      >
        Use solar calendar
      </button>
    </div>
  ),
}));

const chennai = {
  name: 'Chennai, Tamil Nadu',
  latitude: 13.0827,
  longitude: 80.2707,
  timezone: 'Asia/Kolkata',
  region: 'Tamil Nadu',
};

vi.mock('./components/LocationPicker/LocationSelector', () => ({
  LocationSelector: ({ onLocationSelect }: { onLocationSelect: (location: Location) => void }) => (
    <button type="button" onClick={() => onLocationSelect(chennai)}>Pick Chennai</button>
  ),
}));

const getLatestSettings = (): Settings => {
  const calls = hookMocks.useProgressivePanchangam.mock.calls;
  return calls[calls.length - 1][2] as Settings;
};

describe('App settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    hookMocks.useProgressivePanchangam.mockReturnValue({
      data: {},
      loading: false,
      isProgressiveLoading: false,
      progress: 0,
      todayLoaded: false,
      loadedCount: 0,
      totalCount: 0,
      error: null,
      errorState: {
        hasError: false,
        message: null,
        isNetworkError: false,
      },
      loadingPhase: {
        phase: 'complete',
        description: 'All data loaded',
      },
      retry: vi.fn(),
    });
    hookMocks.useDayDetail.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
      retry: vi.fn(),
    });
  });

  it('keeps the same settings object when unrelated App state changes', async () => {
    render(<App />);

    const firstSettings = getLatestSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    await waitFor(() => {
      expect(hookMocks.useProgressivePanchangam.mock.calls.length).toBeGreaterThan(1);
    });
    expect(getLatestSettings()).toBe(firstSettings);
  });

  it('keeps calendar system changes in the settings passed to data loaders, also after a reload', async () => {
    const first = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use solar calendar' }));

    await waitFor(() => {
      expect(getLatestSettings().calendar_system).toBe('solar');
    });

    first.unmount();
    const reloaded = render(<App />);
    expect(getLatestSettings().calendar_system).toBe('solar');

    // A stored value that is not a calendar system is ignored.
    reloaded.unmount();
    localStorage.setItem('panchangam_calendar_system', 'julian');
    render(<App />);
    expect(getLatestSettings().calendar_system).toBeUndefined();
  });

  it('restores a picked location, language and time format after a reload', async () => {
    const first = render(<App />);
    expect(localStorage.getItem('panchangam.settings.v1')).toBeNull();

    fireEvent.click(screen.getByTitle('Milpitas, California'));
    fireEvent.click(await screen.findByRole('button', { name: 'Pick Chennai' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tamil and 24-hour' }));

    first.unmount();
    hookMocks.useProgressivePanchangam.mockClear();
    render(<App />);

    // The first fetch after the reload is already for the saved place.
    expect(hookMocks.useProgressivePanchangam.mock.calls[0][2]).toMatchObject({
      calculation_method: 'Drik',
      location: chennai,
      region: 'Tamil Nadu',
      locale: 'ta',
      time_format: '24',
    });
    expect(screen.getByTitle(chennai.name)).toBeInTheDocument();
  });
});
