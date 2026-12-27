import { Suspense, lazy, useSyncExternalStore } from 'react';
import App from './App.tsx';

const SkyWindow = lazy(() => import('./components/SkyWindow/SkyWindow').then(m => ({ default: m.SkyWindow })));

const onHashChange = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
};

/** The first page, or the sky window at #sky-window while it is being built (#204). */
export function Root() {
  const hash = useSyncExternalStore(onHashChange, () => window.location.hash);
  if (hash !== '#sky-window') return <App />;
  return <Suspense fallback={null}><SkyWindow /></Suspense>;
}
