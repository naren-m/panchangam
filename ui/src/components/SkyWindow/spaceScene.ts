// The things seen from space, ported from docs/prototypes/204-sky-window/index.html:
// the tithi slices, the lines to the Sun and Moon, the Moon's orbit, the
// nakshatra and rashi rings, and the air around the Earth.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import {
  NAKSHATRAS, RASHIS, dirE, mix, moonFromSun, nakshatraIndex, rashiIndex, smooth, tithiSlice, type SkyMoment,
} from './skyMath';

/** The prototype's two looks: "Observatory" (dark) and "Atlas" (light). */
export const LOOKS = {
  obs: { gold: 0xd9a06b, nakshatra: 0xc98552 },
  atlas: { gold: 0xd9d5cc, nakshatra: 0xb3475c },
};
export type Look = keyof typeof LOOKS;

const basic = (color: number, opacity = 1) =>
  new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false });

/** A flat piece of a ring, from radius r0 to r1 and longitude a0 to a1. */
function sector(r0: number, r1: number, a0: number, a1: number) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 1.5)), p: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const v = dirE(mix(a0, a1, i / n));
    p.push(v.x * r0, 0, v.z * r0, v.x * r1, 0, v.z * r1);
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3));
  geometry.setIndex(index);
  return geometry;
}

export interface SpaceName {
  at: Vector3;
  text: string;
  className: '' | 'dim' | 'big';
  /** 2 for the Moon's nakshatra and rashi, 4 for the faint names, which give way first. */
  rank?: number;
  /** The word whose meaning this name shows. */
  word?: string;
  /** The verse a tap on this name opens. */
  verse?: 'tithi' | 'nak';
}

export function createSpaceObjects() {
  const air = new Mesh(new SphereGeometry(1.09, 64, 48), new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { s: { value: new Vector3(1, 0, 0) }, o: { value: 1 } },
    vertexShader: 'varying vec3 n,w;void main(){n=mat3(modelMatrix)*normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 n,w;uniform vec3 s;uniform float o;void main(){vec3 N=normalize(n);float f=max(-dot(N,normalize(cameraPosition-w)),0.);float a=smoothstep(0.,.42,f);gl_FragColor=vec4(.32,.6,1.,a*a*o*(.1+.75*smoothstep(-.3,.5,dot(N,s))));}',
  }));
  air.renderOrder = -1;

  const flat = new Group(), dial = new Group(), rings = new Group();
  flat.add(dial, rings);
  const add = (group: Group, geometry: BufferGeometry, material: MeshBasicMaterial) => {
    const mesh = new Mesh(geometry, material);
    group.add(mesh);
    return mesh;
  };
  const slices = Array.from({ length: 30 }, (_, i) => add(dial, sector(1.75, 3, i * 12 + .5, i * 12 + 11.5), basic(0xffffff, .1)));
  const part = add(dial, new BufferGeometry(), basic(0xffffff));
  part.renderOrder = 2;
  const nakshatras = Array.from({ length: 27 }, (_, i) =>
    add(rings, sector(7.5, 8.5, i * 40 / 3 + .35, (i + 1) * 40 / 3 - .35), basic(0x7fa8e8, .22)));
  const rashis = Array.from({ length: 12 }, (_, i) =>
    add(rings, sector(8.65, 9.3, i * 30 + .35, i * 30 + 29.65), basic(0xb9c6d6, .1)));
  const orbit = add(flat, sector(4.17, 4.2, 0, 360), basic(0xffffff, .35));
  const arm = (color: number) => {
    const mesh = add(flat, new BoxGeometry(.03, .02, 1).translate(0, 0, .5), basic(color));
    mesh.renderOrder = 3;
    return mesh;
  };
  const sunArm = arm(0xffe9c4), moonArm = arm(0xe2e4e8);

  return {
    air,
    flat,

    /** `t` is how far the camera has pulled back, 0 to 1; `centre` is where the sky's group sits. */
    update(moment: SkyMoment, sunDir: Vector3, moonDir: Vector3, centre: Vector3, t: number, look: Look) {
      const { gold, nakshatra: nakshatraNow } = LOOKS[look];
      air.material.uniforms.s.value.copy(sunDir);
      air.material.uniforms.o.value = smooth(.12, .4, t);
      air.visible = t > .12;

      const f = smooth(.45, .95, t);
      flat.visible = f > 0;
      if (!flat.visible) return;
      const tithi = tithiSlice(moment.sun, moment.moon);
      const nakshatra = nakshatraIndex(moment.moon, moment.ayanamsa);
      const rashi = rashiIndex(moment.moon, moment.ayanamsa);
      dial.rotation.y = moment.sun * Math.PI / 180;
      rings.rotation.y = moment.ayanamsa * Math.PI / 180;
      slices.forEach((slice, i) => {
        slice.material.color.set(i <= tithi ? gold : 0xffffff);
        slice.material.opacity = f * (i === tithi ? .22 : i < tithi ? .5 : .07);
      });
      part.geometry.dispose();
      part.geometry = sector(1.75, 3.12, tithi * 12 + .5, Math.max(tithi * 12 + .8, moonFromSun(moment.sun, moment.moon)));
      part.material.opacity = f;
      part.material.color.set(gold);
      nakshatras.forEach((mesh, i) => {
        mesh.material.color.set(i === nakshatra ? nakshatraNow : 0xb9c6d6);
        mesh.material.opacity = f * (i === nakshatra ? 1 : i % 2 ? .13 : .085);
      });
      rashis.forEach((mesh, i) => {
        mesh.material.color.set(i === rashi ? nakshatraNow : 0xb9c6d6);
        mesh.material.opacity = f * (i === rashi ? .85 : i % 2 ? .1 : .06);
      });
      orbit.material.opacity = .35 * f;
      for (const [mesh, direction, length] of [[sunArm, sunDir, 5.2], [moonArm, moonDir, 9.45]] as const) {
        mesh.lookAt(direction.clone().multiplyScalar(9).add(centre));
        mesh.scale.z = length;
        mesh.material.opacity = f;
      }
    },
  };
}

