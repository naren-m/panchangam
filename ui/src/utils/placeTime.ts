// Times in the selected place's zone. Nothing here reads the browser's zone:
// a time is read through the IANA name, or from the offset in the RFC 3339 text.

export interface PlaceClock {
  /** IANA zone name from the API response. */
  timeZone?: string;
  /** Offset in minutes, taken from an RFC 3339 string, used when there is no zone name. */
  offsetMinutes?: number;
  /** Selected date, YYYY-MM-DD, local to the place. */
  baseDate: string;
}

const ISO_LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/;
const MS_PER_DAY = 86_400_000;

export function offsetMinutesOf(iso?: string): number | undefined {
  if (!iso) return undefined;
  if (/Z$/.test(iso)) return 0;
  const m = /([+-])(\d{2}):?(\d{2})$/.exec(iso);
  if (!m) return undefined;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

function utcDay(dateKey: string): number {
  const [y, mo, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, mo - 1, d) / MS_PER_DAY;
}

function minutesFromMs(ms: number, clock: PlaceClock): number | null {
  if (clock.timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: clock.timeZone,
        hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      }).formatToParts(new Date(ms));
      const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
      const day = utcDay(`${get('year')}-${get('month')}-${get('day')}`);
      return (day - utcDay(clock.baseDate)) * 1440 + Number(get('hour')) * 60 + Number(get('minute'));
    } catch {
      // Unknown zone name: fall through to the offset.
    }
  }
  if (clock.offsetMinutes === undefined) return null;
  const local = new Date(ms + clock.offsetMinutes * 60_000);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) / MS_PER_DAY;
  return (day - utcDay(clock.baseDate)) * 1440 + local.getUTCHours() * 60 + local.getUTCMinutes();
}

/** Minutes from local midnight of the selected date; below 0 or above 1440 for other dates. */
export function minutesFromIso(iso: string, clock: PlaceClock): number | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const viaZone = clock.timeZone ? minutesFromMs(ms, clock) : null;
  if (viaZone !== null) return viaZone;
  const m = ISO_LOCAL.exec(iso);
  if (!m) return null;
  return (utcDay(m[1]) - utcDay(clock.baseDate)) * 1440 + Number(m[2]) * 60 + Number(m[3]);
}

export function minutesFromNow(nowMs: number, clock: PlaceClock): number | null {
  return minutesFromMs(nowMs, clock);
}

/** "HH:MM" or "HH:MM:SS" wall time, or a full RFC 3339 time. */
export function minutesFromClockText(text: string, clock: PlaceClock): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text.trim());
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return minutesFromIso(text, clock);
}

export function formatDayMinutes(minutes: number, format: '12' | '24'): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  if (format === '24') return `${String(h).padStart(2, '0')}:${mm}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** "9:48 AM", "3:12 AM tomorrow", or "3:12 AM yesterday"; null when the time can't be read. */
export function describeTime(iso: string, clock: PlaceClock, format: '12' | '24'): string | null {
  const minutes = minutesFromIso(iso, clock);
  if (minutes === null) return null;
  const dayShift = Math.floor(minutes / 1440);
  const time = formatDayMinutes(minutes, format);
  if (dayShift === 0) return time;
  if (dayShift === 1) return `${time} tomorrow`;
  if (dayShift === -1) return `${time} yesterday`;
  return `${time} (${dayShift > 0 ? '+' : ''}${dayShift} days)`;
}

export function buildClock(data: { date: string; timezone?: string; limb_intervals?: { start: string }[] }): PlaceClock {
  return {
    timeZone: data.timezone || undefined,
    offsetMinutes: offsetMinutesOf(data.limb_intervals?.[0]?.start),
    baseDate: data.date,
  };
}

/**
 * How far the zone's clock is ahead of UTC at `ms`, in milliseconds. It counts seconds,
 * because clocks of about 1900 kept local mean time: Kolkata was 5:21:10 ahead.
 */
export function zoneOffset(timeZone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(ms);
  const get = (type: string) => Number(parts.find(part => part.type === type)!.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
    - Math.floor(ms / 1000) * 1000;
}

/**
 * The moments when the zone's clock read `clock` (HH:MM) on `date`, by the rules of that time.
 * Most often one. Two when the clocks went back over it, none when they skipped it.
 */
export function instantsAt(timeZone: string, date: string, clock: string): number[] {
  const wall = Date.parse(`${date}T${clock}:00Z`);
  const offsets = new Set([-MS_PER_DAY, MS_PER_DAY].map(days => zoneOffset(timeZone, wall + days)));
  return [...offsets].map(offset => wall - offset)
    .filter(ms => ms + zoneOffset(timeZone, ms) === wall)
    .sort((a, b) => a - b);
}

/** The first moment of a calendar date in the zone. Where the clocks skip midnight, that is when they do. */
export function startOfDay(timeZone: string, date: string): number {
  const wall = Date.parse(`${date}T00:00:00Z`);
  return instantsAt(timeZone, date, '00:00')[0] ?? wall - zoneOffset(timeZone, wall - MS_PER_DAY);
}
