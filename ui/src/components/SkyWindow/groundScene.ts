// The picture, from the ground and from space, ported from docs/prototypes/204-sky-window/index.html.
// The prototype runs on three r128, which has no colour management: it is off
// here while the scene lives, so the colours come out as they do there.
import {
  BackSide, BufferGeometry, CanvasTexture, Color, ColorManagement, DoubleSide,
  Float32BufferAttribute, Group, Line, LineBasicMaterial, LineSegments, LinearSRGBColorSpace,
  Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Points, Quaternion, Scene,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Texture, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { LAND } from '../../data/sky/land';
import { STARS } from '../../data/sky/stars';
import { ZLINES, ZODIAC_LINES } from '../../data/sky/zodiacLines';
import { SUN_DRAWN, drawnApart, sunAndMoon } from './eclipseGround';
import { MOON_RADIUS, RING, drawnMoon, inUmbra, limitOrbit, offsetVector, shadowAt, type EclipseMoment, type Orbit } from './eclipseMath';
import { maria } from './maria';
import {
  NAKSHATRAS, R, RASHIS, TILT, altaz, constellationLines, constellationMiddle, constellationStars, dirE, frameAt, mix, nakshatraIndex,
  precession, rashiIndex, placeLabels, skyColours, smooth, type Box, type Hit, type Label, type Place, type SkyMoment,
} from './skyMath';
import { createEclipseObjects, createSpaceObjects, eclipseNames, spaceNames, type Look } from './spaceScene';

function canvas2d(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  return new CanvasTexture(canvas);
}

const earthTexture = () => canvas2d(2048, 1024, c => {
  const g = c.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#2b5470'); g.addColorStop(.3, '#123f63'); g.addColorStop(.5, '#0f4a70'); g.addColorStop(.7, '#123f63'); g.addColorStop(1, '#2b5470');
  c.fillStyle = g;
  c.fillRect(0, 0, 2048, 1024);
  const e = c.createLinearGradient(0, 0, 0, 1024);
  for (const [a, k] of [[0, '#eef2f3'], [.1, '#d5dcdb'], [.17, '#7f8a78'], [.24, '#54694c'], [.3, '#66704c'], [.36, '#a08d62'], [.42, '#8f8355'], [.48, '#4a6b41'], [.56, '#4d6e44'], [.64, '#8d8258'], [.72, '#62704d'], [.8, '#7f8a78'], [.86, '#e8edee'], [1, '#f4f7f8']] as const) e.addColorStop(a, k);
  c.fillStyle = e;
  c.strokeStyle = '#cfe0e455';
  c.lineWidth = 1.5;
  c.beginPath();
  for (const l of LAND) {
    const u = [l[0]];
    for (let i = 2; i < l.length; i += 2) {
      let x = l[i];
      const q = u[u.length - 1];
      while (x - q > 180) x -= 360;
      while (q - x > 180) x += 360;
      u.push(x);
    }
    const whole = l.some((y, i) => i % 2 && y < -85);
    for (const o of whole ? [0] : [-360, 0, 360]) {
      u.forEach((x, i) => c[i ? 'lineTo' : 'moveTo'](((whole ? l[i * 2] : x + o) + 180) / 360 * 2048, (90 - l[i * 2 + 1]) / 180 * 1024));
    }
  }
  c.fill('evenodd');
  c.stroke();
});

/** The person, seen from behind, one arm pointing up. */
const personTexture = () => canvas2d(256, 512, c => {
  c.lineCap = c.lineJoin = 'round';
  const L = (col: string, w: number, ...p: number[]) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.stroke();
  };
  L('#5d3d2b', 26, 108, 380, 106, 478); L('#5d3d2b', 26, 148, 380, 150, 478); L('#1a1413', 28, 100, 492, 108, 490); L('#1a1413', 28, 148, 490, 156, 492);
  L('#5d3d2b', 22, 164, 236, 206, 168, 216, 92); L('#5d3d2b', 22, 92, 240, 66, 300, 72, 350);
  c.fillStyle = '#63303a'; c.beginPath(); c.moveTo(94, 214); c.quadraticCurveTo(128, 200, 162, 214); c.lineTo(190, 398); c.quadraticCurveTo(128, 418, 66, 398); c.fill();
  c.fillStyle = '#b08d57'; c.beginPath(); c.moveTo(68, 384); c.quadraticCurveTo(128, 404, 188, 384); c.lineTo(190, 400); c.quadraticCurveTo(128, 420, 66, 400); c.fill();
  L('#71383f', 30, 98, 226, 84, 254); L('#71383f', 30, 158, 226, 176, 212);
  c.fillStyle = '#5d3d2b'; c.fillRect(116, 184, 24, 30); c.fillStyle = '#14100f'; c.beginPath(); c.arc(128, 146, 50, 0, 7); c.fill();
  L('#14100f', 26, 128, 170, 130, 250); c.fillStyle = '#b08d57'; c.beginPath(); c.arc(130, 206, 11, 0, 7); c.fill();
});

/**
 * A lit sphere with a soft edge between day and night: the Earth and the Moon.
 * `kind` 1 is the Moon in the Earth's shadow, 2 the Moon's shadow on the Earth.
 */
