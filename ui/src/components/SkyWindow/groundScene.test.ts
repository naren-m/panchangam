import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Vector3, type LineBasicMaterial, type LineSegments, type Mesh, type MeshBasicMaterial, type PerspectiveCamera, type Scene,
  type ShaderMaterial, type Sprite, type Vector4,
} from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import { SUN_DRAWN } from './eclipseGround';
import { covered, nodePlaces, toEclipseMoment, type EclipseMoment } from './eclipseMath';
import fixture from './eclipses.fixture.json';
import { createGroundScene, type GroundView } from './groundScene';
import {
  PLACES, R, RASHIS, aimAt, altaz, dirE, frameAt, moonAndRashi, nakshatraIndex, NAKSHATRAS, rashiIndex, skyColours, type Place, type SkyMoment,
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

    // "See through" can come on slowly: at 0 the picture is the one without it, and the stars grow from there
    const ground = (more: object) => {
      picture.draw({ ...view, moment, zoom: 0, space: false, ...more });
      const found: number[] = [];
      (drawn.scene as Scene).traverse(object => {
        const { uniforms, opacity } = ((object as Mesh).material ?? {}) as ShaderMaterial;
        found.push(uniforms?.o?.value ?? uniforms?.a?.value ?? opacity);
      });
      return found;
    };
    expect(ground({ see: true, through: 0 })).toEqual(ground({ see: false }));
    expect(ground({ see: true, through: 1 })).toEqual(ground({ see: true }));
    expect(ground({ see: true, through: .5 })).not.toEqual(ground({ see: true }));

    // more over the buttons keeps more names away
    const shownNames = () => [...tags.querySelectorAll('span')].filter(e => !e.hidden).length;
    ground({ see: true, yaw: 30 });
    const all = shownNames();
    expect(all).toBeGreaterThan(0);
    ground({ see: true, yaw: 30, buttons: 760 });
    expect(shownNames()).toBeLessThan(all);
    picture.dispose();
  });
});

