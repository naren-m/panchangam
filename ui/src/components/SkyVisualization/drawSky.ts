// The three.js picture of one moment. World units are pixels of a SIZE x SIZE square, y down.
import {
  BufferGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, PlaneGeometry,
  RingGeometry, Scene, Shape, ShapeGeometry, Vector2,
} from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import type { Observer } from '../../types/skyVisualization';
import type { GrahaId } from '../../utils/jyotishaChart';
import { altAzToScene, elongationOf, litOutline, nakshatraPoints, skyObjects } from './skyScene';

export const SIZE = 360;
export const DIM_OPACITY = 0.35;

const COLORS: Partial<Record<GrahaId, number>> = {
  sun: 0xffdd00, moon: 0xffffff, mercury: 0xb8b8b8, venus: 0xffc649,
  mars: 0xff6347, jupiter: 0xdaa520, saturn: 0xf4e0b8,
};

export const radiusOf = (id: GrahaId) => (id === 'sun' || id === 'moon' ? 9 : 5);

export const place = (p: { azimuth: number; altitude: number }) => altAzToScene(p.azimuth, p.altitude, SIZE, SIZE);

type Point = { x: number; y: number };

// Kept for the life of the page: disposing them would make three.js compile the shader again on every draw.
const materials = new Map<string, MeshBasicMaterial>();

function paint(color: number, opacity = 1): MeshBasicMaterial {
  const key = `${color}/${opacity}`;
  const material = materials.get(key)
    ?? new MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, side: DoubleSide });
  materials.set(key, material);
  return material;
}

/** A straight level or upright line, centred on x,y. */
function bar(x: number, y: number, width: number, height: number, color: number, opacity = 1): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height), paint(color, opacity));
  mesh.position.set(x, y, 0);
  return mesh;
}

/** A thick polyline. A piece that leaves one side of the picture and enters the other is skipped. */
function stroke(points: Point[], width: number, color: number, opacity = 1): Mesh {
  const vertices: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length || Math.abs(b.x - a.x) > SIZE / 2) continue;
    const nx = (a.y - b.y) / length * width / 2;
    const ny = (b.x - a.x) / length * width / 2;
    vertices.push(
      a.x + nx, a.y + ny, 0, a.x - nx, a.y - ny, 0, b.x + nx, b.y + ny, 0,
      b.x + nx, b.y + ny, 0, a.x - nx, a.y - ny, 0, b.x - nx, b.y - ny, 0,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  return new Mesh(geometry, paint(color, opacity));
}

export interface SkyPicture {
  snapshot: SkySnapshot;
  observer: Observer;
  selected: GrahaId | null;
  grid: boolean;
}

export function drawSky({ snapshot, observer, selected, grid }: SkyPicture): Scene {
  const scene = new Scene();
  scene.background = new Color(0x0b1026);
  const add = (mesh: Mesh, name = '') => {
    mesh.name = name;
    mesh.renderOrder = scene.children.length;
    scene.add(mesh);
  };

  if (grid) {
    [1, 2, 4, 5].forEach(i => add(bar(SIZE / 2, i * SIZE / 6, SIZE, 1, 0x64748b, 0.4), 'grid'));
    [1, 2, 3, 4, 5, 6, 7].forEach(i => add(bar(i * SIZE / 8, SIZE / 2, 1, SIZE, 0x64748b, 0.4), 'grid'));
  }
  add(bar(SIZE / 2, SIZE / 2, SIZE, 2, 0x22c55e), 'horizon');

  const moonNakshatra = snapshot.bodies.find(b => b.id === 'moon')?.nakshatra;
  for (let n = 1; n <= 27; n++) {
    const points = nakshatraPoints(n, snapshot, observer).map(place);
    const current = n === moonNakshatra;
    add(stroke(points, current ? 7 : 2, current ? 0xf97316 : n % 2 ? 0xfacc15 : 0x60a5fa), `nakshatra-${n}`);
    const start = new Mesh(new CircleGeometry(2, 8), paint(0xffffff));
    start.position.set(points[0].x, points[0].y, 0);
    add(start);
  }

  const elongation = elongationOf(snapshot);
  for (const body of skyObjects(snapshot)) {
    const { x, y } = place(body.horizontal_coords);
    const opacity = body.is_visible ? 1 : DIM_OPACITY;
    const radius = radiusOf(body.id);
    const phased = body.id === 'moon' && elongation !== undefined;
    const disc = new Mesh(new CircleGeometry(radius, 32), paint(phased ? 0x3f4660 : COLORS[body.id]!, opacity));
    disc.position.set(x, y, 0);
    add(disc, body.id);
    if (phased) {
      const outline = litOutline(elongation, radius, observer.latitude < 0).map(([px, py]) => new Vector2(px, py));
      const lit = new Mesh(new ShapeGeometry(new Shape(outline)), paint(COLORS.moon!, opacity));
      lit.position.set(x, y, 0);
      add(lit, 'moon-lit');
    }
    if (body.id === selected) {
      const ring = new Mesh(new RingGeometry(radius + 3, radius + 5, 32), paint(0xf97316));
      ring.position.set(x, y, 0);
      add(ring, 'selected');
    }
  }
  return scene;
}
