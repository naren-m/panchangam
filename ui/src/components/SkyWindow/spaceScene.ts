// The things seen from space, ported from docs/prototypes/204-sky-window/index.html:
// the tithi slices, the lines to the Sun and Moon, the Moon's orbit, the
// nakshatra and rashi rings, and the air around the Earth. The eclipse things
// are ported from docs/prototypes/eclipse/index.html: the two paths, Rahu and
// Ketu, and the shadows of the Earth and the Moon.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry,
  Sprite, SpriteMaterial, Vector3,
} from 'three';
import {
  MOON_RADIUS, RING, TILT_DRAWN, nearNode, nodePlaces, offsetVector, pathPlace, type EclipseMoment, type Shadow,
} from './eclipseMath';
import {
  NAKSHATRAS, R, RASHIS, dirE, mix, moonFromSun, nakshatraIndex, rashiIndex, smooth, tithiSlice, type SkyMoment,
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
  className: '' | 'dim' | 'big' | 'node';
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

    /** `t` is how far the camera has pulled back, 0 to 1; `centre` is where the sky's group sits; `eclipse`, how far the tithi's rings have given way to the eclipse things. */
    update(moment: SkyMoment, sunDir: Vector3, moonDir: Vector3, centre: Vector3, t: number, look: Look, eclipse = 0) {
      const { gold, nakshatra: nakshatraNow } = LOOKS[look];
      air.material.uniforms.s.value.copy(sunDir);
      air.material.uniforms.o.value = smooth(.12, .4, t);
      air.visible = t > .12;

      const f = smooth(.45, .95, t) * (1 - eclipse);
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

const Y = new Vector3(0, 1, 0);

/** A soft cone of shadow, from radius r0 to r1. */
function cone(r0: number, r1: number, length: number, colour: number) {
  const mesh = new Mesh(new CylinderGeometry(r1, r0, length, 64, 1, true).translate(0, length / 2, 0), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { c: { value: new Color(colour) }, o: { value: 1 }, len: { value: length } },
    vertexShader: 'varying float h;varying vec3 n,w;void main(){h=position.y;n=normalize(mat3(modelMatrix)*normal);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float h;varying vec3 n,w;uniform vec3 c;uniform float o,len;void main(){float e=1.-abs(dot(normalize(n),normalize(cameraPosition-w)));gl_FragColor=vec4(c,o*(.10+.5*e*e)*(1.-smoothstep(.72,1.,h/len)));}',
  }));
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

export function createEclipseObjects() {
  const group = new Group(), tilt = new Group();
  const ringAt = (into: Group, r0: number, r1: number, colour: number) => {
    const mesh = new Mesh(sector(r0, r1, 0, 360), basic(colour));
    into.add(mesh);
    return mesh;
  };
  const tiltRing = ringAt(tilt, RING - .035, RING + .035, 0xe2e4e8), tiltDisc = ringAt(tilt, 1.2, RING, 0xb9c6d6);
  const sunRing = ringAt(group, RING - .03, RING + .03, 0xe0b978), sunDisc = ringAt(group, 1.2, RING, 0xffe9c4);
  const nodeLine = new Mesh(new BoxGeometry(2 * RING, .025, .025), basic(0xffffff, .7));
  group.add(tilt, nodeLine);

  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const c = glow.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(.16, '#ffffffdd'); g.addColorStop(.3, '#ffffff44'); g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const glowMap = new CanvasTexture(glow);
  const nodes = [0xd08a55, 0x86b3e0].map(colour => {
    const sprite = new Sprite(new SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, color: colour }));
    sprite.renderOrder = 7;
    group.add(sprite);
    return sprite;
  });

  const earthUmbra = cone(1, .6, 10.5, 0x7c8fb0), earthPenumbra = cone(1, 1.4, 10.5, 0x46526a);
  const moonUmbra = cone(MOON_RADIUS, .02, RING, 0x9fb0cc), moonPenumbra = cone(MOON_RADIUS, .55, RING, 0x46526a);
  group.add(earthUmbra, earthPenumbra, moonUmbra, moonPenumbra);
  // the Earth's shadow where the Moon crosses it
  const circle = (colour: number) => {
    const mesh = new Mesh(new RingGeometry(1 - .012, 1 + .012, 96), basic(colour, .8));
    mesh.renderOrder = 8;
    group.add(mesh);
    return mesh;
  };
  const umbraEdge = circle(0xe0a27c), penumbraEdge = circle(0x8794aa);

  return {
    group,

    /**
     * `eT` is how far the eclipse things have come in, `cT` how far the camera has
     * moved in close, and `near` the camera's distance, 1 for the whole picture.
     */
    update(moment: EclipseMoment, shadow: Shadow, moonPlace: Vector3, { eT, cT, near }: { eT: number; cT: number; near: number }, look: Look) {
      group.visible = eT > 0;
      if (!group.visible) return;
      const sunDir = dirE(moment.sun), nodeDir = dirE(moment.rahu), q = smooth(.22, .5, near);
      tilt.quaternion.setFromAxisAngle(nodeDir, TILT_DRAWN * R);
      nodeLine.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), nodeDir);
      const hot = 1 - smooth(6, 20, nearNode(moment).degrees);
      nodePlaces(moment.rahu).forEach((at, i) => {
        nodes[i].position.copy(at);
        nodes[i].material.opacity = eT * q;
        nodes[i].scale.setScalar(mix(1.1, 2.1, hot));
      });
      nodeLine.material.color.set(LOOKS[look].nakshatra);
      nodeLine.material.opacity = eT * mix(.35, .8, hot) * q;
      tiltRing.material.opacity = .7 * eT * mix(.4, 1, q);
      tiltDisc.material.opacity = .05 * eT * q;
      sunRing.material.opacity = .6 * eT * mix(.4, 1, q);
      sunDisc.material.opacity = .05 * eT * q;
      const back = new Quaternion().setFromUnitVectors(Y, sunDir.clone().negate());
      for (const mesh of [earthUmbra, earthPenumbra, moonUmbra, moonPenumbra]) mesh.quaternion.copy(back);
      moonUmbra.position.copy(moonPlace);
      moonPenumbra.position.copy(moonPlace);
      earthUmbra.material.uniforms.o.value = eT * 1.1;
      earthPenumbra.material.uniforms.o.value = eT * .6;
      // the Moon's own shadow only reaches the Earth near new Moon
      const newMoon = eT * (shadow.syz === 0 ? 1 - smooth(12, 40, Math.abs(shadow.x)) : 0);
      moonUmbra.material.uniforms.o.value = newMoon * .85;
      moonPenumbra.material.uniforms.o.value = newMoon * .32;
      for (const [mesh, radius, opacity] of [[umbraEdge, shadow.ru, .85], [penumbraEdge, shadow.rp, .5]] as const) {
        mesh.position.copy(sunDir).multiplyScalar(-RING);
        mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), sunDir);
        mesh.scale.setScalar(radius);
        mesh.material.opacity = opacity * eT * (shadow.syz ? cT : 0);
      }
    },
  };
}

