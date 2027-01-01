// The sky window (#204): the view from the ground and from space. Ported from
// docs/prototypes/204-sky-window/index.html. The first page. The eclipse view (#237)
// is ported from docs/prototypes/eclipse/index.html.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { useSavedBirthdays } from '../../hooks/useBirthdays';
import { useDaySky } from '../../hooks/useDaySky';
import type { SavedPerson } from '../../services/birthdayStorage';
import type { ComingEclipse } from '../../services/eclipseApi';
import { lastSavedAt, mergeSpans, type SavedSpan } from '../../services/savedSky';
import type { Settings } from '../../types/panchangam';
import { instantsAt } from '../../utils/placeTime';
import { SavedNotice } from '../common/SavedNotice/SavedNotice';
import { sunAltitude } from './almanac';
import { BirthChooser, MoonThatDay } from './BirthPanel';
import { birthBase, birthSky } from './birthSky';
import { DayTab } from './DayTab';
import { eclipseName } from './eclipseMath';
import { EclipsePanel } from './EclipsePanel';
import { eclipseClock } from './eclipseText';
import type { EclipseVerseKey } from './eclipseVerses';
import { createGroundScene, type GroundScene } from './groundScene';
import { MonthTab } from './MonthTab';
import { NowWidget } from './NowWidget';
import type { VerseKey } from './panelVerses';
import { rightNow } from './rightNow';
import {
  NAKSHATRAS, PLACES, SUN_UP, aimAt, altaz, clamp, dateAt, dirE, frameAt, hitAt, mix, momentAt, moonAndRashi, nakshatraIndex, skyColours,
  sliderTime, toMoment, wordAt, type Box, type Place, type SkyMoment,
} from './skyMath';
import { SkyPanel } from './SkyPanel';
import { DayPicker, SkyTabs, TabPanel, type Tab } from './SkyTabs';
import { Note, OtherPages } from './SkyWindowLoading';
import { calm, useEclipse, type EclipseCamera, type EclipseSky, type Flight } from './useEclipse';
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
/** From this width the panel is beside the picture, as in SkyWindow.css. */
const WIDE = 680;
const HALF_MONTH_MINUTES = 21_600;
const CAMERA_MOVE_MS = 2600;
/** For a birth by day: how long the true sky shows, and how long its light takes to fade. */
const REVEAL_WAIT_MS = 2500;
const REVEAL_MS = 2600;
const BACK_FROM_ECLIPSE_MS = 2400;
const LEAVE_GROUND_MS = 900;
/** What an arrow or a plus or minus key turns or zooms by. */
const KEY_TURNS: Record<string, [number, number, number]> = {
  ArrowLeft: [-8, 0, 0], ArrowRight: [8, 0, 0], ArrowUp: [0, 6, 0], ArrowDown: [0, -6, 0],
  '+': [0, 0, .25], '=': [0, 0, .25], '-': [0, 0, -.25],
};
const PAGE_BACKGROUND = { obs: '#101215', atlas: '#f3f3f0' };
const FONTS = 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600&family=Spectral:wght@400;500&family=Tiro+Devanagari+Sanskrit&display=swap';

const format = (place: Place, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, ...options }).format(ms);
const DATE: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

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

/** A sky that loaded, and the place it was asked for. */
interface LoadedSky {
  moments: SkyMoment[];
  saved?: SavedSpan;
  place: Place;
}

const directionOf = (body: 'sun' | 'moon', m: SkyMoment) =>
  body === 'sun' ? dirE(m.sun) : dirE(m.moon, m.moonLatitude);
