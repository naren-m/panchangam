// Where the bodies, stars and labels of one moment go. Shared by the three.js drawing and the text over it.
import { BACKGROUND_STARS, NAKSHATRA_STARS } from '../../data/stars';
import type { SkySnapshot } from '../../services/skyViewApi';
import type { Observer } from '../../types/skyVisualization';
import { nakshatraName, type GrahaId } from '../../utils/jyotishaChart';
import { starOpacity } from './skyColor';
import { altAzToScene, nakshatraPoints, skyObjects } from './skyScene';
import { starHorizontal } from './starPosition';

export const SIZE = 360;
/** Label text, in the units of the picture. The page scales it with the picture. */
export const FONT_SIZE = 10;
const LABEL_HEIGHT = 13;
const CHARACTER_WIDTH = 6.2;

export const radiusOf = (id: GrahaId) => (id === 'moon' ? 13 : id === 'sun' ? 9 : 5);

/** The middle of the picture is south, or north for an observer south of the equator. */
export const place = (p: { azimuth: number; altitude: number }, southern = false) =>
  altAzToScene(p.azimuth + (southern ? 180 : 0), p.altitude, SIZE, SIZE);

/** A rectangle given by its centre. */
export interface Box { x: number; y: number; width: number; height: number }

export const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;

export const square = (x: number, y: number, radius: number): Box => ({ x, y, width: 2 * radius, height: 2 * radius });

export interface Label extends Box { key: string; text: string }

interface LabelRequest {
  key: string;
  text: string;
  x: number;
  y: number;
  /** Radius of the mark the label names; 0 lets the label sit on the point itself. */
  radius: number;
}

/**
 * Gives each label, in order of importance, the first spot near its mark that is inside the picture and
 * covers neither a body nor an earlier label. A label with no free spot is left out.
 */
export function placeLabels(requests: LabelRequest[], bodies: Box[]): Label[] {
  const taken = [...bodies];
  return requests.flatMap(({ key, text, x, y, radius }) => {
    const width = text.length * CHARACTER_WIDTH + 6;
    const height = LABEL_HEIGHT;
    const inside = (value: number, size: number) => Math.min(SIZE - size / 2, Math.max(size / 2, value));
    const spots: [number, number][] = radius ? [] : [[x, y]];
    for (let ring = 0; ring < 5; ring++) {
      const across = radius + width / 2 + 1 + ring * LABEL_HEIGHT;
      const down = radius + height / 2 + 1 + ring * LABEL_HEIGHT;
      spots.push(
        [x, y + down], [x, y - down], [x + across, y], [x - across, y],
        [x + across, y + down], [x - across, y + down], [x + across, y - down], [x - across, y - down],
      );
    }
    for (const [sx, sy] of spots) {
      const box = { x: inside(sx, width), y: inside(sy, height), width, height };
      if (!taken.some(other => overlaps(box, other))) {
        taken.push(box);
        return [{ key, text, ...box }];
      }
    }
    return [];
  });
}

export interface PlacedStar { x: number; y: number; radius: number; above: boolean; current: boolean; name: string }

export interface SkyLayoutOptions { bodyNames?: boolean; numbers?: boolean }

export function skyLayout(
  snapshot: SkySnapshot, observer: Observer, { bodyNames = true, numbers = true }: SkyLayoutOptions = {},
) {
  const time = new Date(snapshot.timestamp);
  const southern = observer.latitude < 0;
  const at = (p: { azimuth: number; altitude: number }) => place(p, southern);

  const bodies = skyObjects(snapshot).map(body => ({ ...body, ...at(body.horizontal_coords), radius: radiusOf(body.id) }));
  const moonNakshatra = bodies.find(body => body.id === 'moon')?.nakshatra;
  const sunAltitude = snapshot.bodies.find(body => body.id === 'sun')?.horizontal_coords.altitude ?? -90;
  const opacity = starOpacity(sunAltitude);

  const stars: PlacedStar[] = opacity === 0 ? [] : [...NAKSHATRA_STARS, ...BACKGROUND_STARS].map(star => {
    const position = starHorizontal(star, snapshot.local_sidereal_time, observer.latitude, time);
    const current = 'number' in star && star.number === moonNakshatra;
    const radius = Math.min(3.2, Math.max(0.7, 2.6 - 0.4 * star.magnitude));
    return { ...at(position), radius: current ? 4 : radius, above: position.altitude >= 0, current, name: star.name };
  });
  const moonStar = stars.find(star => star.current);

  const requests: LabelRequest[] = [];
  if (bodyNames) bodies.forEach(b => requests.push({ key: b.id, text: b.short, x: b.x, y: b.y, radius: b.radius }));
  if (moonStar) requests.push({ key: 'moon-star', text: moonStar.name, x: moonStar.x, y: moonStar.y, radius: moonStar.radius });
  const arc = (n: number) => at(nakshatraPoints(n, snapshot, observer, 2)[1]);
  if (moonNakshatra) {
    requests.push({
      key: `nakshatra-${moonNakshatra}`, text: `${moonNakshatra} ${nakshatraName(moonNakshatra)}`,
      ...arc(moonNakshatra), radius: 0,
    });
  }
  ['N', 'E', 'S', 'W'].forEach((text, i) => requests.push({ key: text, text, ...at({ azimuth: i * 90, altitude: 0 }), radius: 0 }));
  for (let n = 1; numbers && n <= 27; n++) {
    if (n !== moonNakshatra) requests.push({ key: `nakshatra-${n}`, text: String(n), ...arc(n), radius: 0 });
  }

  const marks = bodies.map(b => square(b.x, b.y, b.radius + 1));
  if (moonStar) marks.push(square(moonStar.x, moonStar.y, moonStar.radius + 2));

  return { bodies, stars, moonStar, sunAltitude, starOpacity: opacity, labels: placeLabels(requests, marks) };
}
