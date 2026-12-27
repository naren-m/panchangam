// The sky window (#204): the view from the ground and from space. Ported from
// docs/prototypes/204-sky-window/index.html. The first page.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSavedBirthdays } from '../../hooks/useBirthdays';
import { useDaySky } from '../../hooks/useDaySky';
import type { SavedPerson } from '../../services/birthdayStorage';
import { lastSavedAt, mergeSpans } from '../../services/savedSky';
import type { Settings } from '../../types/panchangam';
import { SavedNotice } from '../common/SavedNotice/SavedNotice';
import { BirthChooser, MoonThatDay } from './BirthPanel';
import { birthBase, birthSky } from './birthSky';
import { createGroundScene, type GroundScene } from './groundScene';
import type { VerseKey } from './panelVerses';
import {
  NAKSHATRAS, PLACES, SUN_UP, aimAt, altaz, clamp, dateAt, dirE, frameAt, hitAt, mix, momentAt, nakshatraIndex, skyColours, sliderTime, toMoment, wordAt,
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
/** The list's value for a birth place. */
const BORN = -2;
const HALF_MONTH_MINUTES = 21_600;
const CAMERA_MOVE_MS = 2600;
/** For a birth by day: how long the true sky shows, and how long its light takes to fade. */
const REVEAL_WAIT_MS = 2500;
const REVEAL_MS = 2600;
const PAGE_BACKGROUND = { obs: '#101215', atlas: '#f3f3f0' };
const FONTS = 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&family=Spectral:wght@400;500&family=Tiro+Devanagari+Sanskrit&display=swap';

const format = (place: Place, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, ...options }).format(ms);
const DATE: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

/**
 * The slider reaches 12 hours each way, and a sky day runs sunrise to sunrise,
 * so three days are loaded: yesterday, today and tomorrow.
 */