/** The names written over the picture from space. A narrow stage names only the Moon's nakshatra and rashi. */
export function spaceNames(moment: SkyMoment, width: number): SpaceName[] {
  const { sun, moon, ayanamsa } = moment;
  const diff = moonFromSun(sun, moon);
  const nakshatra = nakshatraIndex(moon, ayanamsa), rashi = rashiIndex(moon, ayanamsa);
  const nakshatraAt = (i: number) => dirE(ayanamsa + (i + .5) * 40 / 3).multiplyScalar(8);
  const rashiAt = (i: number) => dirE(ayanamsa + (i + .5) * 30).multiplyScalar(8.97);
  const names: SpaceName[] = [
    { at: dirE(sun + Math.max(diff, 14) / 2).multiplyScalar(2.4), text: `${diff.toFixed(0)}°`, className: 'big', verse: 'tithi' },
    { at: nakshatraAt(nakshatra), text: NAKSHATRAS[nakshatra], className: '', word: NAKSHATRAS[nakshatra], rank: 2 },
    { at: rashiAt(rashi), text: RASHIS[rashi], className: '', word: RASHIS[rashi], rank: 2 },
    { at: dirE(sun + 90).multiplyScalar(5.8), text: 'Shukla\nPaksha', className: diff < 180 ? '' : 'dim', word: 'Shukla Paksha' },
    { at: dirE(sun + 270).multiplyScalar(5.8), text: 'Krishna\nPaksha', className: diff >= 180 ? '' : 'dim', word: 'Krishna Paksha' },
  ];
  if (width > 640) {
    // the rashis first: there are fewer of them, and all twelve are to show
    RASHIS.forEach((text, i) => {
      if (i !== rashi) names.push({ at: rashiAt(i), text, className: 'dim', word: text, rank: 4 });
    });
    NAKSHATRAS.forEach((text, i) => {
      if (i !== nakshatra) names.push({ at: nakshatraAt(i), text, className: 'dim', word: text, rank: 4 });
    });
  }
  return names;
}
