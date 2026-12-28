// The eclipse view's run of events: the race to the eclipse, the pause on the whole picture, the
// move in close, and then the time of the eclipse under the slider. Ported from
// docs/prototypes/eclipse/index.html.
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { fetchComingEclipses, type ComingEclipse } from '../../services/eclipseApi';
import { fetchSkyViewSeries } from '../../services/skyViewApi';
import { standingRange, whereToStand, type StandingPlace } from './eclipseGround';
import {
  eclipseMomentAt, raceGast, sliderReach, toEclipseMoment, type EclipseMoment, type Orbit,
} from './eclipseMath';
import { altaz, clamp, frameAt, mix, type Place } from './skyMath';

/** What the picture draws while the eclipse view is open, and while the camera flies back from it. */
export interface EclipseSky {
  moment: EclipseMoment;
  body: 'sun' | 'moon' | null;
  turned: boolean;
  open: boolean;
  /** Where the person is on the globe: home, or where they stand. */
  place: StandingPlace;
  /** True from the tap on "Stand in" until the way back to space. */
  ground: boolean;
}

export interface EclipseCamera {
  zoom: number;
  eT: number;
  cT: number;
  gE: number;
  orbit: Orbit;
}

/** Where a camera move ends. */
export type Flight = Partial<Pick<EclipseCamera, 'zoom' | 'eT' | 'cT' | 'gE'>>;

export interface EclipseView {
  /** Null while time races to it. */
  eclipse: ComingEclipse | null;
  coming: ComingEclipse[];
  /** The place that the list and the words are for. */
  home: Place;
  /** The place of the clock and the disc: home, or where the person stands. */
  place: StandingPlace;
  ground: boolean;
  /** Where "Stand in" goes; null when no place we know sees the eclipse. */
  stand: StandingPlace | null;
  /** The time in the middle of the slider. */
  middle: number;
  /** Minutes the slider reaches each way from the middle. */
  reach: number;
  offset: number;
  /** The sky in the picture. */
  moment: EclipseMoment;
  whole: boolean;
  playing: boolean;
  turned: boolean;
}

export const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 86_400_000;
const PAUSE_MS = 2000;
const PULL_BACK_MS = 2600;
const MOVE_IN_MS = 1900;
const STAND_MS = 2600;
const GROUND_PLAY_MS = 9000;
const WORDS_EVERY_MS = 90;
/** The API takes at most this many snapshots. */
const MOST = 288;

const series = async (place: Place, start: number, count: number, stepMinutes: number) =>
  (await fetchSkyViewSeries({
    latitude: place.latitude, longitude: place.longitude, timezone: place.timezone, start: new Date(start), count, stepMinutes,
  })).map(snapshot => toEclipseMoment(snapshot, place));

/** The sky every two minutes, `reach` minutes each side of `middle`. */
const around = (place: Place, middle: number, reach: number) => series(place, middle - reach * MINUTE, reach + 1, 2);

/** The sky once a day for the race, in as many requests as the API needs: a far eclipse is years away. */
const daily = async (place: Place, start: number, days: number) =>
  (await Promise.all(Array.from({ length: Math.ceil(days / MOST) }, (_, i) =>
    series(place, start + i * MOST * DAY, Math.min(MOST, days - i * MOST), 1440)))).flat();

/** An eclipse with home's list and home's sky. */
interface HomeSky {
  home: Place;
  /** What the list starts after. */
  since: number;
  coming: ComingEclipse[];
  eclipse: ComingEclipse;
  middle: number;
  reach: number;
  moments: EclipseMoment[];
}

function standFrom({ home, eclipse, middle, moments }: HomeSky): StandingPlace | null {
  const { gast, moonSeen } = eclipseMomentAt(moments, middle);
  return whereToStand(eclipse, home, altaz(moonSeen.at, frameAt(home, gast)).alt);
}

interface Options {
  place: Place;
  sky: MutableRefObject<EclipseSky | null>;
  camera: MutableRefObject<EclipseCamera>;
  draw: () => void;
  /** Flies the camera. A later flight replaces this one, and then `done` is not called. */
  fly: (to: Flight, ms: number, done?: () => void) => void;
  /** Turns the person to the Sun or Moon, as it is at the middle. */
  aim: (body: 'sun' | 'moon', moment: EclipseMoment, place: Place) => void;
}

