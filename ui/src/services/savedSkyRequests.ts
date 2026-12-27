// The two requests the sky view makes, each through the saved-data store.
import { panchangamApiClient } from './api/panchangamApiClient';
import { liveOrSaved, type SavedFrom, type SavedSpan } from './savedSky';
import { fetchSkyViewSeries, type SkySnapshot, type SkyViewSeriesRequest } from './skyViewApi';
import type { GetPanchangamRequest, PanchangamData } from '../types/panchangam';

const span = (saved: SavedFrom | undefined, from?: string, to?: string): SavedSpan | undefined =>
  saved && from && to ? { ...saved, from: Date.parse(from), to: Date.parse(to) } : undefined;

export async function skySeries(request: SkyViewSeriesRequest): Promise<{ snapshots: SkySnapshot[]; saved?: SavedSpan }> {
  const { data, saved } = await liveOrSaved('sky', request,
    [request.start.toISOString(), request.count, request.stepMinutes], () => fetchSkyViewSeries(request));
  return { snapshots: data, saved: span(saved, data[0].timestamp, data[data.length - 1].timestamp) };
}

export async function panchangamDay(request: GetPanchangamRequest): Promise<{ day: PanchangamData; saved?: SavedSpan }> {
  const { date, region, calculation_method, locale, latitude, longitude, timezone = 'UTC', personal } = request;
  const { data, saved } = await liveOrSaved('day', { latitude, longitude, timezone, personal },
    [date, region ?? '', calculation_method ?? '', locale ?? ''],
    () => panchangamApiClient.getPanchangam(request),
    // offline, the API client answers with a placeholder day that has no muhurtas
    day => Boolean(day.muhurtas?.length));
  return { day: data, saved: span(saved, data.muhurtas?.[0]?.start, data.muhurtas?.[data.muhurtas.length - 1]?.end) };
}
