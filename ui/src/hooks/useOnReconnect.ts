import { useEffect } from 'react';

/** Asks again when the network comes back, while `active`. */
export function useOnReconnect(active: boolean, retry: () => void) {
  useEffect(() => {
    if (!active) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [active, retry]);
}
