import type { Settings } from '../types/panchangam';

const STORAGE_KEY = 'panchangam_calendar_system';
const SYSTEMS: NonNullable<Settings['calendar_system']>[] = ['purnimanta', 'amanta', 'solar', 'lunar'];

/** The saved choice, or undefined when there is none, it is not a known system, or storage is blocked. */
export function loadCalendarSystem(): Settings['calendar_system'] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return SYSTEMS.find(system => system === stored);
  } catch {
    return undefined;
  }
}

export function saveCalendarSystem(system: NonNullable<Settings['calendar_system']>): void {
  try {
    localStorage.setItem(STORAGE_KEY, system);
  } catch {
    return;
  }
}