export function useEclipse({ place, sky, camera, draw, fly, aim }: Options) {
  const [view, setView] = useState<EclipseView | null>(null);
  const [failed, setFailed] = useState(false);
  // Counts what was asked for, so an older run of events stops where it is.
  const run = useRef(0);
  const frame = useRef(0);
  const pause = useRef<ReturnType<typeof setTimeout>>();
  const homeSky = useRef<HomeSky | null>(null);
  // the sky under the slider: home's, or that of the place the person stands in
  const data = useRef<{ middle: number; moments: EclipseMoment[] } | null>(null);
  const homeNow = useRef(place);
  homeNow.current = place;
  const shown = useRef<EclipseView | null>(null);
  const worded = useRef(0);

  const change = useCallback((next: Partial<EclipseView>) => {
    if (!shown.current) return;
    shown.current = { ...shown.current, ...next };
    setView(shown.current);
  }, []);

  /** Stops the run of events and the clock; the camera flies on. An old error goes too. */
  const stop = useCallback(() => {
    run.current += 1;
    setFailed(false);
    cancelAnimationFrame(frame.current);
    clearTimeout(pause.current);
    change({ playing: false });
    return run.current;
  }, [change]);

  useEffect(() => () => {
    run.current += 1;
    cancelAnimationFrame(frame.current);
    clearTimeout(pause.current);
  }, []);

  /** Puts a moment in the picture; the words follow a few times a second. */
  const show = (moment: EclipseMoment, offset: number, last: boolean) => {
    sky.current!.moment = moment;
    draw();
    const now = performance.now();
    if (!last && now - worded.current <= WORDS_EVERY_MS) return;
    worded.current = now;
    change({ moment, offset });
  };

  const jump = (offset: number, last = true) => {
    const { middle, moments } = data.current!;
    show(eclipseMomentAt(moments, middle + offset * MINUTE), offset, last);
  };

  /** Calls `step` with 0 to 1 over `ms`. */
  const animate = (ms: number, step: (k: number) => void) => {
    const began = performance.now();
    const next = (at: number) => {
      const k = clamp((at - began) / ms, 0, 1);
      if (k < 1) frame.current = requestAnimationFrame(next);
      step(k);
    };
    frame.current = requestAnimationFrame(next);
  };

  const play = (from: number, to: number, ms: number) => {
    if (calm()) return jump(to);
    change({ playing: true });
    animate(ms, k => {
      if (k === 1) change({ playing: false });
      jump(mix(from, to, k), k === 1);
    });
  };

  /** Finishes a camera move that was cut short. */
  const settle = () => {
    const { ground, whole } = shown.current!, now = camera.current;
    const cT = ground || whole ? 0 : 1, gE = ground ? 1 : 0, away = 1 - gE;
    if (now.cT !== cT || now.gE !== gE) fly({ zoom: away, eT: away, cT, gE }, calm() ? 0 : MOVE_IN_MS);
  };

  const arrive = (id: number) => {
    const { eclipse, middle, reach, moments } = homeSky.current!;
    data.current = { middle, moments };
    sky.current!.body = eclipse.body;
    change({ eclipse, middle, reach });
    if (calm()) {
      jump(0);
      fly({ cT: 1 }, 0);
      return;
    }
    jump(-reach);
    pause.current = setTimeout(() => {
      if (id !== run.current) return;
      fly({ cT: 1 }, MOVE_IN_MS, () => { if (id === run.current) play(-reach, 0, 8000); });
    }, PAUSE_MS);
  };

  const race = (id: number, from: number, moments: EclipseMoment[], begin: number) => {
    const start = eclipseMomentAt(moments, begin), span = begin - from;
    animate(clamp(Math.abs(span) / DAY * 45, 3500, 8000), u => {
      if (id !== run.current) return;
      const k = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
      const ms = from + span * k;
      show({ ...eclipseMomentAt(moments, ms), gast: raceGast(start, ms) }, -homeSky.current!.reach, false);
      if (u === 1) arrive(id);
    });
  };

  /**
   * Goes to `wanted`, or else to the first eclipse after the one on show, or after `now`; after the
   * last one the list starts again. `opened` runs as the view opens.
   */
  const next = async (now: number, opened: () => void, wanted?: ComingEclipse): Promise<void> => {
    const id = stop();
    const from = view ? sky.current!.moment.ms : now;
    const after = wanted ? Date.parse(wanted.middle) - HOUR : (view?.eclipse ? Date.parse(view.eclipse.middle) : from) + HOUR;
    const home = homeNow.current;
    try {
      const since = Date.now() - HOUR;
      const coming = await fetchComingEclipses(since, home);
      const eclipse = coming.find(e => Date.parse(e.middle) > after) ?? coming[0];
      const middle = Date.parse(eclipse.middle), reach = sliderReach(eclipse), begin = middle - reach * MINUTE;
      const [close, days] = await Promise.all([
        around(home, middle, reach),
        calm() ? [] : daily(home, Math.min(from, begin), Math.ceil(Math.abs(begin - from) / DAY) + 2),
      ]);
      if (id !== run.current) return;
      // home changed while this was loading
      if (home !== homeNow.current) return next(now, opened, eclipse);
      homeSky.current = { home, since, coming, eclipse, middle, reach, moments: close };
      const all = [...days.filter(m => m.ms < close[0].ms || m.ms > close[close.length - 1].ms), ...close]
        .sort((a, b) => a.ms - b.ms);
      const first = eclipseMomentAt(all, calm() ? begin + reach * MINUTE : from);
      sky.current = { moment: first, body: null, turned: sky.current?.open ? sky.current.turned : false, open: true, place: home, ground: false };
      shown.current = {
        eclipse: null, coming, home, place: home, ground: false, stand: standFrom(homeSky.current), middle, reach,
        offset: -reach, moment: first, whole: false, playing: false, turned: sky.current.turned,
      };
      setView(shown.current);
      // a new home may have failed while this was loading
      setFailed(false);
      opened();
      if (calm()) {
        fly({ zoom: 1, eT: 1, cT: 0, gE: 0 }, 0);
        arrive(id);
        return;
      }
      fly({ zoom: 1, eT: 1, cT: 0, gE: 0 }, camera.current.eT > .9 ? 900 : PULL_BACK_MS, () => {
        if (id === run.current) race(id, from, all, begin);
      });
    } catch (error) {
      console.error(error);
      if (id !== run.current) return;
      setFailed(true);
      // the eclipse on show stays; a move that the new request cut short is finished
      if (shown.current?.eclipse) settle();
    }
  };

  /** Down to the ground, where the eclipse is seen, and through it to its middle. */
  const standThere = async () => {
    const id = stop();
    const { stand: to, home, offset } = shown.current!, { eclipse } = homeSky.current!;
    try {
      const local = to === home ? eclipse.local
        : (await fetchComingEclipses(Date.parse(eclipse.middle) - HOUR, to!, 1))[0].local;
      const { middle, reach } = standingRange(eclipse, local);
      const moments = await around(to!, middle, reach);
      if (id !== run.current) return;
      data.current = { middle, moments };
      const start = eclipse.body === 'sun' && offset < 0 ? -reach : clamp(offset, -reach, reach);
      Object.assign(sky.current!, { place: to, ground: true });
      change({ place: to!, ground: true, middle, reach });
      aim(eclipse.body, eclipseMomentAt(moments, middle), to!);
      jump(start);
      fly({ zoom: 0, eT: 0, cT: 0, gE: 1 }, calm() ? 0 : STAND_MS, () => {
        if (id === run.current && start < 0) play(start, 0, GROUND_PLAY_MS);
      });
    } catch (error) {
      console.error(error);
      if (id !== run.current) return;
      setFailed(true);
      settle();
    }
  };

  /** Back up from the ground to the close-up, at the same time. */
  const toSpace = () => {
    stop();
    const ms = data.current!.middle + shown.current!.offset * MINUTE;
    const { home, middle, reach, moments } = homeSky.current!;
    data.current = { middle, moments };
    Object.assign(sky.current!, { place: home, ground: false });
    change({ place: home, ground: false, whole: false, middle, reach });
    jump(clamp((ms - middle) / MINUTE, -reach, reach));
    fly({ zoom: 1, eT: 1, cT: 1, gE: 0 }, calm() ? 0 : STAND_MS);
  };

  // A new home, while the view is open: the list and the words change, and in space the clock and the disc too.
  useEffect(() => {
    const old = homeSky.current;
    if (!shown.current || !old) return;
    setFailed(false);
    if (old.home === place) return;
    // a later eclipse or a later home has its own answer
    const wanted = () => shown.current && homeNow.current === place && homeSky.current === old;
    const { eclipse: { middle: which }, since, middle, reach } = old;
    void Promise.all([fetchComingEclipses(since, place), around(place, middle, reach)]).then(([coming, moments]) => {
      if (!wanted()) return;
      const eclipse = coming.find(e => e.middle === which)!;
      homeSky.current = { home: place, since, coming, eclipse, middle, reach, moments };
      const { eclipse: arrived, ground, offset } = shown.current!;
      change({ home: place, coming, stand: standFrom(homeSky.current), eclipse: arrived && eclipse });
      if (ground) return;
      sky.current!.place = place;
      change({ place });
      if (!arrived) return;
      data.current = { middle, moments };
      jump(offset);
    }).catch(error => {
      console.error(error);
      if (wanted()) setFailed(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new home starts this; the rest is read from refs
  }, [place]);

  const toggleWhole = () => {
    stop();
    change({ whole: !shown.current!.whole });
    // all of it, because this flight may replace the one up from the ground
    fly({ zoom: 1, eT: 1, gE: 0, cT: shown.current!.whole ? 0 : 1 }, calm() ? 0 : 1700);
  };

  const togglePlay = () => {
    const { playing, offset, reach } = shown.current!;
    stop();
    settle();
    if (playing) return;
    const from = offset >= reach - 1 ? -reach : offset;
    play(from, reach, Math.max(1500, (reach - from) / (2 * reach) * 15_000));
  };

  const slide = (offset: number) => {
    stop();
    settle();
    jump(offset);
  };

  const turn = (ua: number, ue: number, uz: number) => {
    if (!sky.current?.open || sky.current.ground) return;
    const { orbit } = camera.current;
    orbit.ua += ua;
    orbit.ue += ue;
    orbit.uz += uz;
    if ((ua || ue) && !sky.current.turned) {
      sky.current.turned = true;
      change({ turned: true });
    }
    draw();
  };

  /** Leaves the view. The caller flies the camera back. */
  const close = () => {
    stop();
    if (sky.current) sky.current.open = false;
    shown.current = null;
    setView(null);
  };

  return { view, failed, next, standThere, toSpace, toggleWhole, togglePlay, slide, turn, close, cancel: stop };
}
