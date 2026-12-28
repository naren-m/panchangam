// The sky window (#204): the view from the ground and from space. Ported from
// docs/prototypes/204-sky-window/index.html. The first page.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useDaySky } from '../../hooks/useDaySky';
import { lastSavedAt, mergeSpans, type SavedSpan } from '../../services/savedSky';
import type { Settings } from '../../types/panchangam';
import { SavedNotice } from '../common/SavedNotice/SavedNotice';
import { createGroundScene, type GroundScene } from './groundScene';
import type { VerseKey } from './panelVerses';
import {
  PLACES, aimAt, altaz, clamp, dateAt, dirE, frameAt, hitAt, mix, momentAt, moonAndRashi, skyColours, sliderTime, toMoment, wordAt,
  type Place, type SkyMoment,
} from './skyMath';
import { SkyPanel } from './SkyPanel';
import { Note, OtherPages } from './SkyWindowLoading';
import { useLook } from './useLook';
import { useMonthSky } from './useMonthSky';
import { usePanelDay } from './usePanelDay';
import { useTip } from './useTip';
import './SkyWindow.css';

const HALF_DAY_MINUTES = 720;
const LOCATE_TIMEOUT_MS = 10_000;
/** The list's value for the person's own location. */
const MINE = -1;
const HALF_MONTH_MINUTES = 21_600;
const CAMERA_MOVE_MS = 2600;
const PAGE_BACKGROUND = { obs: '#101215', atlas: '#f3f3f0' };
const FONTS = 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&family=Spectral:wght@400;500&family=Tiro+Devanagari+Sanskrit&display=swap';

const format = (place: Place, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, ...options }).format(ms);

/**
 * The slider reaches 12 hours each way, and a sky day runs sunrise to sunrise,
 * so three days are loaded: yesterday, today and tomorrow.
 */
function useSkyMoments(place: Place, base: number) {
  const settings: Settings = {
    calculation_method: 'Drik', locale: 'en', region: place.name, time_format: '12',
    location: { ...place, region: place.name },
  };
  const before = useDaySky(dateAt(place.timezone, base, -1), settings);
  const today = useDaySky(dateAt(place.timezone, base, 0), settings);
  const after = useDaySky(dateAt(place.timezone, base, 1), settings);
  const moments = useMemo(
    () => [before.data, today.data, after.data]
      .flatMap(day => day?.snapshots ?? [])
      .map(snapshot => toMoment(snapshot, place.longitude))
      .sort((a, b) => a.ms - b.ms),
    [before.data, today.data, after.data, place.longitude],
  );
  return {
    moments,
    failed: Boolean(before.error || today.error || after.error),
    settled: [before, today, after].every(({ data, error }) => data || error),
    saved: mergeSpans([before.data?.saved, today.data?.saved, after.data?.saved]),
  };
}

/** A sky that loaded, and the place it was asked for. */
interface LoadedSky {
  moments: SkyMoment[];
  saved?: SavedSpan;
  place: Place;
}

const directionOf = (body: 'sun' | 'moon', m: SkyMoment) =>
  body === 'sun' ? dirE(m.sun) : dirE(m.moon, m.moonLatitude);

