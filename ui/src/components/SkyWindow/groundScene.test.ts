import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mesh, MeshBasicMaterial, Scene, ShaderMaterial } from 'three';
import { createGroundScene } from './groundScene';
import { PLACES, dirE, type SkyMoment } from './skyMath';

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

    // a longer title, or more over the buttons, keeps more names away
    const written = () => [...tags.querySelectorAll('span')].filter(e => !e.hidden).length;
    ground({ see: true, yaw: 30 });
    const all = written();
    ground({ see: true, yaw: 30, title: { right: 1200, bottom: 760 } });
    expect(all).toBeGreaterThan(0);
    expect(written()).toBe(0);
    ground({ see: true, yaw: 30, buttons: 760 });
    expect(written()).toBeLessThan(all);
    picture.dispose();
  });
});
