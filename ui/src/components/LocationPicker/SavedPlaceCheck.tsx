import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { correctSavedPlace, replaceSavedPlace, uncheckedPlace, type ZoneCheck } from '../../services/settingsStorage';

const LocationSelector = lazy(() => import('./LocationSelector').then(module => ({ default: module.LocationSelector })));

const BUTTON = 'mt-4 rounded-lg bg-orange-500 px-4 py-2 text-white hover:bg-orange-600';

/** Shows the app only once the saved place has a known time zone, so no time comes from an old guess (#290). */
export function SavedPlaceCheck({ children }: { children: ReactNode }) {
  const [place] = useState(uncheckedPlace);
  const [state, setState] = useState<ZoneCheck | 'checking'>(place ? 'checking' : 'done');
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    if (!place) return;
    let current = true;
    void correctSavedPlace().then(result => { if (current) setState(result); });
    return () => { current = false; };
  }, [place]);

  if (!place || state === 'done') return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50 to-yellow-50 p-4">
      <div role="status" className="max-w-md rounded-lg bg-white p-6 text-center text-gray-700 shadow-lg">
        {state === 'checking' && <p>Checking the time zone of {place.name}...</p>}
        {state === 'unknown' && (
          <>
            <p>The time zone of {place.name} is not known, so its times cannot be shown.</p>
            <button type="button" className={BUTTON} onClick={() => setChoosing(true)}>Choose another place</button>
          </>
        )}
        {state === 'failed' && (
          <>
            <p>The time zone of {place.name} could not be checked, so its times are not shown.</p>
            <button type="button" className={BUTTON} onClick={() => window.location.reload()}>Try again</button>
          </>
        )}
      </div>
      {choosing && (
        <Suspense fallback={null}>
          <LocationSelector
            currentLocation={place}
            onLocationSelect={location => setState(replaceSavedPlace(location))}
            onClose={() => setChoosing(false)}
          />
        </Suspense>
      )}
    </main>
  );
}
