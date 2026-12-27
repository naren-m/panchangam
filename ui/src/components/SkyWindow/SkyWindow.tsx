// The sky window (#204): the view from the ground and from space. Ported from
// docs/prototypes/204-sky-window/index.html. Reached only at #sky-window.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useDaySky } from '../../hooks/useDaySky';
import type { Settings } from '../../types/panchangam';
import { createGroundScene, type GroundScene } from './groundScene';
import { PLACES, aimAt, altaz, clamp, dirE, frameAt, mix, momentAt, sliderTime, toMoment, type Place, type SkyMoment } from './skyMath';
import { useMonthSky } from './useMonthSky';
import './SkyWindow.css';

const HALF_DAY_MINUTES = 720;
const HALF_MONTH_MINUTES = 21_600;
const CAMERA_MOVE_MS = 2600;
const PAGE_BACKGROUND = '#101215';
const FONTS = 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&family=Spectral:wght@400;500&display=swap';

const format = (place: Place, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, ...options }).format(ms);

/** The place's calendar date at `ms`, moved by whole days, as YYYY-MM-DD. */
function dateAt(place: Place, ms: number, shift: number): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: place.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(ms);
  return new Date(Date.parse(day) + shift * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The slider reaches 12 hours each way, and a sky day runs sunrise to sunrise,
 * so three days are loaded: yesterday, today and tomorrow.
 */
function useSkyMoments(place: Place, base: number) {
  const settings: Settings = {
    calculation_method: 'Drik', locale: 'en', region: place.name, time_format: '12',
    location: { ...place, region: place.name },
  };
  const before = useDaySky(dateAt(place, base, -1), settings);
  const today = useDaySky(dateAt(place, base, 0), settings);
  const after = useDaySky(dateAt(place, base, 1), settings);
  const moments = useMemo(
    () => [before.data, today.data, after.data]
      .flatMap(day => day?.snapshots ?? [])
      .map(snapshot => toMoment(snapshot, place.longitude))
      .sort((a, b) => a.ms - b.ms),
    [before.data, today.data, after.data, place.longitude],
  );
  return { moments, failed: Boolean(before.error || today.error || after.error) };
}

const directionOf = (body: 'sun' | 'moon', m: SkyMoment) =>
  body === 'sun' ? dirE(m.sun) : dirE(m.moon, m.moonLatitude);

export function SkyWindow() {
  const [placeIndex, setPlaceIndex] = useState(0);
  const [base, setBase] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [live, setLive] = useState(true);
  const [see, setSee] = useState(false);
  const [space, setSpace] = useState(false);
  const [month, setMonth] = useState(false);
  const [noPicture, setNoPicture] = useState(false);

  const place = PLACES[placeIndex];
  // In space the month goes by the hour; on the ground by the day, at the same clock time.
  const step = !month ? 5 : space ? 60 : 1440;
  const half = month ? HALF_MONTH_MINUTES : HALF_DAY_MINUTES;
  const timeAt = (minutes: number) => sliderTime(place.timezone, base, minutes, month && !space);
  const now = timeAt(offset);
  const day = useSkyMoments(place, base);
  const monthSky = useMonthSky(place, base, month);
  // The other set covers the moment while one is still loading.
  const moment = useMemo(() => {
    const [first, second] = month ? [monthSky.moments, day.moments] : [day.moments, monthSky.moments];
    return momentAt(first, now) ?? momentAt(second, now);
  }, [month, monthSky.moments, day.moments, now]);
  const failed = (day.failed && !moment) || (month && monthSky.failed);

  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const scene = useRef<GroundScene | null>(null);
  // the scene that already has its one redraw for late fonts
  const redrawnForFonts = useRef<GroundScene | null>(null);
  const camera = useRef({ yaw: 0, pitch: 14, gfov: 76, zoom: 0 });
  // Set at once by go(), so a second turn of the wheel does not start the move again.
  const going = useRef(false);
  const animation = useRef(0);
  // What to turn to when the sky arrives: on opening, whichever body is up; after a new place, the Moon.
  const pendingAim = useRef<'open' | 'moon' | null>('open');
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; far: number } | null>(null);
  const latest = useRef({ place, moment, see, space });
  latest.current = { place, moment, see, space };

  const aim = useCallback((body: 'sun' | 'moon', m: SkyMoment, at: Place, width: number, height: number) => {
    Object.assign(camera.current, aimAt(altaz(directionOf(body, m), frameAt(at, m.gast)), width, height));
  }, []);

  const draw = useCallback(() => {
    const { place: at, moment: m, see: through, space: away } = latest.current;
    if (m) scene.current?.draw({ place: at, moment: m, see: through, space: away, ...camera.current });
  }, []);

  // The prototype's body is dark, so nothing white shows when a phone scrolls past the end.
  useEffect(() => {
    const page = [document.documentElement, document.body];
    const before = page.map(element => element.style.background);
    page.forEach(element => { element.style.background = PAGE_BACKGROUND; });
    return () => page.forEach((element, i) => { element.style.background = before[i]; });
  }, []);

  useEffect(() => {
    let created: GroundScene;
    try {
      created = createGroundScene(canvas.current!, tags.current!);
    } catch (error) {
      console.error(error);
      setNoPicture(true);
      return;
    }
    scene.current = created;
    const size = () => {
      created.resize(stage.current!.clientWidth, stage.current!.clientHeight);
      draw();
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(stage.current!);
    return () => {
      observer.disconnect();
      created.dispose();
      scene.current = null;
    };
  }, [draw]);

  useEffect(() => {
    if (moment && pendingAim.current) {
      const frame = frameAt(place, moment.gast);
      const up = (body: 'sun' | 'moon') => altaz(directionOf(body, moment), frame).alt >= 0;
      // The prototype aims on opening before its stage has a size, so phones open
      // with the wide framing; its approved screenshots show that.
      const opening = pendingAim.current === 'open';
      const { clientWidth, clientHeight } = stage.current!;
      aim(opening && !up('moon') && up('sun') ? 'sun' : 'moon', moment, place,
        opening ? 1 : clientWidth, opening ? 1 : clientHeight);
      pendingAim.current = null;
    }
    draw();
    // Names are measured as they are drawn, maybe before their font arrives, so draw once more when it has.
    const drawn = scene.current;
    if (moment && drawn && redrawnForFonts.current !== drawn) {
      redrawnForFonts.current = drawn;
      document.fonts?.ready.then(() => { if (scene.current === drawn) draw(); });
    }
  }, [moment, see, space, place, aim, draw]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (live && !document.hidden) setBase(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, [live]);

  /** Keeps the moment on show, and starts the slider again from its middle. */
  const restartSlider = (wholeMonth: boolean) => {
    setMonth(wholeMonth);
    setBase(now);
    setOffset(0);
  };

  const go = (away: boolean) => {
    going.current = away;
    setSpace(away);
    restartSlider(away);
    cancelAnimationFrame(animation.current);
    if (!away && moment) aim('moon', moment, place, stage.current!.clientWidth, stage.current!.clientHeight);
    const target = away ? 1 : 0;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      camera.current.zoom = target;
      draw();
      return;
    }
    const from = camera.current.zoom, began = performance.now();
    const frame = (at: number) => {
      const k = clamp((at - began) / CAMERA_MOVE_MS, 0, 1);
      camera.current.zoom = k === 1 ? target : mix(from, target, k * k * k * (k * (k * 6 - 15) + 10));
      draw();
      if (k < 1) animation.current = requestAnimationFrame(frame);
    };
    animation.current = requestAnimationFrame(frame);
  };
  const latestGo = useRef(go);
  latestGo.current = go;

  useEffect(() => {
    const element = canvas.current!;
    // React's wheel listener is passive, and the page must not scroll under the zoom.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      const away = e.deltaY > 0;
      if (away !== going.current) latestGo.current(away);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', wheel);
      cancelAnimationFrame(animation.current);
    };
  }, []);

  const find = (body: 'sun' | 'moon') => {
    if (!moment) return;
    aim(body, moment, place, stage.current!.clientWidth, stage.current!.clientHeight);
    if (altaz(directionOf(body, moment), frameAt(place, moment.gast)).alt < 0) setSee(true);
    draw();
  };

  const startDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, yaw: camera.current.yaw, pitch: camera.current.pitch, far: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    const from = drag.current;
    if (!from || going.current) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from.far = Math.max(from.far, Math.hypot(dx, dy));
    if (from.far <= 6) return;
    camera.current.yaw = from.yaw - dx * .18;
    camera.current.pitch = clamp(from.pitch + dy * .18, -25, 80);
    draw();
  };
  const endDrag = () => { drag.current = null; };

  const end = (minutes: number) =>
    format(place, timeAt(minutes), month ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric' });

  return (
    <main className="sky-window">
      <link rel="stylesheet" href={FONTS} />
      <section id="stage" ref={stage} aria-label="Sky picture">
        <canvas id="gl" ref={canvas} role="img" aria-label="You on top of the globe, with the Sun, Moon and stars"
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />
        <div id="tags" ref={tags} aria-hidden="true" />
        <div className="head">
          <h1>{space ? 'Sun, Moon and tithi' : `The sky above ${place.name}`}</h1>
          <p id="when">
            {place.name}, {format(place, now, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
            {live ? ' (now)' : ''}
          </p>
          {failed && <p role="alert">Could not load the sky numbers. Check your connection.</p>}
        </div>
        {noPicture && <p id="err">The picture could not load here. The numbers and verses still work if the page has a connection.</p>}
        <div className="acts">
          <button type="button" id="zoom" onClick={() => go(!space)}>{space ? 'Back to the ground' : 'Pull back to space'}</button>
          {!space && (
            <>
              <button type="button" onClick={() => find('moon')}>Find the Moon</button>
              <button type="button" onClick={() => find('sun')}>Find the Sun</button>
              <button type="button" aria-pressed={see} onClick={() => setSee(on => !on)}>See through</button>
            </>
          )}
        </div>
      </section>
      <section className="panel">
        <div className="row">
          <div className="seg" role="group" aria-label="Slider length">
            <button type="button" aria-pressed={!month} onClick={() => restartSlider(false)}>One day</button>
            <button type="button" aria-pressed={month} onClick={() => restartSlider(true)}>One month</button>
          </div>
          <button type="button" id="now" disabled={live}
            onClick={() => { setLive(true); setBase(Date.now()); setOffset(0); }}>Now</button>
        </div>
        <input type="range" id="time" aria-label="Slide time" min={-half} max={half} step={step}
          value={offset} onChange={e => { setOffset(Number(e.target.value)); setLive(false); }} />
        <div className="ends"><span>{end(-half)}</span><span>{end(half)}</span></div>
        <div className="row place">
          <label htmlFor="place">Standing in</label>
          <select id="place" value={placeIndex}
            onChange={e => { pendingAim.current = 'moon'; setPlaceIndex(Number(e.target.value)); }}>
            {PLACES.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
          </select>
        </div>
        <p className="note">
          Sun and Moon use modern positions, and nakshatras use the Lahiri ayanamsa. Sizes and distances are not to
          scale, and the Moon and Sun are drawn much bigger than they look. Stars and star lines: d3-celestial,
          © 2015 Olaf Frohn, BSD licence. Coastlines: Natural Earth.
        </p>
      </section>
    </main>
  );
}
