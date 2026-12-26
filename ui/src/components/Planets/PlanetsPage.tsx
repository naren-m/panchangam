import React, { useEffect, useLayoutEffect, useState } from 'react';
import { NorthIndianChart, SouthIndianChart } from './BoxCharts';
import { SkyVisualizationContainer } from '../SkyVisualization/SkyVisualizationContainer';
import { useDaySky, type DaySky } from '../../hooks/useDaySky';
import { useSelectedTime } from '../../hooks/useSelectedTime';
import {
  SIGNS, grahasOf, nakshatraName, snapshotIndexAt, tithiName, tithiNumber, type Graha, type GrahaId,
} from '../../utils/jyotishaChart';
import { describeTime, offsetMinutesOf } from '../../utils/placeTime';
import type { Settings } from '../../types/panchangam';

export const CHART_STYLE_KEY = 'panchangam.chartStyle';
const PLAY_STEP_MS = 100;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const BUTTON = 'rounded-lg border border-orange-300 px-3 py-2 text-sm disabled:opacity-50';
type ChartStyle = 'south' | 'north';

const NODE_NOTE = 'Rahu and Ketu are not solid planets. They are the two points where the Moon\'s path crosses the Sun\'s path.';

function savedStyle(): ChartStyle {
  try {
    return localStorage.getItem(CHART_STYLE_KEY) === 'north' ? 'north' : 'south';
  } catch {
    return 'south';
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia(REDUCED_MOTION).matches);
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

const todayAt = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const Details: React.FC<{ graha: Graha }> = ({ graha }) => (
  <div role="status" className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-gray-800">
    <h3 className="font-semibold text-orange-800">{graha.name}</h3>
    <p>
      Sign: {SIGNS[graha.sign - 1]}, {Math.floor(graha.longitude % 30)}° from its start.
      {' '}Nakshatra (star group): {nakshatraName(graha.nakshatra)}.
    </p>
    {graha.retrograde && <p>Right now it seems to move backwards against the stars.</p>}
    {(graha.id === 'rahu' || graha.id === 'ketu') && <p className="mt-1">{NODE_NOTE}</p>}
  </div>
);

const DayChart: React.FC<{ day: DaySky; date: string; settings: Settings }> = ({ day, date, settings }) => {
  const { timeMs, setTimeMs } = useSelectedTime();
  const { snapshots } = day;
  const last = snapshots.length - 1;
  const times = (i: number) => Date.parse(snapshots[i].timestamp);

  // A time from another day (or none yet) becomes now, if now is in this day, else sunrise.
  const inDay = (ms: number) => ms >= times(0) && ms <= times(last);
  const effective = timeMs !== null && inDay(timeMs) ? timeMs : inDay(Date.now()) ? Date.now() : times(0);
  const index = snapshotIndexAt(snapshots, effective);
  const snapshot = snapshots[index];
  // A layout effect runs before any input can arrive, so this never overwrites what the person just chose.
  useLayoutEffect(() => {
    if (timeMs !== times(index)) setTimeMs(times(index));
  });

  const [style, setStyle] = useState<ChartStyle>(savedStyle);
  const [selected, setSelected] = useState<GrahaId | null>(null);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = useReducedMotion();
  const running = playing && !reducedMotion && index < last;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setTimeMs(Date.parse(snapshots[index + 1].timestamp)), PLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [running, index, snapshots, setTimeMs]);

  const goTo = (next: number) => {
    setPlaying(false);
    setTimeMs(times(Math.min(last, Math.max(0, next))));
  };

  const handleKey = (event: React.KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
      PageDown: index - 10, PageUp: index + 10, Home: 0, End: last,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    goTo(moves[event.key]);
  };

  const togglePlay = () => {
    if (!running && index === last) setTimeMs(times(0));
    setPlaying(!running);
  };

  const chooseStyle = (next: ChartStyle) => {
    setStyle(next);
    try {
      localStorage.setItem(CHART_STYLE_KEY, next);
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
  };

  const clock = {
    timeZone: settings.location.timezone,
    offsetMinutes: offsetMinutesOf(day.sunrise),
    baseDate: date,
  };
  const timeText = (iso: string) => describeTime(iso, clock, settings.time_format) ?? '';
  const now = timeText(snapshot.timestamp);

  const grahas = grahasOf(snapshot);
  const sun = grahas.find(g => g.id === 'sun');
  const moon = grahas.find(g => g.id === 'moon');
  const lagnaSign = snapshot.lagna?.sign;
  const chart = { grahas, selected, onSelect: setSelected };
  const chosen = grahas.find(g => g.id === selected);

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
    <div className="min-w-0 space-y-3">
      {sun && moon && (
        <dl className="grid grid-cols-2 gap-2 text-center">
          <div>
            <dt className="text-xs text-gray-500">Tithi (Moon day)</dt>
            <dd className="font-semibold text-orange-800">{tithiName(tithiNumber(sun.longitude, moon.longitude))}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Nakshatra (Moon&apos;s star group)</dt>
            <dd className="font-semibold text-orange-800">{nakshatraName(moon.nakshatra)}</dd>
          </div>
        </dl>
      )}

      <div role="group" aria-label="Chart style" className="flex justify-center gap-2">
        {([['south', 'South Indian'], ['north', 'North Indian']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={style === value}
            onClick={() => chooseStyle(value)}
            className={`${BUTTON} ${style === value ? 'bg-orange-500 text-white' : 'bg-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {style === 'south' && <SouthIndianChart {...chart} lagnaSign={lagnaSign} />}
      {style === 'north' && lagnaSign !== undefined && <NorthIndianChart {...chart} lagnaSign={lagnaSign} />}
      {lagnaSign === undefined && (
        <p className="text-sm text-amber-700">
          The lagna (rising sign) is not available{style === 'north' && ', so the North Indian chart cannot be drawn'}.
          {' '}{snapshot.lagna_unavailable_reason}
        </p>
      )}

      <div>
        <p className="text-center text-lg font-semibold">{now}</p>
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          onChange={event => goTo(Number(event.target.value))}
          onKeyDown={handleKey}
          aria-label="Time of day, from sunrise to the next sunrise"
          aria-valuetext={now}
          className="h-8 w-full accent-orange-500"
        />
        <div className="flex justify-between text-xs text-gray-500">
          <span>Sunrise {timeText(day.sunrise)}</span>
          <span>Next sunrise {timeText(day.nextSunrise)}</span>
        </div>
      </div>

      <div className="text-center">
        <button type="button" onClick={togglePlay} disabled={reducedMotion} className={`${BUTTON} bg-white`}>
          {running ? 'Pause' : 'Play the day'}
        </button>
        {reducedMotion && (
          <p className="mt-1 text-xs text-gray-600">
            Play is off because your device asks for reduced motion. Drag the slider instead.
          </p>
        )}
      </div>

      {chosen ? <Details graha={chosen} /> : <p className="text-center text-sm text-gray-600">Tap a planet to learn where it is.</p>}
    </div>
      <SkyVisualizationContainer
        snapshot={snapshot}
        latitude={settings.location.latitude}
        longitude={settings.location.longitude}
        selected={selected}
        onSelect={setSelected}
      />
    </div>
  );
};

export const PlanetsPage: React.FC<{ settings: Settings }> = ({ settings }) => {
  const { date, setDate } = useSelectedTime();
  const day = date ?? todayAt(settings.location.timezone);
  const { data, error, retry } = useDaySky(day, settings);

  return (
    <section className="mx-auto max-w-md space-y-3 rounded-lg lg:max-w-4xl bg-white p-2 shadow-lg sm:p-4">
      <h2 className="text-center text-xl font-bold text-orange-800">Planets</h2>
      <p className="text-center text-sm text-gray-600">Where the planets are, for {settings.location.name}.</p>
      <label className="flex items-center justify-center gap-2 text-sm">
        Day
        <input
          type="date"
          value={day}
          onChange={event => setDate(event.target.value || null)}
          className="rounded border border-orange-300 px-2 py-1"
        />
      </label>
      {error && (
        <div role="alert" className="text-center text-sm text-red-700">
          {error} <button type="button" onClick={retry} className="underline">Try again</button>
        </div>
      )}
      {!error && !data && <p className="text-center text-gray-600">Loading the planets…</p>}
      {data && <DayChart key={data.sunrise} day={data} date={day} settings={settings} />}
    </section>
  );
};