function useSkyMoments(place: Place, base: number) {
  const settings: Settings = {
    calculation_method: 'Drik', locale: 'en', region: place.personal ? '' : place.name, time_format: '12',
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

const directionOf = (body: 'sun' | 'moon', m: SkyMoment) =>
  body === 'sun' ? dirE(m.sun) : dirE(m.moon, m.moonLatitude);
const altitudeOf = (body: 'sun' | 'moon', m: SkyMoment, place: Place) =>
  altaz(directionOf(body, m), frameAt(place, m.gast)).alt;

interface SkyWindowProps {
  /** The saved person whose birth sky shows on opening, by id. */
  openBirth?: string;
  /** Told whose birth sky is on show, so that coming back to this page finds it again. */
  onBirth?: (id?: string) => void;
}

export function SkyWindow({ openBirth, onBirth }: SkyWindowProps = {}) {
  const savedPeople = useSavedBirthdays();
  const [birth, setBirth] = useState(() => {
    const person = savedPeople.people.find(({ id }) => id === openBirth);
    return person ? birthSky(person) : null;
  });
  // the clocks went back over the birth time, and the later of the two moments is chosen
  const [second, setSecond] = useState(false);
  const [editing, setEditing] = useState<SavedPerson | null>(null);
  const [placeIndex, setPlaceIndex] = useState(0);
  const [mine, setMine] = useState<Place | null>(null);
  const [locateFailed, setLocateFailed] = useState(false);
  // Counts choices of place, so a late answer does not undo a newer one.
  const choice = useRef(0);
  const [base, setBase] = useState(() => (birth ? birthBase(birth) : Date.now()));
  const [offset, setOffset] = useState(0);
  const [live, setLive] = useState(!birth);
  const [see, setSee] = useState(false);
  const [space, setSpace] = useState(false);
  const [month, setMonth] = useState(false);
  const [noPicture, setNoPicture] = useState(false);
  const [verse, setVerse] = useState<VerseKey>('you');
  const [related, setRelated] = useState<string>();
  const { light, look, toggle } = useLook();
  const tip = useTip();
  const book = useRef<HTMLDivElement>(null);

  const place = birth?.place ?? (placeIndex === MINE ? mine! : PLACES[placeIndex]);
  // no birth time, or one that the clocks skipped: there is no moment to show
  const noMoment = Boolean(birth && !birth.moments.length);
  // In space the month goes by the hour; on the ground by the day, at the same clock time.
  const step = !month ? 5 : space ? 60 : 1440;
  const half = month ? HALF_MONTH_MINUTES : HALF_DAY_MINUTES;
  const timeAt = (minutes: number) => sliderTime(place.timezone, base, minutes, month && !space);
  const now = timeAt(offset);
  const day = useSkyMoments(place, base);
  const monthSky = useMonthSky(place, base, month);
  // The other set covers the moment while one is still loading.
  const moment = useMemo(() => {
    if (noMoment) return null;
    const [first, second] = month ? [monthSky.moments, day.moments] : [day.moments, monthSky.moments];
    return momentAt(first, now) ?? momentAt(second, now);
  }, [noMoment, month, monthSky.moments, day.moments, now]);
  const born = birth?.moments[second ? 1 : 0];
  const atBirth = born !== undefined && now === born;
  const panel = usePanelDay(place, now);
  const failed = (day.failed && (!moment || noMoment)) || (month && monthSky.failed) || panel.failed;
  const saved = mergeSpans([day.saved, monthSky.saved, panel.saved]);

  // With no network and nothing for this moment, go to the time of the last saved sky.
  const stranded = live && !moment && day.failed && day.settled;
  useEffect(() => {
    if (!stranded) return;
    let stale = false;
    lastSavedAt(place).then(at => {
      if (stale || at === null) return;
      setLive(false);
      setBase(at);
      setOffset(0);
    });
    return () => { stale = true; };
  }, [stranded, place]);

  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const scene = useRef<GroundScene | null>(null);
  // the scene that already has its one redraw for late fonts
  const redrawnForFonts = useRef<GroundScene | null>(null);
  const head = useRef<HTMLDivElement>(null);
  const acts = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const camera = useRef({ yaw: 0, pitch: 14, gfov: 76, zoom: 0, through: 1 });
  // Set at once by go(), so a second turn of the wheel does not start the move again.
  const going = useRef(false);
  const animation = useRef(0);
  // What to turn to when the sky arrives: on opening, whichever body is up; after a new place, the Moon.
  const pendingAim = useRef<'open' | 'moon' | null>(birth ? 'moon' : 'open');
  // A birth sky decides by itself, once, whether "See through" comes on.
  const revealDue = useRef(Boolean(birth));
  const revealTimer = useRef(0);
  const revealFrame = useRef(0);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; far: number } | null>(null);
  /** Whether the canvas holds a birth's sky. */
  const drewBirth = useRef(false);
  const latest = useRef({ place, moment, see, space, look });
  latest.current = { place, moment, see, space, look };

  const aim = useCallback((body: 'sun' | 'moon', m: SkyMoment, at: Place, width: number, height: number) => {
    Object.assign(camera.current, aimAt(altaz(directionOf(body, m), frameAt(at, m.gast)), width, height));
  }, []);

  const draw = useCallback(() => {
    const { place: at, moment: m, see: through, space: away, look: colours } = latest.current;
    if (!m) return;
    drewBirth.current = Boolean(at.personal);
    // a birth sky's title is longer, and its buttons can have lines above them, so names keep off all of it
    const box = at.personal ? head.current : null;
    scene.current?.draw({
      place: at, moment: m, see: through, space: away, look: colours, ...camera.current,
      ...(box && { title: { right: box.offsetLeft + box.offsetWidth, bottom: box.offsetTop + box.offsetHeight }, buttons: acts.current!.offsetHeight + 16 }),
    });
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
  }, [moment, see, space, place, look, aim, draw]);

  // From the Birthdays page, the button that had the focus is gone.
  const openedOnBirth = useRef(Boolean(birth));
  useEffect(() => {
    if (openedOnBirth.current) title.current?.focus({ preventScroll: true });
  }, []);

  /** Ends a reveal that is waiting or under way. What is already switched on stays on. */
  const stopReveal = () => {
    revealDue.current = false;
    window.clearTimeout(revealTimer.current);
    cancelAnimationFrame(revealFrame.current);
    camera.current.through = 1;
  };
  useEffect(() => () => {
    window.clearTimeout(revealTimer.current);
    cancelAnimationFrame(revealFrame.current);
  }, []);

  // The true sky first. By day the light then fades, and the stars that were there all along appear.
  useEffect(() => {
    if (!moment || !revealDue.current) return;
    revealDue.current = false;
    const sun = altitudeOf('sun', moment, place);
    if (sun < SUN_UP) {
      // by night the stars show at once, also those that twilight hides, and so does a Moon under the ground
      if (skyColours(sun).night <= .5 || altitudeOf('moon', moment, place) < 0) setSee(true);
      return;
    }
    if (reducedMotion()) return;
    revealTimer.current = window.setTimeout(() => {
      const began = performance.now();
      const frame = (at: number) => {
        const k = clamp((at - began) / REVEAL_MS, 0, 1);
        camera.current.through = ease(k);
        draw();
        if (k < 1) revealFrame.current = requestAnimationFrame(frame);
      };
      camera.current.through = 0;
      setSee(true);
      revealFrame.current = requestAnimationFrame(frame);
    }, REVEAL_WAIT_MS);
  }, [moment, place, draw]);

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
    if (noMoment) return;
    stopReveal();
    going.current = away;
    setSpace(away);
    restartSlider(away);
    cancelAnimationFrame(animation.current);
    if (!away && moment) aim('moon', moment, place, stage.current!.clientWidth, stage.current!.clientHeight);
    const target = away ? 1 : 0;
    if (reducedMotion()) {
      camera.current.zoom = target;
      draw();
      return;
    }
    const from = camera.current.zoom, began = performance.now();
    const frame = (at: number) => {
      const k = clamp((at - began) / CAMERA_MOVE_MS, 0, 1);
      camera.current.zoom = k === 1 ? target : mix(from, target, ease(k));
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
    if (altitudeOf(body, moment, place) < 0) {
      stopReveal();
      setSee(true);
    }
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
    book.current?.scrollIntoView?.({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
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

  /** Shows the sky of a birth from its true daytime or night look, on the ground. */
  const showBirth = (person: SavedPerson, later = false) => {
    const next = birthSky(person);
    stopReveal();
    cancelAnimationFrame(animation.current);
    Object.assign(camera.current, { zoom: 0 });
    going.current = false;
    choice.current += 1;
    pendingAim.current = 'moon';
    revealDue.current = true;
    setLocateFailed(false);
    setBirth(next);
    setSecond(later);
    setSpace(false);
    setMonth(false);
    setSee(false);
    setLive(false);
    setBase(birthBase(next, later));
    setOffset(0);
    onBirth?.(person.id);
  };
  const chooseBirth = (person: SavedPerson) => {
    showBirth(person);
    // the list is at the end of the panel, and the sky is at the top
    title.current?.closest('main')?.querySelector('.panel')?.scrollTo?.(0, 0);
    window.scrollTo?.(0, 0);
    title.current?.focus({ preventScroll: true });
  };

  const backToNow = () => {
    if (birth) {
      stopReveal();
      setBirth(null);
      setEditing(null);
      setSee(false);
      pendingAim.current = 'moon';
      onBirth?.();
    }
    setLive(true);
    setBase(Date.now());
    setOffset(0);
  };

  const choosePlace = (index: number) => {
    if (index === BORN) return;
    if (birth) backToNow();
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
      if (birth) backToNow();
      pendingAim.current = 'moon';
      setPlaceIndex(MINE);
    }, failed, { timeout: LOCATE_TIMEOUT_MS });
  };

  const end = (minutes: number) =>
    format(place, timeAt(minutes), month ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric' });

  const heading = () => {
    if (birth && noMoment) return `The day ${birth.person.name} was born`;
    if (space) return 'Sun, Moon and tithi';
    return birth && atBirth ? `The sky when ${birth.person.name} was born` : `The sky above ${place.name}`;
  };
  // What the picture shows, in words: only at the birth moment, and only once it is on show.
  const byDay = moment && altitudeOf('sun', moment, place) >= SUN_UP;
  const birthLines = atBirth && moment && !space && (see || !byDay) ? [
    byDay && 'The stars were there all along. The Sun was too bright to see them.',
    altitudeOf('moon', moment, place) < 0
      && `The Moon was below your feet, in ${NAKSHATRAS[nakshatraIndex(moment.moon, moment.ayanamsa)]}.`,
  ].filter(Boolean) : [];
  // While a birth's sky loads the canvas still holds another sky, and after it that birth's: neither fits the title.
  const noPictureYet = !moment && (Boolean(birth) || drewBirth.current);
  const birthClock = birth?.person.birthTime
    && new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...CLOCK }).format(Date.parse(`2000-01-01T${birth.person.birthTime}Z`));

  return (
    <main className="sky-window" data-look={look}>
      <link rel="stylesheet" href={FONTS} />
      <section id="stage" ref={stage} aria-label="Sky picture">
        <canvas id="gl" ref={canvas} role="img" aria-label="You on top of the globe, with the Sun, Moon and stars"
          style={noPictureYet ? { visibility: 'hidden' } : undefined} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={tap} onPointerCancel={endDrag} />
        {/* the names are clickable through the canvas; focus is how a keyboard reaches them */}
        <div id="tags" ref={tags} hidden={noPictureYet} onFocus={e => tip.showAt(e.target)} onBlur={tip.hide} />
        <div className={birth ? 'head born' : 'head'} ref={head}>
          <h1 ref={title} tabIndex={-1}>{heading()}</h1>
          <p id="when">
            {place.name}, {format(place, now, noMoment ? DATE : { ...DATE, ...CLOCK })}
            {live ? ' (now)' : ''}
          </p>
          <SavedNotice saved={saved} place={place} className="saved" />
          {failed && <p role="alert">Could not load the sky numbers. Check your connection.</p>}
        </div>
        {birth && noMoment && (
          <p id="err">
            {birthClock
              ? `The clocks went forward that day and skipped ${birthClock}, so that time never came. Check the birth time to see the sky.`
              : `To see the sky when ${birth.person.name} was born, add the birth time.`}
          </p>
        )}
        {noPicture && !noMoment && <p id="err">The picture could not load here. The numbers and verses still work if the page has a connection.</p>}
        <div className="acts" ref={acts}>
          {birth && <div role="status" className="said">{birthLines.map(line => <p key={String(line)}>{line}</p>)}</div>}
          {birth && noMoment
            ? <button type="button" id="zoom" onClick={() => setEditing({ ...birth.person })}>{birthClock ? 'Change the birth time' : 'Add the birth time'}</button>
            : <button type="button" id="zoom" onClick={() => go(!space)}>{space ? 'Back to the ground' : 'Pull back to space'}</button>}
          {!space && !noMoment && (
            <>
              <button type="button" onClick={() => find('moon')}>Find the Moon</button>
              <button type="button" onClick={() => find('sun')}>Find the Sun</button>
              <button type="button" aria-pressed={see} onClick={() => { stopReveal(); setSee(on => !on); }}>See through</button>
            </>
          )}
        </div>
      </section>
      <section className="panel">
        <div className="row">
          <div className="seg" role="group" aria-label="Slider length" hidden={noMoment}>
            <button type="button" aria-pressed={!month} onClick={() => restartSlider(false)}>One day</button>
            <button type="button" aria-pressed={month} onClick={() => restartSlider(true)}>One month</button>
          </div>
          <button type="button" id="now" disabled={live} onClick={() => { backToNow(); if (birth) title.current?.focus({ preventScroll: true }); }}>{birth ? 'Back to now' : 'Now'}</button>
        </div>
        {birth && noMoment ? <MoonThatDay birth={birth} moments={day.moments} tip={tip} /> : (
          <>
            <input type="range" id="time" aria-label="Slide time" min={-half} max={half} step={step}
              value={offset} onChange={e => { stopReveal(); setOffset(Number(e.target.value)); setLive(false); }} />
            <div className="ends"><span>{end(-half)}</span><span>{end(half)}</span></div>
            {birth && birth.moments.length > 1 && (
              <p className="twice">
                The clocks went back that day, so {birthClock} came twice. This is the {second ? 'second' : 'first'} one.{' '}
                <button type="button" onClick={() => showBirth(birth.person, !second)}>Show the {second ? 'first' : 'second'}</button>
              </p>
            )}
            <SkyPanel place={place} moment={moment} day={panel.day} now={now} verse={verse} onVerse={chooseVerse} related={related} onRelated={setRelated} bookRef={book} tip={tip} birth={Boolean(birth)} />
          </>
        )}
        <div className="row place">
          <label htmlFor="place">Standing in</label>
          <select id="place" value={birth ? BORN : placeIndex} onChange={e => choosePlace(Number(e.target.value))}>
            {birth && <option value={BORN}>{birth.place.label}</option>}
            {mine && <option value={MINE}>{mine.label}</option>}
            {PLACES.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </select>
          <button type="button" id="locate" onClick={locate}>Use my location</button>
          <button type="button" onClick={toggle}>{light ? 'Dark mode' : 'Light mode'}</button>
        </div>
        {locateFailed && <p role="status">Could not get your location. Still showing {place.name}.</p>}
        <BirthChooser saved={savedPeople} editing={editing} onEditingDone={() => setEditing(null)} onChoose={chooseBirth} />
        <OtherPages />
        <Note />
      </section>
      {tip.note}
    </main>
  );
}
