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

/** The first eclipse whose middle is after `after`. */
export async function fetchNextEclipse(after: number): Promise<Eclipse> {
  const params = new URLSearchParams({ after: new Date(after).toISOString().slice(0, 19) + 'Z', count: '1' });
  const data = await getSkyView(`${getApiBaseUrl()}/api/v1/eclipses?${params}`) as { eclipses?: Eclipse[] };
  if (!data?.eclipses?.[0]) throw new Error('The eclipse service sent an unreadable answer. Try again later.');
  return data.eclipses[0];
}