export interface EclipseName extends SpaceName {
  /** Pixels below the place; the Earth's name is placed by the camera. */
  dy: number;
}

/**
 * The names of the eclipse things. Rahu and Ketu come first, so that the others
 * give way to them. `near` is the camera's distance, 1 for the whole picture.
 */
export function eclipseNames(
  moment: EclipseMoment, shadow: Shadow, body: 'sun' | 'moon' | null, near: number, moonPlace: Vector3, earthRadius: number,
): EclipseName[] {
  const sunDir = dirE(moment.sun);
  const behind = sunDir.clone().multiplyScalar(-RING);
  const name = (at: Vector3, text: string, dy: number, className: SpaceName['className'] = 'dim'): EclipseName =>
    ({ at, text, className, dy });
  if (near > .4) {
    const [rahu, ketu] = nodePlaces(moment.rahu);
    const across = moment.rahu + 90;
    const names = [
      { ...name(rahu, 'Rahu', -24, 'node'), word: 'Rahu' },
      { ...name(ketu, 'Ketu', -24, 'node'), word: 'Ketu' },
      name(new Vector3(), 'Earth', earthRadius + 12, ''),
      name(sunDir.clone().multiplyScalar(-4), 'Earth\'s shadow', 0),
      name(pathPlace(across, moment.rahu), 'Moon\'s path', -12),
      name(dirE(across).multiplyScalar(RING), 'Sun\'s path', 12),
    ];
    if (shadow.syz === 0 && Math.abs(shadow.x) < 30) {
      names.push(name(moonPlace.clone().addScaledVector(sunDir, -RING * .45), 'Moon\'s shadow', 14));
    }
    return names;
  }
  if (body === 'moon') {
    return [
      name(behind.clone().addScaledVector(Y, shadow.ru), 'Earth\'s shadow', -12, ''),
      name(behind.clone().addScaledVector(Y, -shadow.rp), 'Edge of the shadow', 13),
    ];
  }
  const off = Math.hypot(shadow.ox, shadow.oy);
  if (body !== 'sun' || shadow.syz !== 0 || off >= 1.4) return [];
  // where the shadow is on the globe, or its edge when the middle misses
  const at = offsetVector(moment.sun, shadow.ox, shadow.oy);
  if (off > 1) at.multiplyScalar(1 / off);
  at.addScaledVector(sunDir, Math.sqrt(Math.max(0, 1 - at.lengthSq())));
  return [name(at, 'Moon\'s shadow', 26, '')];
}
