// The gateway's coming eclipses (/api/v1/eclipses). All times are UTC.
import { getApiBaseUrl, getSkyView } from './skyViewApi';

export interface Eclipse {
  body: 'sun' | 'moon';
  kind: 'total' | 'annular' | 'partial';
  /** For the Sun, the first to the last touch of the Moon's shadow on the Earth; for the Moon, its time in the umbra. */
  start: string;
  middle: string;
  end: string;
  /** Where the Sun's eclipse is deepest; null for the Moon, and when the middle of the shadow misses the Earth. */
  deepest: { latitude: number; longitude: number } | null;
}

/** What one place sees while the Sun or Moon is up there. */
export interface LocalEclipse {
  visible: boolean;
  /** The largest part covered, 0 to 1. */
  fraction: number;
  /** These three are there when it is visible. */
  start?: string;
  middle?: string;
  end?: string;
}

/** An eclipse as one place has it. */
export interface ComingEclipse extends Eclipse {
  local: LocalEclipse;
  /** The API's city that sees the most of it. Absent when none of its cities sees it. */
  best_place?: { name: string; latitude: number; longitude: number };
}

/** The eclipses whose middle is after `after`, in order, each with what the place sees of it. */
export async function fetchComingEclipses(
  after: number, { latitude, longitude }: { latitude: number; longitude: number }, count = 8,
): Promise<ComingEclipse[]> {
  const params = new URLSearchParams({
    after: new Date(after).toISOString().slice(0, 19) + 'Z', count: String(count), lat: String(latitude), lng: String(longitude),
  });
  const data = await getSkyView(`${getApiBaseUrl()}/api/v1/eclipses?${params}`) as { eclipses?: ComingEclipse[] };
  if (!data?.eclipses?.[0]?.local) throw new Error('The eclipse service sent an unreadable answer. Try again later.');
  return data.eclipses;
}
