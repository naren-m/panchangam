// The panel of the eclipse view, ported from docs/prototypes/eclipse/index.html: the disc as it is
// seen now, the words, "What is what", the coming eclipses, and four verses with their sums.
import { useEffect, useRef, type Ref } from 'react';
import type { ComingEclipse } from '../../services/eclipseApi';
import { sunAndMoon } from './eclipseGround';
import { MOON_RADIUS, inUmbra, shadowAt, type EclipseMoment } from './eclipseMath';
import { comingWords, eclipseWords, raceWords } from './eclipseText';
import { ECLIPSE_VERSES, type EclipseVerseKey } from './eclipseVerses';
import { maria } from './maria';
import { R, TILT, clamp, mix, mod, moonFromSun, smooth, type Rgb } from './skyMath';
import type { EclipseView } from './useEclipse';
import { VerseText } from './VerseText';

const TO_EQUATOR = TILT.clone().invert();
/** East and north of the equator, degrees: the disc is drawn with north up. */
const onEquator = (at: EclipseMoment['sunSeen']['at']) => {
  const v = at.clone().applyQuaternion(TO_EQUATOR);
  return { ra: Math.atan2(-v.z, v.x) / R, dec: Math.asin(clamp(v.y, -1, 1)) / R };
};

function drawSun(c: CanvasRenderingContext2D, { sunSeen, moonSeen }: EclipseMoment) {
  const { sunRadius, moonRadius, total } = sunAndMoon(sunSeen, moonSeen);
  c.fillStyle = '#0b0f16';
  c.fillRect(-156, -156, 312, 312);
  const scale = 96 / sunRadius, sun = onEquator(sunSeen.at), moon = onEquator(moonSeen.at);
  if (total > 0) {
    const g = c.createRadialGradient(0, 0, 90, 0, 0, 156);
    g.addColorStop(0, `rgba(235,240,255,${.9 * total})`);
    g.addColorStop(.35, `rgba(200,215,245,${.3 * total})`);
    g.addColorStop(1, 'rgba(200,215,245,0)');
    c.fillStyle = g;
    c.fillRect(-156, -156, 312, 312);
  }
  c.fillStyle = '#fff1cf';
  c.beginPath();
  c.arc(0, 0, 96, 0, 7);
  c.fill();
  c.fillStyle = '#05070b';
  c.beginPath();
  c.arc(-(mod(moon.ra - sun.ra + 180, 360) - 180) * Math.cos(sun.dec * R) * scale, -(moon.dec - sun.dec) * scale, moonRadius * scale, 0, 7);
  c.fill();
}

