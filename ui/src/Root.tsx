import { Suspense, lazy, useRef, useSyncExternalStore } from 'react';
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
  // Whose birth sky is open. Kept here and never in the address, so a birth cannot end up in the history or a shared link.
  const birth = useRef<string>();
  const openBirthSky = (id: string) => {
    birth.current = id;
    window.location.hash = '#sky-window';
    window.scrollTo?.(0, 0);
  };
  if (hash !== '' && hash !== '#sky-window') return <SavedPlaceCheck><App onBirthSky={openBirthSky} /></SavedPlaceCheck>;
  return (
    <Suspense fallback={<SkyWindowLoading />}>
      <SkyWindow openBirth={birth.current} onBirth={id => { birth.current = id; }} />
    </Suspense>
  );
}
