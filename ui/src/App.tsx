import { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { CalendarDisplayManager } from './components/Calendar/CalendarDisplayManager';
import { MonthNavigation } from './components/Calendar/MonthNavigation';
import { ViewSwitcher, ViewMode } from './components/ViewSwitcher/ViewSwitcher';
import { ErrorBoundary } from './components/common/Error/ErrorBoundary';
import { useProgressivePanchangam } from './hooks/useProgressivePanchangam';
import { useDayDetail } from './hooks/useDayDetail';
import { Settings, Location } from './types/panchangam';
import { getCurrentMonthDates } from './utils/dateHelpers';
import { exportToCSV, exportToJSON } from './utils/exportHelpers';
import { useBirthdayResults, useSavedBirthdays } from './hooks/useBirthdays';
import { SelectedTimeProvider } from './hooks/useSelectedTime';
import { loadCalendarSystem, saveCalendarSystem } from './services/calendarSystemStorage';
import { loadSettings, saveSettings } from './services/settingsStorage';

// Lazy load heavy components to improve initial load performance
const DayDetailModal = lazy(() => import('./components/DayDetail/DayDetailModal').then(module => ({ default: module.DayDetailModal })));
const LocationSelector = lazy(() => import('./components/LocationPicker/LocationSelector').then(module => ({ default: module.LocationSelector })));
const SettingsPanel = lazy(() => import('./components/Settings/SettingsPanel').then(module => ({ default: module.SettingsPanel })));
const TableView = lazy(() => import('./components/TableView/TableView').then(module => ({ default: module.TableView })));
const GraphView = lazy(() => import('./components/GraphView/GraphView').then(module => ({ default: module.GraphView })));
const BirthdaysPage = lazy(() => import('./components/Birthdays/BirthdaysPage').then(module => ({ default: module.BirthdaysPage })));
const BookPage = lazy(() => import('./components/Book/BookPage').then(module => ({ default: module.BookPage })));
const PlanetsPage = lazy(() => import('./components/Planets/PlanetsPage').then(module => ({ default: module.PlanetsPage })));

interface AppProps {
  /** Opens the sky window at this saved person's birth. */
  onBirthSky?: (id: string) => void;
}

function App({ onBirthSky }: AppProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showLocationSelector, setShowLocationSelector] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  // A link to a verse (#book-12-53) opens the book.
  const [currentView, setCurrentView] = useState<ViewMode>(
    () => window.location.hash.startsWith('#book-') ? 'book' : 'calendar'
  );
  useEffect(() => {
    const follow = () => {
      if (window.location.hash.startsWith('#book-')) setCurrentView('book');
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  const [initialSettings] = useState<Settings>(() => loadSettings({
    calculation_method: 'Drik',
    calendar_system: loadCalendarSystem(),
    locale: 'en',
    region: 'California',
    time_format: '12',
    location: {
      name: 'Milpitas, California',
      latitude: 37.4323,
      longitude: -121.9066,
      timezone: 'America/Los_Angeles',
      region: 'California'
    }
  }));
  const [settings, setSettings] = useState(initialSettings);

  // Save only what the user has changed, so a first visit does not pin today's defaults.
  useEffect(() => {
    if (settings !== initialSettings) saveSettings(settings);
  }, [settings, initialSettings]);

  useEffect(() => {
    if (settings.calendar_system) saveCalendarSystem(settings.calendar_system);
  }, [settings.calendar_system]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Memoize date range to prevent infinite re-renders
  // getCurrentMonthDates creates new Date objects, so we memoize to keep stable references
  const { startDate, endDate } = useMemo(() => {
    const monthDates = getCurrentMonthDates(year, month);
    return {
      startDate: monthDates[0],
      endDate: monthDates[monthDates.length - 1]
    };
  }, [year, month]);

  // Fetch panchangam data progressively for the visible month
  const {
    data: panchangamData,
    loading,
    isProgressiveLoading,
    progress,
    todayLoaded,
    loadedCount,
    totalCount,
    loadingPhase,
    error,
    errorState,
    retry
  } = useProgressivePanchangam(startDate, endDate, settings);

  // Note: Removed automatic location initialization to prevent infinite re-renders
  // Default location is already set to Milpitas, CA

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
  };

  const handleLocationSelect = (location: Location) => {
    setSettings(prev => ({
      ...prev,
      location,
      region: location.region
    }));
  };

  // Get day detail data and loading states
  const dayDetail = useDayDetail({
    selectedDate,
    panchangamData,
    loading,
    error,
    retry,
  });

  // Birthday marks for the calendar, past months included: ask from the start of the visible year.
  // Two birthdays cover it, as one year can hold one early in January and another late in December.
  const savedBirthdays = useSavedBirthdays();
  const birthdayMarks = useBirthdayResults(
    currentView === 'calendar' ? savedBirthdays.people : [],
    settings.location,
    2,
    `${year}-01-01`
  );
  const birthdayNames: Record<string, string[]> = {};
  if (currentView === 'calendar') {
    for (const person of savedBirthdays.people) {
      for (const { date } of birthdayMarks.results[person.id]?.data?.birthdays ?? []) {
        (birthdayNames[date] ??= []).push(person.name);
      }
    }
  }
  const birthdayMarksError = Object.values(birthdayMarks.results).find(result => result.error)?.error;

  // Export handlers
  const handleExport = (format: 'csv' | 'json') => {
    if (format === 'csv') {
      exportToCSV(panchangamData, settings, year, month);
    } else {
      exportToJSON(panchangamData, settings, year, month);
    }
  };

  return (
    <ErrorBoundary>
    <SelectedTimeProvider>
      <div className="min-h-screen bg-gradient-to-br from-orange-50 to-yellow-50">
        <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl md:text-5xl font-bold text-orange-800 mb-2">
            Panchangam
          </h1>
          <p className="text-orange-600 text-lg">
            Hindu Calendar & Astronomical Almanac
          </p>
        </div>

        {/* Navigation */}
        <MonthNavigation
          year={year}
          month={month}
          settings={settings}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onToday={handleToday}
          onLocationClick={() => setShowLocationSelector(true)}
          onSettingsClick={() => setShowSettings(true)}
          onSkyViewClick={() => setCurrentView('planets')}
        />

        {/* View Switcher */}
        <div className="mb-6 flex justify-center">
          <ViewSwitcher
            currentView={currentView}
            onViewChange={setCurrentView}
          />
        </div>

        {/* View Display - Shows Calendar, Table, or Graph based on currentView */}
        {currentView === 'calendar' && birthdayMarksError && (
          <div role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            Birthday marks are missing. {birthdayMarksError}{' '}
            <button type="button" onClick={birthdayMarks.retry} className="underline">Try again</button>
          </div>
        )}

        {currentView === 'calendar' && (
          <CalendarDisplayManager
            loading={loading}
            hasData={Object.keys(panchangamData).length > 0}
            error={error}
            errorState={errorState}
            isProgressiveLoading={isProgressiveLoading}
            progress={progress}
            loadedCount={loadedCount}
            totalCount={totalCount}
            loadingPhase={loadingPhase}
            todayLoaded={todayLoaded}
            retry={retry}
            calendarProps={{
              year,
              month,
              panchangamData,
              settings,
              onDateClick: handleDateClick,
              birthdayNames
            }}
          />
        )}

        {currentView === 'table' && (
          <Suspense fallback={
            <div className="bg-white rounded-lg shadow-lg p-8 text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading table view...</p>
            </div>
          }>
            <TableView
              year={year}
              month={month}
              panchangamData={panchangamData}
              settings={settings}
              onDateClick={handleDateClick}
              onExport={handleExport}
            />
          </Suspense>
        )}

        {currentView === 'graph' && (
          <Suspense fallback={
            <div className="bg-white rounded-lg shadow-lg p-8 text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading analytics...</p>
            </div>
          }>
            <GraphView
              year={year}
              month={month}
              panchangamData={panchangamData}
              settings={settings}
              onDateClick={handleDateClick}
              onExport={handleExport}
            />
          </Suspense>
        )}

        {currentView === 'birthdays' && (
          <Suspense fallback={<p className="text-center text-gray-600">Loading birthdays...</p>}>
            <BirthdaysPage saved={savedBirthdays} residence={settings.location} onBirthSky={onBirthSky} />
          </Suspense>
        )}

        {currentView === 'planets' && (
          <Suspense fallback={<p className="text-center text-gray-600">Loading planets...</p>}>
            <PlanetsPage settings={settings} />
          </Suspense>
        )}

        {currentView === 'book' && (
          <Suspense fallback={<p className="text-center text-gray-600">Loading the book...</p>}>
            <BookPage settings={settings} />
          </Suspense>
        )}

        {/* Footer */}
        <div className="text-center mt-8 text-gray-600">
          <p className="text-sm">
            Calculated using {settings.calculation_method} method for {settings.location.name}
          </p>
          <p className="text-xs mt-2">Look up tonight and check it yourself.</p>
        </div>
      </div>

      {/* Modals - Wrapped in Suspense for lazy loading */}
      <Suspense fallback={
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center">
          <div className="bg-white rounded-lg p-6 shadow-xl">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      }>
        {selectedDate && (
          <DayDetailModal
            date={selectedDate}
            data={dayDetail.data}
            settings={settings}
            isLoading={dayDetail.isLoading}
            error={dayDetail.error}
            onRetry={dayDetail.retry}
            onClose={() => setSelectedDate(null)}
          />
        )}

        {showLocationSelector && (
          <LocationSelector
            currentLocation={settings.location}
            onLocationSelect={handleLocationSelect}
            onClose={() => setShowLocationSelector(false)}
          />
        )}

        {showSettings && (
          <SettingsPanel
            settings={settings}
            onSettingsChange={setSettings}
            onClose={() => setShowSettings(false)}
          />
        )}
      </Suspense>
      </div>
    </SelectedTimeProvider>
    </ErrorBoundary>
  );
}

export default App;
