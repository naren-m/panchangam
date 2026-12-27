// The eclipse view's run of events: the race to the eclipse, the pause on the whole picture, the
// move in close, and then the time of the eclipse under the slider. Ported from
// docs/prototypes/eclipse/index.html.
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { fetchNextEclipse, type Eclipse } from '../../services/eclipseApi';
import { fetchSkyViewSeries } from '../../services/skyViewApi';
import {
  eclipseMomentAt, raceGast, sliderReach, toEclipseMoment, type EclipseMoment, type Orbit,
} from './eclipseMath';
import { clamp, mix, type Place } from './skyMath';

/** What the picture draws while the eclipse view is open, and while the camera flies back from it. */
export interface EclipseSky {
  moment: EclipseMoment;
  body: 'sun' | 'moon' | null;
  turned: boolean;
  open: boolean;
}

export interface EclipseCamera {
  zoom: number;
  eT: number;
  cT: number;
  orbit: Orbit;
}

export interface EclipseView {
  /** Null while time races to it. */
  eclipse: Eclipse | null;
  /** Minutes the slider reaches each way from the middle. */
  reach: number;
  offset: number;
  /** The time in the picture. */
  ms: number;
  whole: boolean;
  playing: boolean;
  turned: boolean;
}

export const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

const MINUTE = 60_000;
const DAY = 86_400_000;
const PAUSE_MS = 2000;
const PULL_BACK_MS = 2600;
const MOVE_IN_MS = 1900;
const WORDS_EVERY_MS = 90;
/** The API takes at most this many snapshots. */
const MOST = 288;

interface Options {
  place: Place;
  sky: MutableRefObject<EclipseSky | null>;
  camera: MutableRefObject<EclipseCamera>;
  draw: () => void;
  /** Flies the camera. A later flight replaces this one, and then `done` is not called. */
  fly: (to: Partial<Pick<EclipseCamera, 'zoom' | 'eT' | 'cT'>>, ms: number, done?: () => void) => void;
}

export function useEclipse({ place, sky, camera, draw, fly }: Options) {
  const [view, setView] = useState<EclipseView | null>(null);
  const [failed, setFailed] = useState(false);
  // Counts what was asked for, so an older run of events stops where it is.
  const run = useRef(0);
  const frame = useRef(0);
  const pause = useRef<ReturnType<typeof setTimeout>>();
  const data = useRef<{ eclipse: Eclipse; reach: number; moments: EclipseMoment[] } | null>(null);
  const shown = useRef<EclipseView | null>(null);
  const worded = useRef(0);

  const change = useCallback((next: Partial<EclipseView>) => {
    if (!shown.current) return;
    shown.current = { ...shown.current, ...next };
    setView(shown.current);
  }, []);

  /** Stops the run of events and the clock; the camera flies on. */
  const stop = useCallback(() => {
    run.current += 1;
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
    change({ ms: moment.ms, offset });
  };

  const jump = (offset: number, last = true) => {
    const { eclipse, moments } = data.current!;
    show(eclipseMomentAt(moments, Date.parse(eclipse.middle) + offset * MINUTE), offset, last);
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

  /** Finishes a move in or out that was cut short. */
  const settle = () => {
    const wanted = shown.current!.whole ? 0 : 1;
    if (camera.current.cT !== wanted) fly({ cT: wanted }, calm() ? 0 : MOVE_IN_MS);
  };

  const arrive = (id: number) => {
    const { eclipse, reach } = data.current!;
    sky.current!.body = eclipse.body;
    change({ eclipse, reach });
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
      show({ ...eclipseMomentAt(moments, ms), gast: raceGast(start, ms) }, -data.current!.reach, false);
      if (u === 1) arrive(id);
    });
  };

  /** Goes to the first eclipse after the one on show, or else after `now`. `opened` runs as the view opens. */
  const next = async (now: number, opened: () => void) => {
    const id = stop();
    setFailed(false);
    const from = view ? sky.current!.moment.ms : now;
    const after = view?.eclipse ? Date.parse(view.eclipse.middle) : from;
    try {
      const eclipse = await fetchNextEclipse(after + 60 * MINUTE);
      const reach = sliderReach(eclipse), begin = Date.parse(eclipse.middle) - reach * MINUTE;
      const { latitude, longitude, timezone } = place;
      const series = async (start: number, count: number, stepMinutes: number) =>
        (await fetchSkyViewSeries({ latitude, longitude, timezone, start: new Date(start), count, stepMinutes }))
          .map(snapshot => toEclipseMoment(snapshot, longitude));
      const [close, days] = await Promise.all([
        series(begin, reach + 1, 2),
        calm() ? [] : series(Math.min(from, begin), Math.min(MOST, Math.ceil(Math.abs(begin - from) / DAY) + 2), 1440),
      ]);
      if (id !== run.current) return;
      data.current = { eclipse, reach, moments: close };
      const all = [...days.filter(m => m.ms < close[0].ms || m.ms > close[close.length - 1].ms), ...close]
        .sort((a, b) => a.ms - b.ms);
      const first = eclipseMomentAt(all, calm() ? begin + reach * MINUTE : from);
      sky.current = { moment: first, body: null, turned: sky.current?.open ? sky.current.turned : false, open: true };
      shown.current = {
        eclipse: null, reach, offset: -reach, ms: first.ms, whole: false, playing: false, turned: sky.current.turned,
      };
      setView(shown.current);
      opened();
      if (calm()) {
        fly({ zoom: 1, eT: 1, cT: 0 }, 0);
        arrive(id);
        return;
      }
      fly({ zoom: 1, eT: 1, cT: 0 }, camera.current.eT > .9 ? 900 : PULL_BACK_MS, () => {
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

  const toggleWhole = () => {
    stop();
    change({ whole: !shown.current!.whole });
    fly({ cT: shown.current!.whole ? 0 : 1 }, calm() ? 0 : 1700);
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
    if (!sky.current?.open) return;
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
    setFailed(false);
  };

  return { view, failed, next, toggleWhole, togglePlay, slide, turn, close, cancel: stop };
}