const lit = (map: Texture, dark: number, soft: number, rim: number) => new ShaderMaterial({
  transparent: true,
  uniforms: {
    t: { value: map }, s: { value: new Vector3(1, 0, 0) }, o: { value: 1 }, dk: { value: dark }, da: { value: 1 }, soft: { value: soft }, rim: { value: rim },
    kind: { value: 0 }, shC: { value: new Vector3() }, rU: { value: 0 }, rP: { value: 1 }, cop: { value: 0 },
    // what the dark side is painted with: on the ground, the sky behind the Moon
    nk: { value: new Vector4(0, 0, 0, 0) },
  },
  vertexShader: 'varying vec2 v;varying vec3 n,w;void main(){v=uv;n=mat3(modelMatrix)*normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 v;varying vec3 n,w;uniform sampler2D t;uniform vec3 s;uniform float o,dk,da,soft,rim,rU,rP,cop;uniform int kind;uniform vec3 shC;uniform vec4 nk;void main(){vec3 N=normalize(n);float d=dot(N,s),l=smoothstep(-soft,soft,d);vec3 c=texture2D(t,v).rgb;vec3 k=c*dk*vec3(.75,.85,1.25);float f=pow(1.-max(dot(N,normalize(cameraPosition-w)),0.),3.);vec3 q=mix(k,c*mix(.8,1.,max(d,0.)),l)+rim*f*vec3(.35,.62,1.)*(.12+.88*smoothstep(-.35,.5,d));if(kind>0&&d>-.12){float r=length(N-s*d-shC);if(kind==1){float p=smoothstep(rP,rU,r),u=1.-smoothstep(rU*.96,rU*1.03,r);q*=1.-.42*p;vec3 e=c*mix(vec3(.10,.07,.06),mix(vec3(.62,.22,.11),vec3(1.05,.5,.27),smoothstep(0.,1.,r/rU)),cop);q=mix(q,e*max(l,.0),u);}else{float p=smoothstep(rP,rU,r);q*=1.-.82*p*sqrt(p);q=mix(q,vec3(.0),1.-smoothstep(rU*.8,rU*1.5,r));}}q=mix(q,nk.rgb,nk.a*(1.-l));gl_FragColor=vec4(q,o*mix(da,1.,l));}',
});

/** The light round the Sun when it is all covered, with darker rays. */
const coronaTexture = () => canvas2d(512, 512, c => {
  const g = c.createRadialGradient(256, 256, 96, 256, 256, 256);
  g.addColorStop(0, '#ffffffee'); g.addColorStop(.12, '#e8eeffaa'); g.addColorStop(.4, '#cfdcff33'); g.addColorStop(1, '#cfdcff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399, w = .03 + .05 * Math.abs(Math.sin(i * 7.1));
    c.fillStyle = `rgba(0,0,0,${.1 + .16 * Math.abs(Math.sin(i * 3.3))})`;
    c.beginPath();
    c.moveTo(256, 256);
    c.arc(256, 256, 256, a - w, a + w);
    c.fill();
  }
});

function points(values: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(values, 3));
  return g;
}
const ring = (n: number, f: (degrees: number) => Vector3) =>
  points(Array.from({ length: n + 1 }, (_, i) => f(i / n * 360).toArray()).flat());

export interface GroundView {
  place: Place;
  moment: SkyMoment;
  yaw: number;
  pitch: number;
  gfov: number;
  see: boolean;
  /** While "See through" comes on by itself for a birth by day: how far it is, 0 to 1. */
  through?: number;
  /** The height of the buttons' part of the picture, where names must not go. */
  buttons?: number;
  /** Where the "right now" widget lies over the picture: names keep off it too. */
  widget?: Box;
  /** How far the camera has pulled back: 0 on the ground, 1 in space. */
  zoom: number;
  /** Where the camera is going or has arrived. */
  space: boolean;
  look: Look;
  /** The eclipse view; it stays while the camera flies back from it. */
  eclipse?: {
    /** The sky the eclipse things are drawn for. */
    at: EclipseMoment;
    /** What is eclipsed; null while time races to it. */
    body: 'sun' | 'moon' | null;
    /** How far the eclipse things have come in, and the camera has moved in close. */
    eT: number;
    cT: number;
    /** How far the eclipse from the ground has come in: the Sun and Moon drawn large, and the sky dimmed. */
    gE: number;
    /** The person's own turning and zooming; kept within limits as it is drawn. */
    orbit: Orbit;
    /** False until the person turns the view: a hint takes some room until then. */
    turned: boolean;
    /** True while the eclipse view is open, false on the way back from it. */
    open: boolean;
    /** True while the person stands on the ground, or is going there. */
    ground: boolean;
  };
}

export interface GroundScene {
  /** What a tap or a mouse can reach in the last picture drawn. */
  hits(): Hit[];
  resize(width: number, height: number): void;
  draw(view: GroundView): void;
  dispose(): void;
}

/**
 * Throws when the browser has no WebGL. Body and compass names are written into `tags`;
 * `head` holds the title, which the names keep clear of.
 */