export function SkyWindow() {
  const [placeIndex, setPlaceIndex] = useState(0);
  const [mine, setMine] = useState<Place | null>(null);
  const [locateFailed, setLocateFailed] = useState(false);
  // Counts choices of place, so a late answer does not undo a newer one.
  const choice = useRef(0);
  const [base, setBase] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [live, setLive] = useState(true);
  const [see, setSee] = useState(false);
  const [space, setSpace] = useState(false);
  const [month, setMonth] = useState(false);
  const [noPicture, setNoPicture] = useState(false);
  const [verse, setVerse] = useState<VerseKey>('you');
  const [related, setRelated] = useState<string>();
  const { light, look, toggle } = useLook();
  const tip = useTip();
  const book = useRef<HTMLDivElement>(null);

  const place = placeIndex === MINE ? mine! : PLACES[placeIndex];
  // In space the month goes by the hour; on the ground by the day, at the same clock time.
  const step = !month ? 5 : space ? 60 : 1440;
  const half = month ? HALF_MONTH_MINUTES : HALF_DAY_MINUTES;
  const timeAt = (minutes: number) => sliderTime(place.timezone, base, minutes, month && !space);
  const now = timeAt(offset);
  const day = useSkyMoments(place, base);
  const monthSky = useMonthSky(place, base, month);
  // The other set covers the moment while one is still loading.
  const loaded = useMemo(() => {
    const [first, second] = month ? [monthSky.moments, day.moments] : [day.moments, monthSky.moments];
    return momentAt(first, now) ?? momentAt(second, now);
  }, [month, monthSky.moments, day.moments, now]);
  const panel = usePanelDay(place, now);
  const failed = (day.failed && !loaded) || (month && monthSky.failed) || panel.failed;
  // The Sun, the Moon and the Earth's turn are the same everywhere at one instant. So the last
  // day and month that loaded draw a new place until its own sky arrives, and still when it
  // cannot load. They do so only when they cover that time: an old sky is never drawn as now.
  // Written while rendering, which is safe: any loaded sky is true, whichever render kept it.
  const last = useRef<{ day?: LoadedSky; month?: LoadedSky }>({});
  if (momentAt(day.moments, now)) last.current.day = { moments: day.moments, saved: day.saved, place };
  if (month && momentAt(monthSky.moments, now)) last.current.month = { ...monthSky, place };
  const lent = loaded ? undefined
    : [last.current.day, last.current.month].find(sky => sky && momentAt(sky.moments, now));
  const moment = useMemo(() => loaded ?? (lent ? momentAt(lent.moments, now) : null), [loaded, lent, now]);
  const saved = mergeSpans([day.saved, monthSky.saved, panel.saved]);
  const message = failed || Boolean(saved);

  // With no network and nothing for this moment, go to the time of the last saved sky.
  const stranded = live && !loaded && day.failed && day.settled;
  useEffect(() => {
    if (!stranded) return;
    let stale = false;
    lastSavedAt(place).then(at => {
      if (stale || at === null) return;
      // the sky of another place may have aimed the camera already, at today's Moon
      pendingAim.current ??= 'moon';
      setLive(false);
      setBase(at);
      setOffset(0);
    });
    return () => { stale = true; };
  }, [stranded, place]);

  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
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
  const latest = useRef({ place, moment, see, space, look });
  latest.current = { place, moment, see, space, look };

  const aim = useCallback((body: 'sun' | 'moon', m: SkyMoment, at: Place, width: number, height: number) => {
    Object.assign(camera.current, aimAt(altaz(directionOf(body, m), frameAt(at, m.gast)), width, height));
  }, []);

  const draw = useCallback(() => {
    const { place: at, moment: m, see: through, space: away, look: colours } = latest.current;
    if (m) scene.current?.draw({ place: at, moment: m, see: through, space: away, look: colours, ...camera.current });
  }, []);

  // The page takes the look's colour, so nothing white shows when a phone scrolls past the end.
  useEffect(() => {
    const page = [document.documentElement, document.body];
    const before = page.map(element => element.style.background);
    page.forEach(element => { element.style.background = PAGE_BACKGROUND[look]; });
    return () => page.forEach((element, i) => { element.style.background = before[i]; });
  }, [look]);

  useEffect(() => {
    let created: GroundScene;
    try {
      created = createGroundScene(canvas.current!, tags.current!, head.current!);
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
    // a message under the title takes room from the names, so it draws again too
  }, [moment, see, space, place, look, aim, draw, message]);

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
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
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
    const { clientWidth, clientHeight } = stage.current!;
    const frame = frameAt(place, moment.gast);
    const below = altaz(directionOf(body, moment), frame).alt < 0;
    aim(body, moment, place, clientWidth, clientHeight);
    // with stars showing, the Moon's constellation comes into view with it
    if (body === 'moon' && (see || below || skyColours(altaz(dirE(moment.sun), frame).alt).night > .5)) {
      Object.assign(camera.current, aimAt(altaz(moonAndRashi(moment), frame), clientWidth, clientHeight));
    }
    if (below) setSee(true);
    draw();
  };

  const pointIn = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { box, x: e.clientX - box.left, y: e.clientY - box.top };
  };
  // a button, on the panel or in the picture, always starts at its own verse
  const chooseVerse = (key: VerseKey) => {
    setVerse(key);
    setRelated(undefined);
  };
  const openVerse = (key: VerseKey) => {
    chooseVerse(key);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    book.current?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  };

  const startDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    tip.hide();
    drag.current = { x: e.clientX, y: e.clientY, yaw: camera.current.yaw, pitch: camera.current.pitch, far: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    const from = drag.current;
    if (!from) {
      if (e.pointerType !== 'mouse') return;
      const { box, x, y } = pointIn(e);
      const over = wordAt(scene.current?.hits() ?? [], x, y);
      e.currentTarget.style.cursor = over ? 'help' : '';
      if (over) tip.show(over.word!, box.left + over.x, box.top + over.y + 16);
      else tip.hide();
      return;
    }
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from.far = Math.max(from.far, Math.hypot(dx, dy));
    if (from.far <= 6 || going.current) return;
    camera.current.yaw = from.yaw - dx * .18;
    camera.current.pitch = clamp(from.pitch + dy * .18, -25, 80);
    draw();
  };
  const endDrag = () => { drag.current = null; };
  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current && drag.current.far <= 6) {
      const { box, x, y } = pointIn(e);
      const hit = hitAt(scene.current?.hits() ?? [], x, y);
      if (hit?.word) tip.show(hit.word, box.left + x, box.top + y + 12);
      else if (hit?.verse) openVerse(hit.verse);
    }
    endDrag();
  };

  const choosePlace = (index: number) => {
    choice.current += 1;
    setLocateFailed(false);
    pendingAim.current = 'moon';
    setPlaceIndex(index);
  };

  // The browser asks for permission here and nowhere else, so only a tap on the button can raise the question.
  const locate = () => {
    const asked = ++choice.current;
    setLocateFailed(false);
    const failed = () => { if (asked === choice.current) setLocateFailed(true); };
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude } }) => {
      if (asked !== choice.current) return;
      // the device is where the person is, so its zone is the place's zone
      setMine({ name: 'your location', label: 'My location', latitude, longitude, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      pendingAim.current = 'moon';
      setPlaceIndex(MINE);
    }, failed, { timeout: LOCATE_TIMEOUT_MS });
  };

  const end = (minutes: number) =>
    format(place, timeAt(minutes), month ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric' });

  return (
    <main className="sky-window" data-look={look}>
      <link rel="stylesheet" href={FONTS} />
      <section id="stage" ref={stage} aria-label="Sky picture">
        <canvas id="gl" ref={canvas} role="img" aria-label="You on top of the globe, with the Sun, Moon and stars"
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={tap} onPointerCancel={endDrag} />
        {/* the names are clickable through the canvas; focus is how a keyboard reaches them */}
        <div id="tags" ref={tags} onFocus={e => tip.showAt(e.target)} onBlur={tip.hide} />
        <div className="head" ref={head}>
          <h1>{space ? 'Sun, Moon and tithi' : `The sky above ${place.name}`}</h1>
          <p id="when">
            {place.name}, {format(place, now, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
            {live ? ' (now)' : ''}
          </p>
          <SavedNotice saved={saved} place={place} className="saved" />
          {lent && <SavedNotice saved={lent.saved} place={lent.place} className="saved" />}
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
        <SkyPanel place={place} moment={loaded} day={panel.day} now={now} verse={verse} onVerse={chooseVerse} related={related} onRelated={setRelated} bookRef={book} tip={tip} />
        <div className="row place">
          <label htmlFor="place">Standing in</label>
          <select id="place" value={placeIndex} onChange={e => choosePlace(Number(e.target.value))}>
            {mine && <option value={MINE}>{mine.label}</option>}
            {PLACES.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </select>
          <button type="button" id="locate" onClick={locate}>Use my location</button>
          <button type="button" onClick={toggle}>{light ? 'Dark mode' : 'Light mode'}</button>
        </div>
        {locateFailed && <p role="status">Could not get your location. Still showing {place.name}.</p>}
        <OtherPages />
        <Note />
      </section>
      {tip.note}
    </main>
  );
}
