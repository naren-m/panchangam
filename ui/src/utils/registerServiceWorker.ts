/** The offline app shell (public/sw.js). Production builds only: in development it would serve stale files. */
export function registerServiceWorker(production: boolean) {
  if (!production || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .catch((error: unknown) => console.error('Offline mode is not available:', error));
  }, { once: true });
}