export function createGroundScene(canvas: HTMLCanvasElement, tags: HTMLElement, head: HTMLElement): GroundScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const colorManagement = ColorManagement.enabled;
  ColorManagement.enabled = false;
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene(), camera = new PerspectiveCamera(70, 1, .02, 900);

  // sky dome
  const skyMaterial = new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, depthTest: false,
    uniforms: { u: { value: new Vector3(0, 1, 0) }, s: { value: new Vector3(1, 0, 0) }, top: { value: new Color() }, low: { value: new Color() }, glow: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;uniform vec3 u,s,top,low;uniform float glow,a;void main(){vec3 n=normalize(d);float h=dot(n,u);vec3 c=mix(low,top,smoothstep(-.12,.65,h));float g=pow(max(dot(n,s),0.),5.)*(1.-smoothstep(0.,.55,abs(h)));c=mix(c,vec3(.93,.55,.34),g*glow*.85);gl_FragColor=vec4(c,a);}',
  });
  const dome = new Mesh(new SphereGeometry(500, 32, 24), skyMaterial);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  // stars, J2000 turned to the ecliptic of the date
  const starGroup = new Group(), equator = new Group();
  equator.quaternion.copy(TILT);
  starGroup.add(equator);
  scene.add(starGroup);
  const positions: number[] = [], sizes: number[] = [];
  for (let i = 0; i < STARS.length; i += 3) {
    positions.push(...dirE(STARS[i], STARS[i + 1]).multiplyScalar(400).toArray());
    sizes.push(Math.max(1.1, 6.6 - STARS[i + 2] * 1.02));
  }
  const starGeometry = points(positions);
  starGeometry.setAttribute('sz', new Float32BufferAttribute(sizes, 1));
  const starMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { o: { value: 1 }, px: { value: renderer.getPixelRatio() } },
    vertexShader: 'attribute float sz;uniform float px;varying float b;void main(){b=min(1.,sz/3.);gl_PointSize=sz*px;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float o;varying float b;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,.98,.92,(1.-smoothstep(.35,1.,r))*o*(.45+.55*b));}',
  });
  const stars = new Points(starGeometry, starMaterial);
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  equator.add(stars);
  const starLines = (indices: number[]) => {
    const segments: number[] = [];
    for (const l of indices.map(index => ZLINES[index])) {
      for (let i = 0; i + 3 < l.length; i += 2) {
        for (const j of [i, i + 2]) segments.push(...dirE(l[j], l[j + 1]).multiplyScalar(398).toArray());
      }
    }
    const mesh = new LineSegments(points(segments),
      new LineBasicMaterial({ color: 0xaebfd6, transparent: true, opacity: .3, depthWrite: false }));
    mesh.renderOrder = -8;
    mesh.frustumCulled = false;
    equator.add(mesh);
    return mesh;
  };
  // one set for each rashi's constellation, so the Moon's can be brighter, and one for the rest
  const rashiLines = ZODIAC_LINES.map(starLines);
  rashiLines.forEach((mesh, i) => { mesh.name = RASHIS[i]; });
  const otherLines = starLines(ZLINES.map((_, i) => i).filter(i => !ZODIAC_LINES.flat().includes(i)));

  // Earth and person
  const earthMap = earthTexture();
  earthMap.anisotropy = 8;
  const earthMaterial = lit(earthMap, .17, .18, .8);
  const axis = new Group(), earth = new Mesh(new SphereGeometry(1, 96, 64), earthMaterial);
  axis.quaternion.copy(TILT);
  axis.add(earth);
  scene.add(axis);
  const person = new Mesh(
    new PlaneGeometry(.5, 1).translate(0, .47, 0),
    new MeshBasicMaterial({ map: personTexture(), transparent: true, side: DoubleSide, alphaTest: .05 }),
  );
  person.renderOrder = 20;
  scene.add(person);

  const space = createSpaceObjects();
  scene.add(space.air);
  const eclipses = createEclipseObjects();

  // Moon and Sun; their centre slides from the person to the Earth
  const sky = new Group();
  scene.add(sky);
  const moonMap = canvas2d(1024, 512, c => {
    c.fillStyle = '#e2dfd8';
    c.fillRect(0, 0, 1024, 512);
    maria(c, 163, 163, true);
  });
  const moonMaterial = lit(moonMap, .16, .05, 0);
  const moon = new Mesh(new SphereGeometry(1, 48, 32), moonMaterial);
  moon.renderOrder = 6;
  sky.add(moon);
  const haloMap = canvas2d(256, 256, c => {
    const g = c.createRadialGradient(128, 128, 30, 128, 128, 128);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(.12, '#ffeccb99'); g.addColorStop(.4, '#ffd9a033'); g.addColorStop(1, '#ffc98000');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  const halo = new Sprite(new SpriteMaterial({ map: haloMap, transparent: true, depthWrite: false }));
  halo.renderOrder = 4;
  sky.add(halo);
  const sun = new Mesh(new SphereGeometry(1, 40, 24), new MeshBasicMaterial({ color: 0xfff6e2, transparent: true }));
  sun.renderOrder = 5;
  sky.add(sun);
  const coronaMap = coronaTexture();
  const corona = new Sprite(new SpriteMaterial({ map: coronaMap, transparent: true, depthWrite: false }));
  corona.renderOrder = 4;
  sky.add(corona);
  sky.add(space.flat, eclipses.group);

  // horizon and path of the Sun
  const horizon = new Line(
    ring(120, a => new Vector3(Math.cos(a * R) * 300, 0, Math.sin(a * R) * 300)),
    new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false }),
  );
  horizon.frustumCulled = false;
  scene.add(horizon);
  const ecliptic = new Line(
    ring(180, a => dirE(a).multiplyScalar(300)),
    new LineBasicMaterial({ color: 0xd8cdb8, transparent: true, opacity: .5, depthWrite: false }),
  );
  ecliptic.frustumCulled = false;
  scene.add(ecliptic);

  let W = 1, H = 1;
  const tagElements: HTMLSpanElement[] = [];
  let hits: Hit[] = [];

  return {
    hits: () => hits,

    resize(width, height) {
      W = width;
      H = height;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
    },

    draw({ place, moment, yaw, pitch, gfov, see, through = 1, buttons, widget, zoom: t, space: going, look: palette, eclipse }) {
      if (W < 2) return;
      const frame = frameAt(place, moment.gast), { up, east, north } = frame;
      const seeing = see ? through : 0;
      const sunDir = dirE(moment.sun), moonDir = dirE(moment.moon, moment.moonLatitude);
      const sunAlt = altaz(sunDir, frame).alt, moonAlt = altaz(moonDir, frame).alt;

      // the eclipse as the place has it; on the way back from it the Sun and Moon are the present ones
      const gE = eclipse?.gE ?? 0;
      const sunSeen = eclipse && { ...eclipse.at.sunSeen, ...(!eclipse.open && { at: sunDir }) };
      const moonSeen = eclipse && { ...eclipse.at.moonSeen, ...(!eclipse.open && { at: moonDir }) };
      const pair = gE > 0 && sunSeen && moonSeen ? sunAndMoon(sunSeen, moonSeen) : null;
      const total = pair && sunAlt > -1 ? pair.total : 0;
      const light = pair && sunAlt > -3 ? 1 - gE * smooth(.7, .998, pair.covered) : 1;
      const colours = skyColours(sunAlt, light, total * gE), u = skyMaterial.uniforms;
      const domeShown = 1 - smooth(.1, .6, t);
      u.top.value.setRGB(...colours.top);
      u.low.value.setRGB(...colours.low);
      u.u.value.copy(up);
      u.s.value.copy(sunDir);
      u.glow.value = colours.glow;
      u.a.value = domeShown * mix(1, mix(1, .3, colours.day), seeing);
      renderer.setClearColor(0x05070c);
      const starsShown = Math.max(colours.night, 1 - domeShown, .9 * seeing);
      starMaterial.uniforms.o.value = starsShown;
      const rashi = rashiIndex(moment.moon, moment.ayanamsa);
      const bright = mix(.26, .8, (1 - smooth(0, .25, t)) * (1 - gE));
      rashiLines.forEach((mesh, i) => { mesh.material.opacity = (i === rashi ? bright : .26) * starsShown; });
      otherLines.material.opacity = .26 * starsShown;
      starGroup.rotation.y = precession(moment.ms) * R;

      earth.rotation.y = moment.gast * R;
      earthMaterial.uniforms.s.value.copy(sunDir);
      earthMaterial.uniforms.o.value = mix(1, mix(.4, 1, t), seeing);
      earthMaterial.depthWrite = !(seeing > 0 && t < .5);

      const centre = up.clone().multiplyScalar(1 - t), k = Math.pow(9, 1 - t);
      sky.position.copy(centre);
      const shown = (altitude: number) =>
        Math.max(.45 * seeing, t > .02 ? smooth(.02, .3, t) : 0, smooth(-2, .5, altitude));
      const moonShown = shown(moonAlt), sunShown = shown(sunAlt);
      moon.position.copy(moonDir).multiplyScalar(4.2 * k);
      moon.scale.setScalar(mix(.3, .52, t) * k);
      moon.up.set(0, 1, 0);
      moon.lookAt(centre);
      moonMaterial.uniforms.s.value.copy(sunDir);
      moonMaterial.uniforms.o.value = moonShown;
      moonMaterial.uniforms.da.value = mix(1 - colours.day * .93, 1, 1 - domeShown);
      moon.visible = moonShown > .01;
      sun.position.copy(sunDir).multiplyScalar(6 * k);
      sun.scale.setScalar(mix(.34, .72, t) * k);
      halo.position.copy(sun.position);
      halo.scale.setScalar(mix(2.2, 3, t) * k);
      sun.material.opacity = halo.material.opacity = sunShown;
      sun.visible = halo.visible = sunShown > .01;
      const newMoon = Math.cos((moment.moon - moment.sun) * R) > 0;
      corona.visible = total > 0;
      moonMaterial.uniforms.nk.value.w = 0;
      if (pair) {
        // drawn large, with the Moon as far from the Sun as it covers
        const axis = sunSeen!.at.clone().cross(moonSeen!.at);
        if (newMoon && pair.apart < 40 && axis.length() > 1e-9) {
          const at = sunSeen!.at.clone().applyAxisAngle(axis.normalize(), drawnApart(pair.apart, pair.sunRadius) * R);
          moon.position.lerp(at.multiplyScalar(4.2 * k), gE);
        }
        const moonDrawn = newMoon ? SUN_DRAWN * pair.moonRadius / pair.sunRadius : 7.5, sunDrawn = Math.tan(SUN_DRAWN * R);
        moon.scale.setScalar(mix(moon.scale.x, Math.tan(moonDrawn * R) * 4.2 * k, gE));
        sun.scale.setScalar(mix(sun.scale.x, sunDrawn * 6 * k, gE));
        halo.scale.setScalar(mix(halo.scale.x, 6 * k * .62, gE));
        halo.material.opacity = sunShown * (1 - gE * smooth(.55, 1, pair.covered));
        corona.position.copy(sun.position);
        corona.scale.setScalar(sunDrawn * 6 * k * 5.1);
        corona.material.opacity = total * gE;
        moon.lookAt(centre);
        // the Moon's dark side takes the colour of the sky at the Sun's height, or black when total
        const behind = u.low.value.clone().lerp(u.top.value, smooth(-.12, .65, Math.sin(sunAlt * R)));
        moonMaterial.uniforms.nk.value.set(
          mix(behind.r, .01, total), mix(behind.g, .012, total), mix(behind.b, .02, total),
          newMoon ? gE * (1 - smooth(3, 12, pair.apart)) : 0,
        );
        if (newMoon && pair.apart < 6) {
          moonMaterial.uniforms.da.value = mix(moonMaterial.uniforms.da.value, 1, gE);
          moonMaterial.uniforms.o.value = Math.max(moonMaterial.uniforms.o.value, sunShown);
        }
      }
      const eT = eclipse?.eT ?? 0, cT = eclipse?.cT ?? 0, eclipsed = eclipse?.body ?? null;
      space.update(moment, sunDir, moonDir, centre, t, palette, eT);

      // how near the camera is to the eclipse: 1 is the whole picture
      const spaceFov = 34, tan = Math.tan(spaceFov / 2 * R);
      const tanV = Math.tan(17 * R), fitted = (w: number, h: number) => Math.max(w / (tanV * W / H), h / tanV);
      const whole = fitted(11.2, 10.6), close = eclipsed === 'moon' ? fitted(1.95, 1.95) : fitted(1.75, 1.85);
      const raw = Math.pow(close / whole, cT);
      const Y = new Vector3(0, 1, 0);
      // the camera's two places in the eclipse view, as angles from the Sun
      const aside = dirE(moment.sun + 90);
      const from = (a: number, e: number) => sunDir.clone().multiplyScalar(Math.cos(a * R) * Math.cos(e * R))
        .addScaledVector(aside, Math.sin(a * R) * Math.cos(e * R)).addScaledVector(Y, Math.sin(e * R));
      const toward2 = from(58, 45).lerp(eclipsed === 'moon' ? from(40, 14) : from(30, 16), cT).normalize();
      if (eclipse) {
        const elevation = Math.asin(toward2.y) / R;
        limitOrbit(eclipse.orbit, elevation, raw);
        const { ua, ue } = eclipse.orbit;
        if (ua || ue) {
          const el = (elevation + ue) * R, az = Math.atan2(toward2.z, toward2.x) + ua * R;
          toward2.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
        }
      }
      const near = raw * Math.exp(-(eclipse?.orbit.uz ?? 0));
      const shadow = eclipse && shadowAt(eclipse.at);
      const moonPlace = eclipse && drawnMoon(eclipse.at, shadow!);
      moonMaterial.uniforms.kind.value = 0;
      earthMaterial.uniforms.kind.value = 0;
      if (eclipse && shadow && moonPlace) {
        eclipses.update(eclipse.at, shadow, moonPlace, { eT, cT, near }, palette);
        const off = Math.hypot(shadow.ox, shadow.oy);
        moonMaterial.uniforms.kind.value = (eT > 0 || gE > 0 && eclipse.open) && shadow.syz && off < shadow.rp + .4 ? 1 : 0;
        moonMaterial.uniforms.shC.value.copy(offsetVector(eclipse.at.sun, shadow.ox, -shadow.oy)).divideScalar(MOON_RADIUS);
        moonMaterial.uniforms.rU.value = shadow.ru / MOON_RADIUS;
        moonMaterial.uniforms.rP.value = shadow.rp / MOON_RADIUS;
        moonMaterial.uniforms.cop.value = smooth(.55, 1, inUmbra(shadow));
        if (shadow.syz === 0 && off < 1.7 && eT > .5) {
          earthMaterial.uniforms.kind.value = 2;
          earthMaterial.uniforms.shC.value.copy(offsetVector(eclipse.at.sun, shadow.ox, shadow.oy));
          earthMaterial.uniforms.rU.value = .035;
          earthMaterial.uniforms.rP.value = .55;
        }
      } else {
        eclipses.group.visible = false;
      }
      if (eT > 0 && moonPlace) {
        moon.position.lerp(moonPlace, eT);
        moon.scale.setScalar(mix(moon.scale.x, MOON_RADIUS, eT));
        moon.lookAt(centre);
        sun.position.lerp(sunDir.clone().multiplyScalar(12.5), eT);
        sun.scale.setScalar(mix(sun.scale.x, 1.25, eT));
        halo.position.copy(sun.position);
        halo.scale.setScalar(mix(halo.scale.x, 5.6, eT));
      }

      const onGround = 1 - smooth(0, .25, t);
      horizon.position.copy(up);
      horizon.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
      horizon.material.opacity = .45 * onGround;
      ecliptic.position.copy(up);
      ecliptic.material.opacity = .45 * onGround * starsShown;
      horizon.visible = ecliptic.visible = onGround > 0;

      // camera: from behind the person to high above the plane of the Sun and Moon
      const portrait = W / H < 1, fov = mix(gfov, spaceFov, smooth(0, .8, t));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      const heading = north.clone().multiplyScalar(Math.cos(yaw * R)).addScaledVector(east, Math.sin(yaw * R));
      const eye = up.clone().multiplyScalar(1.15).addScaledVector(heading, -.44);
      const forward = heading.clone().multiplyScalar(Math.cos(pitch * R)).addScaledVector(up, Math.sin(pitch * R));
      const fit = 9.7;
      const distance = Math.max(fit / (tan * W / H), fit / (tan * (H < 560 ? .80 : .84)));
      const above = new Vector3(0, 1, 0).multiplyScalar(Math.cos(12 * R)).addScaledVector(sunDir, -Math.sin(12 * R));
      const target3 = new Vector3(), top = sunDir.clone();
      let far = distance;
      if (eT > 0) {
        const lunar = eclipsed === 'moon';
        target3.copy(sunDir).multiplyScalar(2.9)
          .lerp(lunar ? sunDir.clone().multiplyScalar(-RING) : new Vector3(), cT).multiplyScalar(eT);
        above.lerp(toward2, eT).normalize();
        far = distance * Math.pow(whole * near / distance, eT);
        top.lerp(Y, eT).normalize();
      }
      const start = eye.clone().normalize();
      const turn = new Quaternion().setFromUnitVectors(start, above);
      const toward = start.clone().applyQuaternion(new Quaternion().slerp(turn, smooth(.1, 1, t)));
      camera.position.copy(toward).multiplyScalar(eye.length() * Math.pow(far / eye.length(), t)).addScaledVector(target3, t);
      if (t === 0) camera.position.copy(eye);
      const look = (position: Vector3, ahead: Vector3, upward: Vector3) =>
        new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(position, position.clone().add(ahead), upward));
      camera.quaternion.copy(look(eye, forward, up))
        .slerp(look(camera.position, target3.clone().sub(camera.position), top), smooth(0, .36, t));
      camera.setViewOffset(W, H, 0, Math.round((portrait ? -4 : -H * .01) * t), W, H);
      camera.updateMatrixWorld();

      // the person faces the camera and stands on up
      person.position.copy(up);
      person.scale.setScalar(mix(.2, mix(1.5, .42, eT), smooth(.15, 1, t)));
      const toCamera = camera.position.clone().sub(person.position);
      const x = up.clone().cross(toCamera).normalize(), z = x.clone().cross(up).normalize();
      person.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, up, z));
      renderer.render(scene, camera);

      // names
      interface Name {
        /** Where to try it, the best first; the places may depend on its width. */
        at: (width: number) => [number, number][];
        avoid?: Label['avoid'];
        strict?: Label['strict'];
        text: string;
        className: string;
        rank: number;
        /** The word whose meaning the whole name shows, or its parts that each show one. */
        word?: string;
        parts?: { text: string; word: string }[];
        /** A tap reaches this even when there is no room to write the name. */
        anchor?: [number, number];
        verse?: Hit['verse'];
      }
      const names: Name[] = [];
      hits = [];
      // the eclipse from the ground has no names on it
      const onlyEclipse = gE > .5;
      const inEclipseSpace = Boolean(eclipse?.open && !eclipse.ground);
      const project = (v: Vector3): [number, number] | null => {
        const q = v.clone().project(camera);
        return q.z < 1 && q.z > -1 ? [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H] : null;
      };
      const name = (v: Vector3, text: string, className: string, dy: number, more: Partial<Name> = {}) => {
        const q = project(v);
        if (q && text) names.push({ at: () => [[q[0], q[1] + dy]], text, className, rank: 3, ...more });
      };
      /** Where a tap reaches `v`; a word's place is its own, not its name's. */
      const target = (v: Vector3, hit: Omit<Hit, 'x' | 'y'>) => {
        const q = project(v);
        if (q) hits.push({ x: q[0], y: q[1], ...hit });
      };
      const radius = (r: number, away: number) => r / away / Math.tan(fov / 2 * R) * H / 2;
      const moonAt = moon.position.clone().add(centre), sunAt = sun.position.clone().add(centre);
      const moonRadius = radius(moon.scale.x, moonAt.distanceTo(camera.position));
      const sunRadius = radius(sun.scale.x, sunAt.distanceTo(camera.position));
      if (moonShown > .3 && (t < .08 || t > .92)) target(moonAt, { verse: 'moon' });
      // close up on a ring of Sun, the Moon's name would cover it
      if (moonShown > .3) name(moonAt, onlyEclipse && newMoon || cT > .5 && eclipsed === 'sun' && near < .4 ? '' : 'Moon' + (t < .1 && moonAlt < -1 ? ' (below you)' : ''), '', moonRadius + 12, { rank: 0 });
      if (sunShown > .3) name(sunAt, onlyEclipse ? '' : 'Sun' + (t < .1 && sunAlt < -1 ? ' (below you)' : ''), '', sunRadius + (t > .5 ? 10 : 14));
      /** A point, then places further and further from it, for a name that has to show. */
      const around = (x: number, y: number): [number, number][] => [
        [x, y], [x, y - 18], [x, y + 18], [x, y - 36], [x, y + 36],
        ...[40, 70, 100, 140].flatMap(d => [[1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]
          .map(([i, j]) => [x + i * d, y + j * d] as [number, number])),
      ];
      // the ring names wait until the camera has all but arrived
      if (t > .92 && eclipse && shadow && moonPlace && eT > .9) {
        const earthRadius = radius(1, camera.position.length());
        for (const { at, text, className, word, dy } of eclipseNames(eclipse.at, shadow, eclipsed, near, moonPlace, earthRadius)) {
          const q = project(at);
          // Rahu and Ketu go before the Sun and Moon too, and move down when something is in the way
          if (q && className === 'node') {
            names.push({ at: () => [0, 22, 44, 66].map(down => [q[0], q[1] + dy + down]), text, className, rank: -1, word, anchor: q });
          } else name(at, text, className, dy);
          if (text === 'Earth') target(at, { verse: 'you' });
        }
      } else if (t > .92 && eT < .1) {
        for (const spaceName of spaceNames(moment, W)) {
          const { at, text, className, word, verse, rank = 3 } = spaceName;
          const q = project(at);
          if (!q) continue;
          const [x, y] = q;
          names.push({
            at: () => (rank === 2 ? around(x, y) : [[x, y]]),
            text, className, rank, word, verse, anchor: word || verse ? q : undefined,
          });
        }
        target(new Vector3(), { verse: 'you' });
      }
      if (t < .08 && !onlyEclipse) {
        for (const [text, a] of [['North', 0], ['East', 90], ['South', 180], ['West', 270]] as const) {
          name(up.clone().addScaledVector(north, Math.cos(a * R) * 300).addScaledVector(east, Math.sin(a * R) * 300), text, 'dim', 10);
        }
        target(up.clone().multiplyScalar(1.08), { verse: 'you' });
        const q = project(moonAt);
        if (starsShown > .5 && moonShown > .3 && q) {
          const nakshatra = NAKSHATRAS[nakshatraIndex(moment.moon, moment.ayanamsa)];
          const [x, y] = q, under = moonRadius + 29;
          names.push({
            // under the Moon; where something is in the way, above it, then beside it, then further off
            at: width => {
              const beside = moonRadius + width / 2 + 6;
              return [under, under + 18, 12 - under, -under - 6, 0, under + 44, -under - 30, under + 80, under + 130, under + 170]
                .flatMap(dy => [0, -beside, beside].map(dx => [x + dx, y + dy] as [number, number]));
            },
            text: `in ${nakshatra}, in ${RASHIS[rashi]}`, className: 'dim', rank: 1,
            parts: [{ text: `in ${nakshatra},`, word: nakshatra }, { text: `in ${RASHIS[rashi]}`, word: RASHIS[rashi] }],
          });
        }
        if (starsShown > .5) {
          // with the Earth solid, what is below the horizon is hidden, and so is its name
          const seen = (v: Vector3) => (see || altaz(v, frame).alt > -2 ? project(v.clone().multiplyScalar(398)) : null);
          // nearer another constellation's lines, the name of the Moon's rashi would be read as theirs.
          // The camera may not reach a Moon under the horizon: then only lines in clear view count,
          // and with none of its own nearest, the name is left out.
          const under = moonAlt < 0;
          const lines = RASHIS.flatMap((_, i) => constellationLines(i, moment.ms).map(seen)
            .flatMap(at => (at && at[0] >= 0 && at[0] <= W && at[1] >= 0 && at[1] <= H ? [{ i, at }] : [])));
          const wrong = (x: number, y: number) => {
            let nearest = under ? -1 : rashi, least = Infinity;
            for (const { i, at } of lines) {
              if (under && clear.some(([l, top, r, bottom]) => at[0] > l && at[0] < r && at[1] > top && at[1] < bottom)) continue;
              const away = Math.hypot(at[0] - x, at[1] - y);
              if (away < least) [nearest, least] = [i, away];
            }
            return nearest !== rashi;
          };
          RASHIS.forEach((text, i) => {
            const theMoons = i === rashi;
            // the Moon's rashi may also go by one of its stars, when its middle is taken or off the picture
            const places = [constellationMiddle(i, moment.ms), ...(theMoons ? constellationStars(i, moment.ms) : [])]
              .flatMap((v, n) => {
                const at = seen(v);
                return at ? [[at[0], at[1] + (n ? 14 : 0)] as [number, number]] : [];
              });
            if (theMoons) {
              // and where its stars are all covered, a little way off them
              for (const [x, y] of constellationStars(i, moment.ms).map(seen).filter(at => at !== null)) {
                for (const d of [25, 50, 75]) {
                  places.push([x - d, y], [x + d, y], [x, y - d], [x, y + d], [x - d, y + d], [x + d, y + d], [x - d, y - d], [x + d, y - d]);
                }
              }
            }
            if (places.length) {
              names.push({ at: () => places, avoid: theMoons ? wrong : undefined, strict: theMoons && under, text, className: theMoons ? '' : 'dim', rank: theMoons ? 2 : 4, word: text });
            }
          });
        }
      }

      // names stay off the title, the buttons, the Moon, the Sun, the person and each other
      // the title and the lines under it are as wide as their words
      const titleRight = head.offsetLeft + Math.max(0, ...Array.from(head.children, line => (line as HTMLElement).offsetWidth));
      const clear: Box[] = [
        [-Infinity, -Infinity, titleRight, head.offsetTop + head.offsetHeight + 6],
        [-Infinity, H - (buttons ?? (W < 560 && (inEclipseSpace || !going) ? 112 : 62)), going && !inEclipseSpace ? 215 : 640, Infinity],
        ...(widget ? [widget] : []),
      ];
      const disc = (v: Vector3, r: number) => {
        const q = project(v);
        if (q) clear.push([q[0] - r, q[1] - r, q[0] + r, q[1] + r]);
      };
      if (inEclipseSpace) {
        // the hint to drag is under the title until the first turn; the shadows' names may lie on the Moon
        if (!eclipse!.turned) clear.push([-Infinity, -Infinity, 250, 120]);
      } else {
        if (moon.visible) disc(moonAt, moonRadius);
        if (sun.visible) disc(sunAt, sunRadius);
      }
      if (t < .08) {
        // the child grows with the picture, and raises one arm to the right
        const feet = project(up.clone()), top = project(up.clone().multiplyScalar(1.2));
        if (feet && top) clear.push([top[0] - (feet[1] - top[1]) * .16, top[1], top[0] + (feet[1] - top[1]) * .24, feet[1]]);
      } else if (!inEclipseSpace) {
        person.updateMatrixWorld();
        const corners = [[-.25, -.03], [.25, -.03], [-.25, .97], [.25, .97]]
          .map(([x, y]) => project(new Vector3(x, y, 0).applyMatrix4(person.matrixWorld)));
        if (corners.every(c => c)) {
          const xs = corners.map(c => c![0]), ys = corners.map(c => c![1]);
          clear.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        }
      }

      /** Makes a name with a meaning reachable with the keyboard, or takes that away. */
      const reach = (element: HTMLElement, word?: string) => {
        if (word) {
          element.tabIndex = 0;
          element.dataset.w = word;
          element.setAttribute('role', 'button');
          element.setAttribute('aria-describedby', 'tip');
        } else {
          for (const attribute of ['tabindex', 'data-w', 'role', 'aria-describedby']) element.removeAttribute(attribute);
        }
      };
      const labels = names.map(({ text, className, word, parts }, n) => {
        let element = tagElements[n];
        if (!element) {
          element = tagElements[n] = document.createElement('span');
          tags.append(element);
        }
        element.className = className;
        element.hidden = false;
        // written again only when the words change, so a part keeps the keyboard's focus
        if (element.textContent !== text || element.childElementCount !== (parts?.length ?? 0)) {
          element.textContent = parts ? '' : text;
          parts?.forEach((part, i) => {
            const child = document.createElement('em');
            child.textContent = part.text;
            reach(child, part.word);
            element.append(...(i ? [' ', child] : [child]));
          });
        }
        reach(element, word);
        if (word || parts) element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', 'true');
        return element;
      });
      const places = placeLabels(labels.map((element, n) => {
        const width = element.offsetWidth, height = element.offsetHeight;
        const { at, avoid, strict, rank } = names[n];
        return { width, height, at: at(width), avoid, strict, rank };
      }), clear, W, H);
      places.forEach((place, n) => {
        const element = labels[n], { word, verse, anchor, parts } = names[n];
        element.hidden = !place;
        if (place) element.style.transform = `translate(${place.left}px,${place.top}px)`;
        if (anchor) hits.push({ x: anchor[0], y: anchor[1], word, verse });
        else if (place) {
          const middle = place.top + element.offsetHeight / 2;
          if (word) hits.push({ x: place.left + element.offsetWidth / 2, y: middle, word });
          parts?.forEach((part, i) => {
            const child = element.children[i] as HTMLElement;
            hits.push({ x: place.left + child.offsetLeft + child.offsetWidth / 2, y: middle, word: part.word });
          });
        }
      });
      for (let n = names.length; n < tagElements.length; n++) tagElements[n].hidden = true;
    },

    dispose() {
      scene.traverse(object => {
        const { geometry, material } = object as Mesh;
        geometry?.dispose();
        if (material) (material as MeshBasicMaterial).dispose();
      });
      for (const map of [earthMap, moonMap, haloMap, coronaMap, ...eclipses.group.children.map(o => ((o as Mesh).material as MeshBasicMaterial | undefined)?.map), (person.material as MeshBasicMaterial).map]) map?.dispose();
      renderer.dispose();
      tags.replaceChildren();
      ColorManagement.enabled = colorManagement;
    },
  };
}