function drawMoon(c: CanvasRenderingContext2D, moment: EclipseMoment) {
  const r = 112, diff = moonFromSun(moment.sun, moment.moon), k = Math.cos(diff * R), side = diff < 180 ? 1 : -1;
  c.fillStyle = '#24272d';
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.save();
  c.scale(side, 1);
  c.beginPath();
  c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  c.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  c.clip();
  c.scale(side, 1);
  c.fillStyle = '#e2dfd8';
  c.fillRect(-r, -r, 2 * r, 2 * r);
  maria(c, r, r, false);
  const shadow = shadowAt(moment);
  if (shadow.syz && Math.hypot(shadow.ox, shadow.oy) < shadow.rp + .3) {
    // the Earth's shadow, from dark gray to copper as the Moon goes in
    const scale = r / MOON_RADIUS, x = shadow.ox * scale, y = shadow.oy * scale;
    const g = c.createRadialGradient(x, y, 0, x, y, shadow.rp * scale);
    const edge = shadow.ru / shadow.rp, copper = smooth(.55, 1, inUmbra(shadow));
    const colour = (a: Rgb, b: Rgb) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], copper)))})`;
    c.globalCompositeOperation = 'multiply';
    g.addColorStop(0, colour([26, 16, 14], [104, 38, 20]));
    g.addColorStop(edge * .8, colour([30, 19, 16], [168, 70, 36]));
    g.addColorStop(edge * .98, colour([52, 40, 38], [206, 112, 66]));
    g.addColorStop(Math.min(1, edge * 1.05), '#8d8a88');
    g.addColorStop(1, '#fff');
    c.fillStyle = g;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}

/** The Sun with the Moon in front of it, or the Moon in the Earth's shadow, as it is seen from the place. */
function Disc({ moment, sun, latitude }: { moment: EclipseMoment; sun: boolean; latitude: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!.getContext('2d');
    if (!c) return;
    const flip = latitude < 0 ? -1 : 1;
    c.setTransform(1, 0, 0, 1, 156, 156);
    c.clearRect(-156, -156, 312, 312);
    c.save();
    c.beginPath();
    c.arc(0, 0, 155, 0, 7);
    c.clip();
    c.scale(flip, flip);
    if (sun) drawSun(c, moment);
    else drawMoon(c, moment);
    c.restore();
  }, [moment, sun, latitude]);
  return <canvas id="face2" ref={canvas} width="312" height="312" role="img" aria-label="The eclipse as seen from Earth" />;
}

const KEY = [
  ['Rahu', 'Where the Moon crosses the Sun\'s path going north', '#d08a55', ''],
  ['Ketu', 'Where it crosses going south, always opposite Rahu', '#86b3e0', ''],
  ['Moon\'s path', 'The tilted ring', '#c9ccd2', 'ln'],
  ['Sun\'s path', 'The flat ring, as we see it from Earth', '#d9b77c', 'ln'],
  ['Shadows', 'One behind the Earth, a thin one behind the Moon', '#7c8fb0', ''],
] as const;

interface EclipsePanelProps {
  view: EclipseView;
  verse: EclipseVerseKey;
  onVerse: (verse: EclipseVerseKey) => void;
  onEclipse: (eclipse: ComingEclipse) => void;
  bookRef: Ref<HTMLDivElement>;
}

export function EclipsePanel({ view, verse, onVerse, onEclipse, bookRef }: EclipsePanelProps) {
  const { eclipse, coming, home, place, moment } = view;
  const words = eclipse ? eclipseWords(eclipse, moment, place, home) : raceWords(moment);
  const shown = ECLIPSE_VERSES.find(v => v.key === verse)!;
  // the sums stand still while time races
  const settled = useRef(moment);
  if (eclipse) settled.current = moment;

  return (
    <>
      <div className="tithi">
        <Disc moment={moment} sun={eclipse?.body === 'sun'} latitude={place.latitude} />
        <div>
          <h2 id="eName">{words.name}</h2>
          <p id="eDate">{words.date}</p>
          <p className="cap" id="eCap">{words.covered}</p>
        </div>
      </div>
      <p id="eWhy">{words.why}</p>
      <p id="eHome">{words.home}</p>
      <h3>What is what</h3>
      <dl className="key">
        {KEY.map(([name, means, background, shape]) => (
          <div key={name}><dt><i className={shape} style={{ background }} />{name}</dt><dd>{means}</dd></div>
        ))}
      </dl>
      <h3>Coming eclipses</h3>
      <div id="eList">
        {coming.map(one => {
          const { date, name, where } = comingWords(one, home);
          return (
            <button key={one.middle} type="button" aria-pressed={one.middle === eclipse?.middle} onClick={() => onEclipse(one)}>
              <span>{date}</span><small className={one.local.visible ? 'yes' : undefined}>{where}</small><small>{name}</small>
            </button>
          );
        })}
      </div>
      <div id="book" ref={bookRef}>
        <h2>What the Surya Siddhanta says</h2>
        <div className="tabs">
          {ECLIPSE_VERSES.map(v => (
            <button key={v.key} type="button" aria-pressed={v.key === verse} onClick={() => onVerse(v.key)}>{v.tab}</button>
          ))}
        </div>
        <div className="verse">
          <VerseText text={shown.verse} sum={shown.sum(settled.current)} note={shown.note && ` ${shown.note}`} />
        </div>
      </div>
    </>
  );
}
