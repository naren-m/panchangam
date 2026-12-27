// Dark ("Observatory") or light ("Atlas"): the device's choice until the button is used.
import { useEffect, useState } from 'react';
import type { Look } from './spaceScene';

const KEY = 'mode';
const LIGHT = '(prefers-color-scheme:light)';

function saved(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function useLook() {
  const [picked, setPicked] = useState(saved);
  const [deviceLight, setDeviceLight] = useState(() => Boolean(window.matchMedia?.(LIGHT)?.matches));

  useEffect(() => {
    const query = window.matchMedia?.(LIGHT);
    const changed = () => setDeviceLight(query!.matches);
    query?.addEventListener?.('change', changed);
    return () => query?.removeEventListener?.('change', changed);
  }, []);

  const light = picked ? picked === 'light' : deviceLight;
  const toggle = () => {
    const next = light ? 'dark' : 'light';
    setPicked(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // storage is blocked: the choice lasts until the page closes
    }
  };
  const look: Look = light ? 'atlas' : 'obs';
  return { light, look, toggle };
}
