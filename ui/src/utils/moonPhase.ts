import { PanchangamData } from '../types/panchangam';

export interface MoonPhase {
  phaseName: string;
  illumination: number | null;
}

/** Reads the day's MOON_PHASE event: "Moon Phase: Full Moon (95.3% illuminated)". */
export const getMoonPhase = (data: PanchangamData): MoonPhase | null => {
  const event = data.events.find(e => e.event_type === 'MOON_PHASE');
  if (!event) return null;

  const match = event.name.match(/Moon Phase: (.+?) \((.+?)% illuminated\)/);
  if (match) {
    return { phaseName: match[1], illumination: parseFloat(match[2]) };
  }
  return { phaseName: event.name.replace('Moon Phase: ', ''), illumination: null };
};
