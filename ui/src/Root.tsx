import { Suspense, lazy, useSyncExternalStore } from 'react';
import App from './App.tsx';
import { SavedPlaceCheck } from './components/LocationPicker/SavedPlaceCheck';
import { SkyWindowLoading } from './components/SkyWindow/SkyWindowLoading';

const SkyWindow = lazy(() => import('./components/SkyWindow/SkyWindow').then(m => ({ default: m.SkyWindow })));

const onHashChange = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
};

/** The sky window is the first page (#204), also at #sky-window; any other hash opens the calendar app. */
export function Root() {
  const hash = useSyncExternalStore(onHashChange, () => window.location.hash);
  if (hash !== '' && hash !== '#sky-window') return <SavedPlaceCheck><App /></SavedPlaceCheck>;
  return <Suspense fallback={<SkyWindowLoading />}><SkyWindow /></Suspense>;
}
