// How the sky looks for a given altitude of the Sun.

/** Sun altitude, then the sky's red, green and blue. Between two rows the color is blended. */
const STOPS: [number, number, number, number][] = [
  [0, 0x2f, 0x6f, 0xbd], // day
  [-6, 0x54, 0x4a, 0x86], // dusk
  [-12, 0x24, 0x2a, 0x55],
  [-18, 0x0b, 0x10, 0x26], // night
];

export const GROUND_COLOR = 0x3b3024;

/** The sky color as 0xRRGGBB: day blue above the horizon, night below -18°. */
export function skyColor(sunAltitude: number): number {
  const altitude = Math.min(0, Math.max(-18, sunAltitude));
  const next = STOPS.findIndex(([stop]) => stop <= altitude);
  const [high, ...from] = STOPS[Math.max(0, next - 1)];
  const [low, ...to] = STOPS[next];
  const share = high === low ? 0 : (high - altitude) / (high - low);
  return from.reduce((color, channel, i) => color * 256 + Math.round(channel + (to[i] - channel) * share), 0);
}

/** 0 by day, rising through dusk to 1 when the Sun is 12° below the horizon. In steps of 0.05. */
export function starOpacity(sunAltitude: number): number {
  return Math.round(Math.min(1, Math.max(0, -sunAltitude / 12)) * 20) / 20;
}
