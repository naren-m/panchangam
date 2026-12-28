import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Vector3, type LineBasicMaterial, type LineSegments, type Mesh, type MeshBasicMaterial, type PerspectiveCamera, type Scene,
  type ShaderMaterial,
} from 'three';
import { createGroundScene } from './groundScene';
import {
  PLACES, RASHIS, aimAt, altaz, dirE, frameAt, moonAndRashi, nakshatraIndex, NAKSHATRAS, rashiIndex, skyColours, type SkyMoment,
} from './skyMath';
import month from './skyMonthMilpitas.fixture.json';

const drawn = vi.hoisted(() => ({ scene: null as unknown, camera: null as unknown }));
// jsdom has no WebGL: keep the real scene and only record what would be rendered.
vi.mock('three', async importOriginal => ({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    setPixelRatio() {}
    getPixelRatio() { return 1; }
    setSize() {}
    setClearColor() {}
    render(scene: unknown, camera: unknown) { drawn.scene = scene; drawn.camera = camera; }
    dispose() {}
  },
}));

afterEach(() => { vi.restoreAllMocks(); });

/** A scene whose textures paint onto nothing. */
function open(width: number, height: number) {
  const paint: object = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
  const tags = document.createElement('div');
  const head = document.createElement('div');
  const picture = createGroundScene(document.createElement('canvas'), tags, head);
  picture.resize(width, height);
  return { tags, head, picture };
}

describe('the picture from space', () => {
  it('lights the Moon from the Sun, and names the angle, the rings and the paksha', () => {
    const { tags, picture } = open(1200, 760);
    const meshes = () => {
      const found: Mesh[] = [];
      (drawn.scene as Scene).traverse(object => { if ((object as Mesh).isMesh) found.push(object as Mesh); });
      return found;
    };
    const colour = (mesh: Mesh) => (mesh.material as MeshBasicMaterial).color?.getHex();
    const shown = () => [...tags.querySelectorAll('span')].filter(e => !e.hidden || e.textContent!.includes('Paksha'));
    const names = () => Object.fromEntries(shown().map(e => [e.textContent, e.className]));
    const moment: SkyMoment = { ms: Date.parse('2026-12-26T19:50:00Z'), sun: 275, moon: 134, moonLatitude: 1, ayanamsa: 24, rahu: 300, gast: 30 };
    const view = { place: PLACES[0], yaw: 0, pitch: 14, gfov: 76, see: false, look: 'obs' as const };

    for (const moon of [134, 20, 300]) {
      picture.draw({ ...view, moment: { ...moment, moon }, zoom: 1, space: true });
      const lit = meshes().find(m => (m.material as ShaderMaterial).uniforms?.soft?.value === .05)!;
      const towardSun = (lit.material as ShaderMaterial).uniforms.s.value;
      expect(towardSun.distanceTo(dirE(moment.sun))).toBeLessThan(1e-9);
      // the Sun is drawn in that direction
      const sun = meshes().find(m => colour(m) === 0xfff6e2)!;
      expect(sun.position.clone().normalize().distanceTo(towardSun)).toBeLessThan(1e-9);
    }

    picture.draw({ ...view, moment, zoom: 1, space: true });
    expect(names()).toMatchObject({ '219°': 'big', Ashlesha: '', Karka: '', Simha: 'dim', 'Shukla\nPaksha': 'dim', 'Krishna\nPaksha': '' });
    expect(tags.textContent).toContain('Purva Phalguni');
    expect(tags.textContent).not.toContain('North');
    // 219° is in the 19th slice: 18 full ones and the one filling, each gold
    expect(meshes().filter(m => colour(m) === 0xd9a06b)).toHaveLength(19 + 1);
    // the Moon's nakshatra and its rashi are lit alike
    expect(meshes().filter(m => colour(m) === 0xc98552)).toHaveLength(2);
    expect([...tags.querySelectorAll('span')].map(e => e.textContent)).toEqual(expect.arrayContaining(RASHIS));

    // the line from the Earth through the Moon (at 4.2) crosses both rings, which end at 9.3
    const moonLine = meshes().find(m => colour(m) === 0xe2e4e8)!;
    expect(moonLine.scale.z).toBeGreaterThan(9.3);

    // the other look paints the same slices with its own colours
    picture.draw({ ...view, moment, zoom: 1, space: true, look: 'atlas' });
    expect(meshes().filter(m => colour(m) === 0xd9d5cc)).toHaveLength(19 + 1);
    expect(meshes().filter(m => colour(m) === 0xb3475c)).toHaveLength(2);

    // what a tap reaches, and the names a keyboard can focus
    expect(new Set(picture.hits().map(h => h.verse).filter(Boolean))).toEqual(new Set(['moon', 'tithi', 'you']));
    expect(picture.hits().map(h => h.word)).toEqual(expect.arrayContaining(['Ashlesha', 'Shukla Paksha', 'Krishna Paksha', 'Purva Phalguni']));
    const focusable = [...tags.querySelectorAll('[tabindex]')].map(e => e.getAttribute('data-w'));
    expect(focusable).toContain('Ashlesha');
    expect(focusable).not.toContain(null);

    // a narrow stage names only the Moon's rashi
    picture.resize(390, 506);
    picture.draw({ ...view, moment, zoom: 1, space: true });
    const written = [...tags.querySelectorAll('span')].filter(e => !e.hidden).map(e => e.textContent!);
    expect(written.filter(text => RASHIS.includes(text))).toEqual(['Karka']);
    picture.resize(1200, 760);

    picture.draw({ ...view, moment: { ...moment, moon: 20 }, zoom: 1, space: true });
    expect(names()).toMatchObject({ '105°': 'big', 'Shukla\nPaksha': '', 'Krishna\nPaksha': 'dim' });

    picture.draw({ ...view, moment, zoom: 0, space: false });
    expect(tags.textContent).toContain('North');
    expect(shown().some(e => e.textContent!.includes('°'))).toBe(false);
    picture.dispose();
  });
});