describe('the eclipse view', () => {
  const at = (day: keyof typeof fixture.skies) => toEclipseMoment(fixture.skies[day][1] as unknown as SkySnapshot, PLACES[0]);

  it('names the things, keeps Rahu and Ketu apart, and lights the Moon and the globe by the shadows', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
    const { tags, picture } = open(1200, 760);
    const lit = (soft: number) => {
      let found: ShaderMaterial | undefined;
      (drawn.scene as Scene).traverse(object => {
        const material = (object as Mesh).material as ShaderMaterial | undefined;
        if (material?.uniforms?.soft?.value === soft) found = material;
      });
      return found!.uniforms;
    };
    const moonKind = () => lit(.05).kind.value, earthKind = () => lit(.18).kind.value;
    const shown = () => [...tags.querySelectorAll('span')].filter(e => !e.hidden);
    const names = () => shown().map(e => e.textContent).filter(Boolean);
    const show = (day: keyof typeof fixture.skies, body: 'sun' | 'moon', cT: number, orbit = { ua: 0, ue: 0, uz: 0 }) => {
      const eclipse: GroundView['eclipse'] = { at: at(day), body, eT: 1, cT, gE: 0, orbit, turned: false, open: true, ground: false };
      picture.draw({
        place: PLACES[0], moment: at(day), yaw: 0, pitch: 14, gfov: 76, see: false, look: 'obs', zoom: 1, space: false, eclipse,
      });
    };

    show('2027-02-06', 'sun', 0);
    expect(names()).toEqual(expect.arrayContaining(['Rahu', 'Ketu', 'Earth', 'Sun', 'Moon', "Earth's shadow", "Moon's path", "Sun's path", "Moon's shadow"]));
    // the tithi's rings and their names have given way
    expect(tags.textContent).not.toContain('Paksha');
    expect(picture.hits().map(h => h.word).filter(Boolean)).toEqual(['Rahu', 'Ketu']);
    // the Earth and the Moon open the book
    expect(new Set(picture.hits().map(h => h.verse).filter(Boolean))).toEqual(new Set(['moon', 'you']));
    expect([...tags.querySelectorAll('[tabindex]')].map(e => e.getAttribute('data-w'))).toEqual(['Rahu', 'Ketu']);
    expect([moonKind(), earthKind()]).toEqual([0, 2]);

    // from a point on the line of the nodes, Rahu is straight behind the Earth and Ketu: both keep their names
    const [rahu] = nodePlaces(at('2027-02-06').rahu);
    const sun = dirE(at('2027-02-06').sun), aside = dirE(at('2027-02-06').sun + 90);
    const angle = (x: number, z: number) => Math.atan2(z, x) * 180 / Math.PI;
    const camera = sun.clone().multiplyScalar(Math.cos(58 * Math.PI / 180)).addScaledVector(aside, Math.sin(58 * Math.PI / 180));
    show('2027-02-06', 'sun', 0, { ua: angle(rahu.x, rahu.z) - angle(camera.x, camera.z), ue: -90, uz: 0 });
    const node = (name: string) => shown().find(e => e.textContent === name)!;
    const place = (e: HTMLElement) => e.style.transform.match(/-?[\d.]+/g)!.map(Number);
    const [ax, ay] = place(node('Rahu')), [bx, by] = place(node('Ketu'));
    expect(Math.abs(ax - bx) >= 60 || Math.abs(ay - by) >= 20).toBe(true);

    // close up on a ring of Sun: the shadow on the globe, and no name over the Moon
    show('2027-02-06', 'sun', 1);
    expect(names()).toContain("Moon's shadow");
    expect(names()).not.toContain('Moon');
    expect(names()).not.toContain('Rahu');

    show('2028-12-31', 'moon', 1);
    expect(names()).toEqual(expect.arrayContaining(["Earth's shadow", 'Edge of the shadow', 'Moon']));
    expect([moonKind(), earthKind()]).toEqual([1, 0]);
    // wholly inside the shadow, so copper
    expect(lit(.05).cop.value).toBe(1);

    // the person cannot zoom out of sight
    const far = { ua: 0, ue: 0, uz: -50 };
    show('2028-12-31', 'moon', 0, far);
    expect(far.uz).toBeCloseTo(Math.log(1 / 1.6), 6);
    picture.dispose();
  });

  const [accra, luxor] = fixture.ground;
  const seenFrom = (place: { latitude: number; longitude: number }, sky: unknown): [Place, EclipseMoment] => {
    const at = { ...place, name: '', timezone: 'UTC' };
    return [at, toEclipseMoment(sky as SkySnapshot, at)];
  };
  it.each([
    // the part covered, from the API; the light of the open Sun, the corona and the stars
    ['a total Sun', 'sun', ...seenFrom(luxor, luxor.steps[3].sky), { part: 1, corona: true, halo: 0, stars: .75, dim: true, names: false }],
    ['a part of the Sun', 'sun', ...seenFrom(accra, accra.steps[2].sky), { part: .2437, corona: false, halo: 1, stars: 0, dim: false, names: false }],
    ['a thin Sun', 'sun', ...seenFrom(accra, accra.steps[4].sky), { part: .777, corona: false, halo: .5, stars: 0, dim: true, names: false }],
    ['the red Moon', 'moon', PLACES.find(p => p.name === 'Hyderabad')!, null, { part: null, corona: false, halo: 0, stars: 1, dim: false, names: true }],
  ] as const)('from the ground draws %s large, in the sky of that moment', (_, body, place, seen, wanted) => {
    const { tags, picture } = open(1200, 760);
    const moment = seen ?? toEclipseMoment(fixture.skies['2028-12-31'][1] as unknown as SkySnapshot, PLACES[0]);
    const show = (gE: number, open = true) => picture.draw({
      place, moment, yaw: 0, pitch: 40, gfov: 90, see: false, look: 'obs', zoom: 0, space: false,
      eclipse: { at: moment, body, eT: 0, cT: 0, gE, orbit: { ua: 0, ue: 0, uz: 0 }, turned: false, open, ground: open },
    });
    const find = <T,>(test: (o: T) => unknown) => {
      let found: T | undefined;
      (drawn.scene as Scene).traverse(o => { if (test(o as T)) found = o as T; });
      return found!;
    };
    const moon = () => find<Mesh>(o => (o.material as ShaderMaterial)?.uniforms?.soft?.value === .05);
    const earth = () => (find<Mesh>(o => (o.material as ShaderMaterial)?.uniforms?.soft?.value === .18).material as ShaderMaterial).uniforms;
    const sun = () => find<Mesh>(o => (o.material as MeshBasicMaterial)?.color?.getHex?.() === 0xfff6e2);
    const sprites = () => { const all: Sprite[] = []; (drawn.scene as Scene).traverse(o => { if ((o as Sprite).isSprite) all.push(o as Sprite); }); return all; };
    const drawnRadius = (m: Mesh) => Math.atan(m.scale.x / m.position.length()) / R;

    show(1);
    expect(drawnRadius(sun())).toBeCloseTo(SUN_DRAWN, 6);
    expect(drawnRadius(moon())).toBeGreaterThan(5.5);
    expect(drawnRadius(moon())).toBeLessThan(7.6);
    const [halo, corona] = [sprites().find(s => s.position.equals(sun().position) && s.renderOrder === 4)!, sprites().filter(s => s.renderOrder === 4).pop()!];
    expect(corona.visible).toBe(wanted.corona);
    expect(halo.material.opacity).toBeCloseTo(wanted.halo, 1);
    const stars = find<Mesh>(o => o.type === 'Points').material as ShaderMaterial;
    expect(stars.uniforms.o.value).toBeCloseTo(wanted.stars, 1);
    // the discs cover what the API says, to 2 percentage points
    const drawnPart = () => covered(sun().position.angleTo(moon().position) / R, drawnRadius(sun()), drawnRadius(moon()));
    if (wanted.part !== null) expect(Math.abs(drawnPart() - wanted.part)).toBeLessThan(.02);
    // the Earth's shadow is on the Moon only when the Moon is in it
    expect((moon().material as ShaderMaterial).uniforms.kind.value).toBe(body === 'moon' ? 1 : 0);
    const skyTop = () => (find<Mesh>(o => (o.material as ShaderMaterial)?.uniforms?.top).material as ShaderMaterial).uniforms.top.value.b as number;
    const eclipsedTop = skyTop();
    const names = () => [...tags.querySelectorAll('span')].map(e => e.textContent).filter(Boolean);
    expect(names().includes('Moon')).toBe(wanted.names);
    // so no rashi's lines stand out without a name either
    const lines: number[] = [];
    (drawn.scene as Scene).traverse(o => { if (RASHIS.includes(o.name)) lines.push(((o as Mesh).material as MeshBasicMaterial).opacity); });
    expect(lines).toHaveLength(12);
    expect(new Set(lines).size).toBe(1);
    // no compass, no nakshatras and no Sun's name over the eclipse
    expect(names().filter(n => n !== 'Moon')).toEqual([]);
    // the sky shows through the new Moon, and never through the Earth
    expect((moon().material as ShaderMaterial).uniforms.nk.value.w > 0).toBe(body === 'sun');
    expect((earth().nk.value as Vector4).toArray()).toEqual([0, 0, 0, 0]);

    // without the eclipse they are as large as on any day, and the sky is not dimmed
    show(0);
    expect(drawnRadius(sun())).toBeLessThan(5);
    expect(eclipsedTop < skyTop() - .02).toBe(wanted.dim);
    expect(sprites().filter(s => s.renderOrder === 4).pop()!.visible).toBe(false);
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
