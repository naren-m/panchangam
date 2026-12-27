import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mesh, MeshBasicMaterial, Scene, ShaderMaterial, Sprite, Vector4 } from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import { SUN_DRAWN } from './eclipseGround';
import { covered, nodePlaces, toEclipseMoment, type EclipseMoment } from './eclipseMath';
import fixture from './eclipses.fixture.json';
import { createGroundScene, type GroundView } from './groundScene';
import { PLACES, R, dirE, type Place, type SkyMoment } from './skyMath';

const drawn = vi.hoisted(() => ({ scene: null as unknown }));
// jsdom has no WebGL: keep the real scene and only record what would be rendered.
vi.mock('three', async importOriginal => ({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    setPixelRatio() {}
    getPixelRatio() { return 1; }
    setSize() {}
    setClearColor() {}
    render(scene: unknown) { drawn.scene = scene; }
    dispose() {}
  },
}));

afterEach(() => { vi.restoreAllMocks(); });

describe('the picture from space', () => {
  it('lights the Moon from the Sun, and names the angle, the rings and the paksha', () => {
    const paint: object = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
    const tags = document.createElement('div');
    const picture = createGroundScene(document.createElement('canvas'), tags);
    picture.resize(1200, 760);
    const meshes = () => {
      const found: Mesh[] = [];
      (drawn.scene as Scene).traverse(object => { if ((object as Mesh).isMesh) found.push(object as Mesh); });
      return found;
    };
    const colour = (mesh: Mesh) => (mesh.material as MeshBasicMaterial).color?.getHex();
    const shown = () => [...tags.querySelectorAll('span')].filter(e => !e.hidden || e.textContent!.includes('Paksha'));
    const names = () => Object.fromEntries(shown().map(e => [e.textContent, e.className]));
    const moment: SkyMoment = { ms: Date.parse('2026-12-26T19:50:00Z'), sun: 275, moon: 134, moonLatitude: 1, ayanamsa: 24, gast: 30 };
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
    expect(names()).toMatchObject({ '219°': 'big', Ashlesha: '', Karka: 'dim', 'Shukla\nPaksha': 'dim', 'Krishna\nPaksha': '' });
    expect(tags.textContent).toContain('Purva Phalguni');
    expect(tags.textContent).not.toContain('North');
    // 219° is in the 19th slice: 18 full ones and the one filling, each gold
    expect(meshes().filter(m => colour(m) === 0xd9a06b)).toHaveLength(19 + 1);
    expect(meshes().filter(m => colour(m) === 0xc98552)).toHaveLength(1);

    // the other look paints the same slices with its own colours
    picture.draw({ ...view, moment, zoom: 1, space: true, look: 'atlas' });
    expect(meshes().filter(m => colour(m) === 0xd9d5cc)).toHaveLength(19 + 1);
    expect(meshes().filter(m => colour(m) === 0xb3475c)).toHaveLength(1);

    // what a tap reaches, and the names a keyboard can focus
    expect(new Set(picture.hits().map(h => h.verse).filter(Boolean))).toEqual(new Set(['moon', 'tithi', 'nak', 'you']));
    expect(picture.hits().map(h => h.word)).toEqual(expect.arrayContaining(['Ashlesha', 'Shukla Paksha', 'Krishna Paksha', 'Purva Phalguni']));
    const focusable = [...tags.querySelectorAll('[tabindex]')].map(e => e.getAttribute('data-w'));
    expect(focusable).toContain('Ashlesha');
    expect(focusable).not.toContain(null);

    picture.draw({ ...view, moment: { ...moment, moon: 20 }, zoom: 1, space: true });
    expect(names()).toMatchObject({ '105°': 'big', 'Shukla\nPaksha': '', 'Krishna\nPaksha': 'dim' });

    picture.draw({ ...view, moment, zoom: 0, space: false });
    expect(tags.textContent).toContain('North');
    expect(shown().some(e => e.textContent!.includes('°'))).toBe(false);
    picture.dispose();
  });
});

describe('the eclipse view', () => {
  const at = (day: keyof typeof fixture.skies) => toEclipseMoment(fixture.skies[day][1] as unknown as SkySnapshot, PLACES[0]);

  it('names the things, keeps Rahu and Ketu apart, and lights the Moon and the globe by the shadows', () => {
    const paint: object = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
    const tags = document.createElement('div');
    const picture = createGroundScene(document.createElement('canvas'), tags);
    picture.resize(1200, 760);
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
    const paint: object = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
    const tags = document.createElement('div');
    const picture = createGroundScene(document.createElement('canvas'), tags);
    picture.resize(1200, 760);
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