/** Where the widget lies over the picture, if it does: on a phone it comes after it. */
function widgetBox(widget: HTMLElement | null, stage: HTMLElement): Box | undefined {
  if (!widget) return undefined;
  const a = widget.getBoundingClientRect(), b = stage.getBoundingClientRect();
  return a.top < b.bottom && a.height > 0
    ? [a.left - b.left - 6, a.top - b.top - 6, a.right - b.left + 6, a.bottom - b.top + 6] : undefined;
}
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
  const [eclipseVerse, setEclipseVerse] = useState<EclipseVerseKey>('when');
  const [chosenTab, setChosenTab] = useState<Tab>('Sky');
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
  const loaded = useMemo(() => {
    if (noMoment) return null;
    const [first, second] = month ? [monthSky.moments, day.moments] : [day.moments, monthSky.moments];
    return momentAt(first, now) ?? momentAt(second, now);
  }, [noMoment, month, monthSky.moments, day.moments, now]);
  const born = birth?.moments[second ? 1 : 0];
  const atBirth = born !== undefined && now === born;
  const panel = usePanelDay(place, now);
  const failed = (day.failed && (!loaded || noMoment)) || (month && monthSky.failed) || panel.failed;
  // The Sun, the Moon and the Earth's turn are the same everywhere at one instant. So the last
  // day and month that loaded draw a new place until its own sky arrives, and still when it
  // cannot load. They do so only when they cover that time: an old sky is never drawn as now.
  // Written while rendering, which is safe: any loaded sky is true, whichever render kept it.
  const last = useRef<{ day?: LoadedSky; month?: LoadedSky }>({});
  if (momentAt(day.moments, now)) last.current.day = { moments: day.moments, saved: day.saved, place };
  if (month && momentAt(monthSky.moments, now)) last.current.month = { ...monthSky, place };
  const lent = loaded || noMoment ? undefined
    : [last.current.day, last.current.month].find(sky => sky && momentAt(sky.moments, now));
  const moment = useMemo(() => loaded ?? (lent ? momentAt(lent.moments, now) : null), [loaded, lent, now]);
  const facts = useMemo(() => rightNow(place, now, loaded, panel.day), [place, now, loaded, panel.day]);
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
  const acts = useRef<HTMLDivElement>(null);
  const widget = useRef<HTMLElement>(null);
  const titleLine = useRef<HTMLHeadingElement>(null);
  const camera = useRef<EclipseCamera & { yaw: number; pitch: number; gfov: number; through: number }>(
    { yaw: 0, pitch: 14, gfov: 76, through: 1, zoom: 0, eT: 0, cT: 0, gE: 0, orbit: { ua: 0, ue: 0, uz: 0 } });
  // the sky of the eclipse view, when there is one
  const sky = useRef<EclipseSky | null>(null);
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
  // the fingers on the picture, for turning and pinching the eclipse view
  const fingers = useRef(new Map<number, [number, number]>());
  // how far apart two of them were last
  const pinch = useRef(0);
  const latest = useRef({ place, moment, see, space, look });
  latest.current = { place, moment, see, space, look };

  const aim = useCallback((body: 'sun' | 'moon', m: SkyMoment, at: Place, width: number, height: number) => {
    Object.assign(camera.current, aimAt(altaz(directionOf(body, m), frameAt(at, m.gast)), width, height));
  }, []);

  const draw = useCallback(() => {
    const { place: at, moment: m, see: through, space: away, look: colours } = latest.current;
    const eclipsed = sky.current, { eT, cT, gE, orbit, ...view } = camera.current;
    const shown = eclipsed?.open ? eclipsed.moment : m;
    if (!shown) return;
    drewBirth.current = !eclipsed?.open && Boolean(at.personal);
    scene.current?.draw({
      place: eclipsed?.open ? eclipsed.place : at, moment: shown, see: through, space: away, look: colours, ...view,
      // a birth sky's buttons can have lines above them, so names keep off those too
      buttons: drewBirth.current ? acts.current!.offsetHeight + 16 : undefined,
      widget: widgetBox(widget.current, stage.current!),
      eclipse: eclipsed ? { at: eclipsed.moment, body: eclipsed.body, turned: eclipsed.turned, open: eclipsed.open, ground: eclipsed.ground, eT, cT, gE, orbit } : undefined,
    });
  }, []);

  /** Moves the camera over `ms`, from wherever it is; a later flight takes over from this one. */
  const fly = useCallback((to: Flight, ms: number, done?: () => void) => {
    cancelAnimationFrame(animation.current);
    const now = camera.current;
    const from = { zoom: now.zoom, eT: now.eT, cT: now.cT, gE: now.gE, ...now.orbit };
    const end = { zoom: now.zoom, eT: now.eT, cT: now.cT, gE: now.gE, ...to };
    const set = (k: number) => {
      const at = (a: number, b: number) => (k === 1 ? b : mix(a, b, k));
      now.zoom = at(from.zoom, end.zoom);
      now.eT = at(from.eT, end.eT);
      now.cT = at(from.cT, end.cT);
      now.gE = at(from.gE, end.gE);
      // a move in or out gives the camera back its own angle
      if (to.cT !== undefined) {
        now.orbit.ua = at(from.ua, 0);
        now.orbit.ue = at(from.ue, 0);
        now.orbit.uz = at(from.uz, 0);
      }
      draw();
    };
    if (!ms) {
      set(1);
      done?.();
      return;
    }
    const began = performance.now();
    const frame = (at: number) => {
      const k = clamp((at - began) / ms, 0, 1);
      set(k === 1 ? 1 : ease(k));
      if (k < 1) animation.current = requestAnimationFrame(frame);
      else done?.();
    };
    animation.current = requestAnimationFrame(frame);
  }, [draw]);

  const aimAtEclipse = (body: 'sun' | 'moon', m: SkyMoment, at: Place) => {
    const { clientWidth, clientHeight } = stage.current!;
    Object.assign(camera.current, aimAt(altaz(directionOf(body, m), frameAt(at, m.gast)), clientWidth, clientHeight, true));
  };
  const eclipse = useEclipse({ place, sky, camera, draw, fly, aim: aimAtEclipse });
  const eclipsed = eclipse.view;
  // the widget and the tabs are about today or a day picked; a birth and an eclipse have words of their own
  const tabbed = !eclipsed && !birth;
  const tab = tabbed ? chosenTab : 'Sky';
  /** The eclipse view from space, where a drag turns the whole picture. */
  const eclipseInSpace = () => Boolean(sky.current?.open && !sky.current.ground);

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
    if (moment && pendingAim.current && !sky.current?.open) {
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

  // From the Birthdays page, the button that had the focus is gone.
  const openedOnBirth = useRef(Boolean(birth));
  useEffect(() => {
    if (openedOnBirth.current) titleLine.current?.focus({ preventScroll: true });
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
    if (calm()) return;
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
    eclipse.cancel();
    going.current = away;
    setSpace(away);
    restartSlider(away);
    if (!away && moment) aim('moon', moment, place, stage.current!.clientWidth, stage.current!.clientHeight);
    fly({ zoom: away ? 1 : 0, eT: 0, cT: 0, gE: 0 }, calm() ? 0 : CAMERA_MOVE_MS);
  };

  // What the eclipse view starts from: nothing of the ground or space view is left behind it.
  const openEclipse = () => {
    // a late answer for the person's location must not move the place under the eclipse
    choice.current += 1;
    tip.hide();
    going.current = false;
    setSpace(false);
    setSee(false);
    setMonth(false);
    setVerse('you');
    setRelated(undefined);
    setEclipseVerse('when');
    latest.current.see = false;
    latest.current.space = false;
  };
  const nextEclipse = () => { void eclipse.next(now, openEclipse); };
  const pickEclipse = (wanted: ComingEclipse) => {
    void eclipse.next(now, openEclipse, wanted);
    stage.current!.scrollIntoView?.({ behavior: calm() ? 'auto' : 'smooth' });
  };

  // Back to the sky window at the present moment and the same place.
  const closeEclipse = () => {
    const onGround = eclipsed!.ground;
    eclipse.close();
    tip.hide();
    setLive(true);
    setBase(Date.now());
    setOffset(0);
    pendingAim.current = 'moon';
    fly({ zoom: 0, eT: 0, cT: 0, gE: 0 }, calm() ? 0 : onGround ? LEAVE_GROUND_MS : BACK_FROM_ECLIPSE_MS);
  };

  const wheelTurn = (deltaY: number) => {
    if (sky.current?.open) return eclipse.turn(0, 0, -clamp(deltaY, -120, 120) * .0025);
    const away = deltaY > 0;
    if (away !== going.current) go(away);
  };
  const latestWheel = useRef(wheelTurn);
  latestWheel.current = wheelTurn;

  useEffect(() => {
    const element = canvas.current!;
    // React's wheel listener is passive, and the page must not scroll under the zoom.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      latestWheel.current(e.deltaY);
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
    if (below) {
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
    // the eclipse has its own verses, and a tap on its Earth or Moon opens the first
    if (eclipsed) setEclipseVerse('rahu');
    else {
      // the verses are on the Sky tab, which has to be on show before the page can go there
      flushSync(() => setChosenTab('Sky'));
      chooseVerse(key);
    }
    book.current?.scrollIntoView?.({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  };

  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const startDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    tip.hide();
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size === 2) pinch.current = spread();
    // a second finger is never a tap
    const far = fingers.current.size > 1 ? Infinity : 0;
    drag.current = { x: e.clientX, y: e.clientY, yaw: camera.current.yaw, pitch: camera.current.pitch, far };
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
    const was = fingers.current.get(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const turning = eclipseInSpace();
    if (turning && fingers.current.size === 2) {
      const gap = spread();
      if (pinch.current > 0 && gap > 0) eclipse.turn(0, 0, Math.log(gap / pinch.current));
      pinch.current = gap;
      return;
    }
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from.far = Math.max(from.far, Math.hypot(dx, dy));
    if (from.far <= 6) return;
    if (turning) {
      if (was) eclipse.turn((e.clientX - was[0]) * .4, (e.clientY - was[1]) * .3, 0);
      return;
    }
    if (going.current) return;
    camera.current.yaw = from.yaw - dx * .18;
    camera.current.pitch = clamp(from.pitch + dy * .18, -25, 80);
    draw();
  };
  const endDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(e.pointerId);
    drag.current = null;
  };
  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current && drag.current.far <= 6) {
      const { box, x, y } = pointIn(e);
      const hit = hitAt(scene.current?.hits() ?? [], x, y);
      if (hit?.word) tip.show(hit.word, box.left + x, box.top + y + 12);
      else if (hit?.verse) openVerse(hit.verse);
    }
    endDrag(e);
  };
  const keyTurn = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const by = eclipseInSpace() && KEY_TURNS[e.key];
    if (!by) return;
    e.preventDefault();
    eclipse.turn(...by);
  };

  /** Shows the sky of a birth from its true daytime or night look, on the ground. */
  const showBirth = (person: SavedPerson, later = false) => {
    const next = birthSky(person);
    stopReveal();
    cancelAnimationFrame(animation.current);
    // an eclipse may still be loading, or its camera still flying back
    eclipse.cancel();
    Object.assign(camera.current, { zoom: 0, eT: 0, cT: 0, gE: 0 });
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
    titleLine.current?.closest('main')?.querySelector('.panel')?.scrollTo?.(0, 0);
    window.scrollTo?.(0, 0);
    titleLine.current?.focus({ preventScroll: true });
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

  /** Shows the sky of a moment, in its tab as before. On a phone the picture is further up, so the page goes there. */
  const jump = (ms: number) => {
    stopReveal();
    setLive(false);
    setBase(ms);
    setOffset(0);
  };
  const goTo = (ms: number) => {
    jump(ms);
    if (window.innerWidth < WIDE) stage.current!.scrollIntoView?.({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  };
  // The clock time stays, but a day starts at its sunrise: before that the day on show would be the one before, so noon is shown.
  const goToDay = (date: string) => {
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: place.timezone, ...CLOCK, hour: '2-digit', hourCycle: 'h23' }).format(now);
    const [same] = instantsAt(place.timezone, date, clock);
    const early = clock < '12:00' && (same === undefined || sunAltitude(place, same) < SUN_UP);
    jump(early || same === undefined ? instantsAt(place.timezone, date, '12:00')[0] : same);
  };
  const openDay = () => {
    flushSync(() => setChosenTab('Day'));
    const day = document.getElementById('tab-Day');
    day?.focus({ preventScroll: true });
    day?.scrollIntoView?.({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  };

  const choosePlace = (index: number) => {
    if (index === BORN) return;
    if (birth) backToNow();
    choice.current += 1;
    setLocateFailed(false);
    // with an eclipse open only home changes: its list, its words, and in space its clock
    if (!eclipsed) {
      eclipse.cancel();
      pendingAim.current = 'moon';
    }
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
      if (!sky.current?.open) pendingAim.current = 'moon';
      setPlaceIndex(MINE);
    }, failed, { timeout: LOCATE_TIMEOUT_MS });
  };

  const end = (minutes: number) =>
    format(place, timeAt(minutes), month ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric' });
  const racing = eclipsed !== null && !eclipsed.eclipse;
  const eclipseEnd = (sign: number) => (eclipsed?.eclipse
    ? format(eclipsed.place, eclipsed.middle + sign * eclipsed.reach * 60_000, { hour: 'numeric', minute: '2-digit' })
    : '');
  const title = eclipsed?.eclipse ? eclipseName(eclipsed.eclipse)
    : eclipsed ? 'When shadows line up'
      : birth && noMoment ? `The day ${birth.person.name} was born`
        : space ? 'Sun, Moon and tithi'
          : birth && atBirth ? `The sky when ${birth.person.name} was born` : `The sky above ${place.name}`;
  const when = !eclipsed
    ? `${place.name}, ${format(place, now, noMoment ? DATE : { ...DATE, ...CLOCK })}${live ? ' (now)' : ''}`
    : racing ? format(eclipsed.place, eclipsed.moment.ms, { month: 'long', year: 'numeric' })
      : eclipseClock(eclipsed.place, eclipsed.ground, eclipsed.moment.ms);
  const eclipseSpace = eclipsed !== null && !eclipsed.ground;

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

  const skyPanel = (
    <SkyPanel place={place} moment={loaded} day={panel.day} now={now} verse={verse} onVerse={chooseVerse} related={related} onRelated={setRelated} bookRef={book} tip={tip} birth={Boolean(birth)} />
  );

  return (
    <main className={eclipsed ? 'sky-window eclipsing' : tabbed ? 'sky-window with-now' : 'sky-window'} data-look={look}>
      <link rel="stylesheet" href={FONTS} />
      <section id="stage" ref={stage} aria-label="Sky picture">
        <canvas id="gl" ref={canvas} role="img"
          aria-label={eclipseSpace ? 'The Sun, Earth and Moon in space. Arrow keys turn, plus and minus zoom.' : 'You on top of the globe, with the Sun, Moon and stars'}
          style={noPictureYet ? { visibility: 'hidden' } : undefined}
          tabIndex={eclipseSpace ? 0 : undefined} onKeyDown={keyTurn}
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={tap} onPointerCancel={endDrag} />
        {/* the names are clickable through the canvas; focus is how a keyboard reaches them */}
        <div id="tags" ref={tags} hidden={noPictureYet} onFocus={e => tip.showAt(e.target)} onBlur={tip.hide} />
        <div className={birth ? 'head born' : 'head'} ref={head}>
          <h1 ref={titleLine} tabIndex={-1}>{title}</h1>
          <p id="when">{when}</p>
          {!eclipsed && <SavedNotice saved={saved} place={place} className="saved" />}
          {!eclipsed && lent && <SavedNotice saved={lent.saved} place={lent.place} className="saved" />}
          {failed && !eclipsed && <p role="alert">Could not load the sky numbers. Check your connection.</p>}
          {eclipse.failed && !birth && <p role="alert">Could not load the eclipse. Check your connection.</p>}
        </div>
        {birth && noMoment && (
          <p id="err">
            {birthClock
              ? `The clocks went forward that day and skipped ${birthClock}, so that time never came. Check the birth time to see the sky.`
              : `To see the sky when ${birth.person.name} was born, add the birth time.`}
          </p>
        )}
        {noPicture && !noMoment && <p id="err">The picture could not load here. The numbers and verses still work if the page has a connection.</p>}
        {eclipsed && <button type="button" id="done" onClick={closeEclipse}>Close</button>}
        {eclipseSpace && !eclipsed.turned && <p id="hint">Drag to turn, pinch or scroll to zoom</p>}
        <div className="acts" ref={acts}>
          {birth && <div role="status" className="said">{birthLines.map(line => <p key={String(line)}>{line}</p>)}</div>}
          {birth && noMoment
            ? <button type="button" id="zoom" onClick={() => setEditing({ ...birth.person })}>{birthClock ? 'Change the birth time' : 'Add the birth time'}</button>
            : !eclipsed && <button type="button" id="zoom" onClick={() => go(!space)}>{space ? 'Back to the ground' : 'Pull back to space'}</button>}
          {eclipsed?.ground && <button type="button" id="zoom" onClick={eclipse.toSpace}>See it from space</button>}
          {/* an eclipse starts from the sky of now, so a birth sky has no button for it */}
          {!birth && !racing && <button type="button" onClick={nextEclipse}>{eclipsed ? 'Next one' : 'Next eclipse'}</button>}
          {eclipsed?.eclipse && (
            <>
              <button type="button" onClick={eclipse.togglePlay}>{eclipsed.playing ? 'Pause' : 'Play'}</button>
              {eclipseSpace && <button type="button" onClick={eclipse.toggleWhole}>{eclipsed.whole ? 'Close up' : 'Whole picture'}</button>}
              {eclipseSpace && eclipsed.stand && <button type="button" onClick={() => void eclipse.standThere()}>Stand in {eclipsed.stand.name}</button>}
            </>
          )}
          {!space && !eclipsed && !noMoment && (
            <>
              <button type="button" onClick={() => find('moon')}>Find the Moon</button>
              <button type="button" onClick={() => find('sun')}>Find the Sun</button>
              <button type="button" aria-pressed={see} onClick={() => { stopReveal(); setSee(on => !on); }}>See through</button>
            </>
          )}
          {eclipseSpace && (
            <div id="zb">
              <button type="button" aria-label="Zoom in" onClick={() => eclipse.turn(0, 0, .35)}>+</button>
              <button type="button" aria-label="Zoom out" onClick={() => eclipse.turn(0, 0, -.35)}>−</button>
            </div>
          )}
        </div>
      </section>
      {tabbed && <NowWidget place={place} now={now} live={live} facts={facts} slim={space} onDay={openDay} widgetRef={widget} />}
      <section className="panel">
        {tabbed && <SkyTabs tab={tab} onTab={setChosenTab} />}
        {!eclipsed && (
          <div className="row">
            <div className="seg" role="group" aria-label="Slider length" hidden={noMoment}>
              <button type="button" aria-pressed={!month} onClick={() => restartSlider(false)}>One day</button>
              <button type="button" aria-pressed={month} onClick={() => restartSlider(true)}>One month</button>
            </div>
            <button type="button" id="now" disabled={live}
              onClick={() => { backToNow(); if (birth) titleLine.current?.focus({ preventScroll: true }); }}>{birth ? 'Back to now' : 'Now'}</button>
          </div>
        )}
        {birth && noMoment ? <MoonThatDay birth={birth} moments={day.moments} tip={tip} /> : (
          <>
            <input type="range" id="time" aria-label="Slide time" disabled={racing}
              min={eclipsed ? -eclipsed.reach : -half} max={eclipsed ? eclipsed.reach : half} step={eclipsed ? 1 : step}
              value={eclipsed ? eclipsed.offset : offset}
              onChange={e => {
                const minutes = Number(e.target.value);
                if (eclipsed) return eclipse.slide(minutes);
                stopReveal();
                setOffset(minutes);
                setLive(false);
              }} />
            <div className="ends">
              <span>{eclipsed ? eclipseEnd(-1) : end(-half)}</span><span>{eclipsed ? eclipseEnd(1) : end(half)}</span>
            </div>
            {birth && birth.moments.length > 1 && (
              <p className="twice">
                The clocks went back that day, so {birthClock} came twice. This is the {second ? 'second' : 'first'} one.{' '}
                <button type="button" onClick={() => showBirth(birth.person, !second)}>Show the {second ? 'first' : 'second'}</button>
              </p>
            )}
            {eclipsed ? (
              <EclipsePanel view={eclipsed} verse={eclipseVerse} onVerse={setEclipseVerse} onEclipse={pickEclipse} bookRef={book} />
            ) : tabbed ? (
              <>
                <DayPicker date={dateAt(place.timezone, now, 0)} onPick={goToDay} />
                <TabPanel tab="Sky" chosen={tab}>{skyPanel}</TabPanel>
                <TabPanel tab="Day" chosen={tab} className="view">
                  {tab === 'Day' && <DayTab timeZone={place.timezone} facts={facts} onGo={goTo} />}
                </TabPanel>
                <TabPanel tab="Month" chosen={tab} className="view">
                  {tab === 'Month' && <MonthTab timeZone={place.timezone} now={now} facts={facts} onGo={goTo} />}
                </TabPanel>
              </>
            ) : skyPanel}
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
        {!eclipsed && <BirthChooser saved={savedPeople} editing={editing} onEditingDone={() => setEditing(null)} onChoose={chooseBirth} />}
        <OtherPages />
        <Note eclipse={eclipsed !== null} />
      </section>
      {tip.note}
    </main>
  );
}
