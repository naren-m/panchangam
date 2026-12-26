// Saved birthdays live only in this browser. Nothing here logs or sends them.
export const STORAGE_KEY = 'panchangam.birthdays.v1';
const VERSION = 1;

export interface BirthPlace {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface SavedPerson {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  birthTime?: string; // HH:MM
  place: BirthPlace;
}

const BLOCKED = 'Your browser is blocking storage on this device, so birthdays cannot be saved or read.';
const FULL = 'Storage on this device is full, so the change was not saved. Free some space and try again.';
const DAMAGED = 'The saved list on this device is damaged and could not be read. Use "Delete all" to start again.';

export function isValidTimezone(timezone: string): boolean {
  if (!/^[A-Za-z]/.test(timezone)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function isValidBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return year >= 1900 && date.getMonth() === month - 1 && date.getDate() === day && date <= new Date();
}

const inRange = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;

/** Returns why a person cannot be saved, or null when it can. */
export function personProblem(person: SavedPerson): string | null {
  if (!person.name.trim()) return 'Enter a name.';
  if (!isValidBirthDate(person.birthDate)) return 'Enter a birth date from 1900 up to today.';
  if (person.birthTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(person.birthTime)) return 'Enter the birth time as HH:MM.';
  if (!inRange(person.place.latitude, 90)) return 'Latitude must be a number from -90 to 90.';
  if (!inRange(person.place.longitude, 180)) return 'Longitude must be a number from -180 to 180.';
  if (!isValidTimezone(person.place.timezone)) return 'Enter a time zone such as Asia/Kolkata.';
  return null;
}

function toPerson(value: unknown): SavedPerson {
  const raw = value as Partial<SavedPerson> | null;
  const place = raw?.place;
  if (
    !raw || !place ||
    typeof raw.id !== 'string' || !raw.id ||
    typeof raw.name !== 'string' ||
    typeof raw.birthDate !== 'string' ||
    (raw.birthTime !== undefined && typeof raw.birthTime !== 'string') ||
    typeof place.name !== 'string' ||
    typeof place.timezone !== 'string'
  ) {
    throw new Error('invalid person');
  }
  // Copy only the known fields.
  const person: SavedPerson = {
    id: raw.id,
    name: raw.name,
    birthDate: raw.birthDate,
    ...(raw.birthTime ? { birthTime: raw.birthTime } : {}),
    place: { name: place.name, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone },
  };
  if (personProblem(person)) throw new Error('invalid person');
  return person;
}

export function serializePeople(people: SavedPerson[]): string {
  return JSON.stringify({ version: VERSION, people });
}

/** Parses a stored or imported list. Throws when any part of it is not valid. */
export function parsePeople(text: string): SavedPerson[] {
  const data = JSON.parse(text) as { version?: unknown; people?: unknown } | null;
  if (data?.version !== VERSION || !Array.isArray(data.people)) throw new Error('invalid list');
  return data.people.map(toPerson);
}

export function loadPeople(): { people: SavedPerson[]; error: string | null } {
  let text: string | null;
  try {
    text = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { people: [], error: BLOCKED };
  }
  if (text === null) return { people: [], error: null };
  try {
    return { people: parsePeople(text), error: null };
  } catch {
    return { people: [], error: DAMAGED };
  }
}

function writeError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' ? FULL : BLOCKED;
}

/** Returns an error message, or null when the list was saved. */
export function storePeople(people: SavedPerson[]): string | null {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializePeople(people));
    return null;
  } catch (error) {
    return writeError(error);
  }
}

export function clearPeople(): string | null {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  } catch (error) {
    return writeError(error);
  }
}