describe('the constellations from the ground', () => {
  const night = Date.parse('2026-12-27T08:00:00Z'), noon = Date.parse('2026-12-26T20:00:00Z');
  // The Moon in Karka, high at midnight in Milpitas; at noon it is below the horizon.
  const sky = (ms: number): SkyMoment => ({
    ms, sun: 275, moon: 134, moonLatitude: 1, ayanamsa: 24.23, rahu: 299, gast: ms === night ? 217 : 37,
  });
  const found = (moment: SkyMoment, see: boolean, width: number, height: number) => {
    const aim = aimAt(altaz(moonAndRashi(moment), frameAt(PLACES[0], moment.gast)), width, height);
    return { place: PLACES[0], moment, see, zoom: 0, space: false, look: 'obs' as const, ...aim };
  };
  const written = (tags: HTMLElement) => [...tags.querySelectorAll('span')].filter(e => !e.hidden);

  it.each([
    ['at night', night, false, true],
    ['at night, seeing through', night, true, true],
    ['by day, seeing through', noon, true, true],
    ['by day', noon, false, false],
  ])('%s', (_, ms, see, stars) => {
    const { tags, picture } = open(390, 506);
    picture.draw(found(sky(ms), see, 390, 506));
    const names = written(tags).map(e => e.textContent!);
    const lines: LineSegments[] = [];
    (drawn.scene as Scene).traverse(o => { if (RASHIS.includes(o.name)) lines.push(o as LineSegments); });
    const opacity = (name: string) => (lines.find(l => l.name === name)!.material as LineBasicMaterial).opacity;

    expect(names.includes('Karka')).toBe(stars);
    expect(names.includes('in Ashlesha, in Karka')).toBe(stars);
    if (!stars) {
      expect(names.filter(n => [...RASHIS, ...NAKSHATRAS].some(word => n.includes(word)))).toEqual([]);
      expect(lines.map(l => (l.material as LineBasicMaterial).opacity)).toEqual(Array(12).fill(0));
      return;
    }
    expect(opacity('Karka')).toBeGreaterThan(2 * opacity('Simha'));
    expect(new Set(RASHIS.filter(r => r !== 'Karka').map(opacity)).size).toBe(1);
    // the neighbours are named in small letters
    const small = written(tags).filter(e => RASHIS.includes(e.textContent!) && e.textContent !== 'Karka');
    expect(small.length).toBeGreaterThan(0);
    expect(small.every(e => e.className === 'dim')).toBe(true);
    // each name with a meaning can be reached by keyboard and by a tap
    const words = [...tags.querySelectorAll('[tabindex]')].map(e => e.getAttribute('data-w'));
    expect(words).toEqual(expect.arrayContaining(['Ashlesha', 'Karka']));
    expect(picture.hits().map(h => h.word)).toEqual(expect.arrayContaining(['Ashlesha', 'Karka']));
    // drawing again leaves the same elements, so the keyboard keeps its place
    const part = tags.querySelector('em[data-w="Karka"]');
    picture.draw(found(sky(ms), see, 390, 506));
    expect(tags.querySelector('em[data-w="Karka"]')).toBe(part);
  });

  // jsdom measures nothing, so the names get the size of small text, and the title its width and lower edge
  // noRoom: when the Moon and the title leave no free place by its rashi's own stars
  it.each<[string, { width: number; height: number; zoom: number; title: number; bottom?: number; opening?: boolean; see?: boolean; noRoom?: string[] }]>([
    ['the ground on a phone', { width: 375, height: 506, zoom: 0, title: 270 }],
    ['the ground on a wide screen, under a long title', { width: 1200, height: 760, zoom: 0, title: 620 }],
    ['the ground on a phone, on opening', { width: 375, height: 487, zoom: 0, title: 276, opening: true, noRoom: ['221 Mesha', '222 Mesha'] }],
    ['the ground on a wide screen, on opening', { width: 1000, height: 900, zoom: 0, title: 430, bottom: 76, opening: true }],
    ['the ground on a tall screen', { width: 458, height: 1024, zoom: 0, title: 283 }],
    ['the ground on a phone, See through off', { width: 375, height: 506, zoom: 0, title: 270, see: false }],
    ['the ground on a wide screen, See through off', { width: 1200, height: 760, zoom: 0, title: 620, see: false }],
    ['space on a phone', { width: 375, height: 506, zoom: 1, title: 270 }],
    ['space on a phone, with a message under the title', { width: 375, height: 487, zoom: 1, title: 343, bottom: 155 }],
    ['space on a short phone', { width: 375, height: 400, zoom: 1, title: 270 }],
  ])('keeps names off what is kept clear, and always writes the Moon\'s rashi: %s', (_, { width, height, zoom, title, bottom: titleBottom = 60, opening = false, see = true, noRoom = [] }) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.textContent!.length * (this.className === 'dim' ? 6 : 7.5);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(15);
    const { tags, head, picture } = open(width, height);
    const heading = head.appendChild(document.createElement('h1'));
    Object.defineProperty(heading, 'offsetWidth', { value: title });
    for (const [name, value] of Object.entries({ offsetLeft: 16, offsetTop: 10, offsetHeight: titleBottom - 10 })) Object.defineProperty(head, name, { value });
    const space = zoom === 1;
    const covered: string[] = [], lost: string[] = [], misplaced: string[] = [];
    let deepNamed = 0;
    month.hours.forEach(([sun, moon, ayanamsa], n) => {
      const ms = Date.parse(month.start) + n * 3_600_000;
      const moment: SkyMoment = { ms, sun, moon, moonLatitude: 0, ayanamsa, rahu: 299, gast: (64.7 + n * 15.04107) % 360 };
      const rashi = RASHIS[rashiIndex(moon, ayanamsa)];
      const moonAt = altaz(dirE(moon), frameAt(PLACES[0], moment.gast));
      // the camera does not tilt far enough down to show a Moon deep under the horizon,
      // with See through off the Earth hides one under it, and by day there are no stars to name
      const deep = !space && moonAt.alt < -12;
      // the Moon may be out of reach there, so a line behind the title, the buttons, a body or the
      // child is not one the name can go by, and the rashi's own have to be in view
      const under = !space && moonAt.alt < 0;
      const inView = !space && (see ? moonAt.alt >= -12
        : moonAt.alt >= 0 && skyColours(altaz(dirE(sun), frameAt(PLACES[0], moment.gast)).alt).night > .5);
      // the page opens on a Moon that is up, with the wide framing
      if (opening && moonAt.alt < 0) return;
      picture.draw({ ...found(moment, see, width, height), ...(opening && aimAt(moonAt, 1, 1)), zoom, space });
      const camera = drawn.camera as PerspectiveCamera;
      // behind the camera is nowhere on the picture
      const project = (v: ReturnType<typeof dirE>) => {
        const q = v.project(camera);
        return q.z < 1 && q.z > -1 ? [(q.x + 1) / 2 * width, (1 - q.y) / 2 * height] : [NaN, NaN];
      };
      // the title, and the buttons: several from the ground, one back from space
      const clear: number[][] = [[0, 0, 16 + title, titleBottom]];
      clear.push(space ? [0, height - 56, 200, height] : [0, height - (width < 560 ? 112 : 62), 640, height]);
      (drawn.scene as Scene).traverse(o => {
        const mesh = o as Mesh, material = mesh.material as ShaderMaterial & MeshBasicMaterial;
        if (mesh.isMesh && mesh.geometry.type === 'PlaneGeometry') {
          // the child is painted on the middle of this plane, one arm raised to the right
          const [left, feet] = project(mesh.localToWorld(new Vector3(-.13, 0, 0)));
          const [right, hand] = project(mesh.localToWorld(new Vector3(.19, .8, 0)));
          clear.push([Math.min(left, right), Math.min(feet, hand), Math.max(left, right), Math.max(feet, hand)]);
        }
        const isBody = material?.uniforms?.soft?.value === .05 || material?.color?.getHex() === 0xfff6e2;
        if (!mesh.isMesh || !isBody || !mesh.visible) return;
        const at = mesh.getWorldPosition(dirE(0));
        const r = mesh.scale.x / at.distanceTo(camera.position) / Math.tan(camera.fov * Math.PI / 360) * height / 2;
        const [x, y] = project(at);
        clear.push([x - r, y - r, x + r, y + r]);
      });
      // how far a point is from the lines of the nearest constellation, and whose they are
      const nearest = (x: number, y: number) => {
        const found: [number, string][] = [];
        (drawn.scene as Scene).traverse(o => {
          if (!RASHIS.includes(o.name)) return;
          const corners = (o as LineSegments).geometry.attributes.position;
          const corner = (i: number) => o.localToWorld(new Vector3().fromBufferAttribute(corners, i));
          for (let i = 0; i < corners.count; i += 2) {
            for (let part = 0; part <= 1; part += .05) {
              const point = corner(i).lerp(corner(i + 1), part);
              // with the Earth solid, a line under the horizon is not there to be read by
              if (!see && altaz(point.clone().normalize(), frameAt(PLACES[0], moment.gast)).alt <= -2) continue;
              const [px, py] = project(point);
              if (under && clear.some(b => px > b[0] && px < b[2] && py > b[1] && py < b[3])) continue;
              if (px >= 0 && px <= width && py >= 0 && py <= height) found.push([Math.hypot(px - x, py - y), o.name]);
            }
          }
        });
        // with no lines on the picture there are none to be read by
        return found.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity, under ? 'none in view' : rashi])[1];
      };
      for (const element of written(tags)) {
        const [left, top] = element.style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);
        const right = left + element.offsetWidth, bottom = top + 15;
        if (clear.some(b => left < b[2] && right > b[0] && top < b[3] && bottom > b[1])) covered.push(`${n} ${element.textContent}`);
        if (left < 0 || top < 0 || right > width || bottom > height) covered.push(`${n} ${element.textContent} is cut off`);
        // the Moon's rashi goes by its own stars, not by another constellation's
        if (!space && element.textContent === rashi) {
          if (nearest((left + right) / 2, (top + bottom) / 2) !== rashi) misplaced.push(`${n} ${rashi}`);
          else if (deep) deepNamed++;
        }
      }
      if (!space && !inView) return;
      const names = written(tags).map(e => e.textContent);
      // on opening on a phone, the line under the Moon may find no room
      const line = `in ${NAKSHATRAS[nakshatraIndex(moon, ayanamsa)]}, in ${rashi}`;
      // under the horizon the name of the rashi is left out when its own lines are not in clear view
      if ((see && !under && !names.includes(rashi)) || (!space && !opening && !names.includes(line))) lost.push(`${n} ${rashi}`);
    });
    expect({ covered, lost, misplaced }).toEqual({ covered: [], lost: [], misplaced: noRoom });
    // a deep Moon's rashi is still written where its own lines are in clear view
    if (!space && !opening) expect(deepNamed).toBeGreaterThan(0);
  }, 30_000);
});
