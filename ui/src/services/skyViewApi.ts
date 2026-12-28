// Sky View API Service
// Fetches real-time planetary positions from the backend

import { CelestialObject } from '../types/skyVisualization';
import { formatDateForApi } from '../utils/dateHelpers';

interface BackendEclipticCoordinates {
  longitude: number;
  latitude: number;
  distance?: number;
}

interface BackendEquatorialCoordinates {
  right_ascension: number;
  declination: number;
  distance?: number;
}

interface BackendHorizontalCoordinates {
  azimuth: number;
  altitude: number;
  distance?: number;
}

interface BackendCelestialBody {
  id: string;
  name: string;
  type: CelestialObject['type'];
  ecliptic_coords: BackendEclipticCoordinates;
  equatorial_coords?: BackendEquatorialCoordinates;
  horizontal_coords?: BackendHorizontalCoordinates;
  magnitude: number;
  color?: string;
  sanskrit_name?: string;
  hindi_name?: string;
  is_visible?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SkyViewRequest {
  date?: Date;
  time?: string;
  latitude: number;
  longitude: number;
  altitude?: number;
  timezone?: string;
}

export interface SkyViewResponse {
  timestamp: string;
  observer: {
    latitude: number;
    longitude: number;
    altitude: number;
    timezone: string;
  };
  bodies: BackendCelestialBody[];
  visible_bodies: CelestialObject[];
  julian_day: number;
  local_sidereal_time: number;
}

// Get API base URL from environment or default to current origin
export const getApiBaseUrl = (): string => {
  // Check for explicit environment variable first
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  // In browser, use current origin (nginx proxies /api/ to gateway)
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:8080';
};

/**
 * Fetches sky view data from the backend API
 * @param request Sky view request parameters
 * @returns Promise with sky view response
 */
export const fetchSkyView = async (request: SkyViewRequest): Promise<SkyViewResponse> => {
  const apiBaseUrl = getApiBaseUrl();

  // Build query parameters
  const params = new URLSearchParams({
    lat: request.latitude.toString(),
    lng: request.longitude.toString(),
  });

  if (request.date) {
    const dateStr = formatDateForApi(request.date);
    params.append('date', dateStr);

    if (request.time) {
      params.append('time', request.time);
    } else {
      // Add time from Date object
      const hours = request.date.getHours().toString().padStart(2, '0');
      const minutes = request.date.getMinutes().toString().padStart(2, '0');
      const seconds = request.date.getSeconds().toString().padStart(2, '0');
      params.append('time', `${hours}:${minutes}:${seconds}`);
    }
  }

  if (request.altitude !== undefined) {
    params.append('alt', request.altitude.toString());
  }

  if (request.timezone) {
    params.append('tz', request.timezone);
  }

  return await getSkyView(`${apiBaseUrl}/api/v1/sky-view?${params.toString()}`) as SkyViewResponse;
};

export async function getSkyView(url: string, cache?: RequestCache): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    cache,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    // the status tells the saved-data store a refused request from a lost network
    throw Object.assign(
      new Error(errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`),
      { status: response.status },
    );
  }

  return response.json();
}

export interface SiderealPosition {
  sidereal_longitude: number;
  sign: number;
  nakshatra: number;
  pada: number;
  retrograde: boolean;
}

export interface SkyBody extends SiderealPosition {
  id: string;
  /** Tropical degrees. */
  ecliptic_coords: { longitude: number; latitude: number };
  /** Degrees; azimuth runs from north through east. */
  horizontal_coords: { azimuth: number; altitude: number };
  is_visible: boolean;
}

/** One moment of a sky view series: the parts of the response the Planets page reads. */
export interface SkySnapshot {
  timestamp: string;
  /** Degrees, for the observer's longitude. */
  local_sidereal_time: number;
  ayanamsa: { name: string; degrees: number };
  bodies: SkyBody[];
  nodes: { rahu: SiderealPosition; ketu: SiderealPosition };
  lagna?: { sidereal_longitude: number; sign: number };
  lagna_unavailable_reason?: string;
  /** The Sun and Moon by the old book's method, sidereal degrees. For comparison only. */
  surya_siddhanta?: {
    sun_longitude: number;
    moon_longitude: number;
    mean_sun_longitude: number;
    mean_moon_longitude: number;
  };
  /** This day's tithi changes in the sky, each with the book's time. Null when they could not be found. */
  tithi_changes?: TithiChange[] | null;
}

export interface TithiChange {
  /** The multiple of 12° that the Moon minus Sun passes. */
  boundary_degrees: number;
  sky_time: string;
  book_time: string;
}

export interface SkyViewSeriesRequest {
  latitude: number;
  longitude: number;
  timezone: string;
  start: Date;
  /** 1 to 288 snapshots. */
  count: number;
  stepMinutes: number;
  /** A birth sky: the browser keeps no copy of the answer. */
  personal?: boolean;
}

/** Fetches many moments in one request. The API reads date and time as UTC. */
export const fetchSkyViewSeries = async (request: SkyViewSeriesRequest): Promise<SkySnapshot[]> => {
  const iso = request.start.toISOString();
  const params = new URLSearchParams({
    lat: request.latitude.toString(),
    lng: request.longitude.toString(),
    tz: request.timezone,
    date: iso.slice(0, 10),
    time: iso.slice(11, 19),
    count: request.count.toString(),
    step_minutes: request.stepMinutes.toString(),
  });
  const data = await getSkyView(`${getApiBaseUrl()}/api/v1/sky-view?${params.toString()}`, request.personal ? 'no-store' : undefined) as { snapshots?: SkySnapshot[] };
  if (!data?.snapshots?.length || !data.snapshots[0].nodes) {
    throw new Error('The sky view service sent an unreadable answer. Try again later.');
  }
  return data.snapshots;
};

/**
 * Converts backend celestial body format to frontend format
 * @param backendBody Backend celestial body
 * @returns Frontend celestial object
 */
export const convertToFrontendFormat = (backendBody: BackendCelestialBody): CelestialObject => {
  return {
    id: backendBody.id,
    name: backendBody.name,
    type: backendBody.type,
    coordinates: {
      ecliptic: {
        longitude: backendBody.ecliptic_coords.longitude,
        latitude: backendBody.ecliptic_coords.latitude,
        distance: backendBody.ecliptic_coords.distance,
      },
      equatorial: backendBody.equatorial_coords ? {
        rightAscension: backendBody.equatorial_coords.right_ascension,
        declination: backendBody.equatorial_coords.declination,
        distance: backendBody.equatorial_coords.distance,
      } : undefined,
      horizontal: backendBody.horizontal_coords ? {
        azimuth: backendBody.horizontal_coords.azimuth,
        altitude: backendBody.horizontal_coords.altitude,
        distance: backendBody.horizontal_coords.distance,
      } : undefined,
    },
    magnitude: backendBody.magnitude,
    color: backendBody.color,
    size: calculateSizeFromMagnitude(backendBody.magnitude),
    metadata: {
      sanskritName: backendBody.sanskrit_name,
      hindiName: backendBody.hindi_name,
      isVisible: backendBody.is_visible,
      ...backendBody.metadata,
    },
  };
};

/**
 * Calculate visual size from magnitude
 * Brighter objects (lower magnitude) appear larger
 */
function calculateSizeFromMagnitude(magnitude: number): number {
  if (magnitude < -10) {
    // Sun
    return 5;
  } else if (magnitude < 0) {
    // Bright planets and moon
    return 4;
  } else if (magnitude < 2) {
    // Visible planets
    return 2.5;
  } else if (magnitude < 4) {
    return 1.5;
  } else if (magnitude < 6) {
    return 1;
  } else {
    return 0.5;
  }
}

/**
 * Validates latitude value
 */
export const isValidLatitude = (lat: number): boolean => {
  return !isNaN(lat) && lat >= -90 && lat <= 90;
};

/**
 * Validates longitude value
 */
export const isValidLongitude = (lng: number): boolean => {
  return !isNaN(lng) && lng >= -180 && lng <= 180;
};
