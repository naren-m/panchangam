// The book's Moon beside the real one, at the moment chosen on the time slider.
import React from 'react';
import { useDaySky, type DaySky } from '../../hooks/useDaySky';
import { SavedNotice } from '../common/SavedNotice/SavedNotice';
import { todayAt, useDayMoment } from '../../hooks/useDayMoment';
import { useSelectedTime } from '../../hooks/useSelectedTime';
import { describeTime, offsetMinutesOf, type PlaceClock } from '../../utils/placeTime';
import type { SkySnapshot, TithiChange } from '../../services/skyViewApi';
import type { Settings } from '../../types/panchangam';

/** How far the book's and the sky's Moon are each ahead of their own Sun, in degrees. */
function leadsOf(snapshot: SkySnapshot) {
  const book = snapshot.surya_siddhanta;
  const sun = snapshot.bodies.find(b => b.id === 'sun');
  const moon = snapshot.bodies.find(b => b.id === 'moon');
  if (!book || !sun || !moon) return null;
  return {
    book: turn(book.moon_longitude - book.sun_longitude),
    sky: turn(moon.sidereal_longitude - sun.sidereal_longitude),
  };
}

const turn = (degrees: number) => ((degrees % 360) + 360) % 360;
/** The short way round, from -180 to 180. */
const around = (degrees: number) => turn(degrees + 180) - 180;

// The server solves both times, so the sentence is one per change and the slider does not move it.
function changeLine(change: TithiChange, today: boolean, clock: PlaceClock, format: '12' | '24'): string {
  // Whole minutes, so the difference agrees with the two times shown.
  const minute = (iso: string) => Math.floor(Date.parse(iso) / 60_000);
  const late = minute(change.book_time) - minute(change.sky_time);
  const total = Math.abs(late);
  const length = total < 60 ? `${total} min` : `${Math.floor(total / 60)} h ${total % 60} min`;
  const difference = late === 0 ? 'the same time' : `${length} ${late > 0 ? 'later' : 'earlier'}`;
  return `${today ? 'Today' : 'On this day'} the sky's tithi changes at ${describeTime(change.sky_time, clock, format)}. `
    + `The book says ${describeTime(change.book_time, clock, format)}, ${difference}.`;
}

/** Degrees of the track in the close-up. At 375 px it is over 240 px wide, so 1° is at least 8 px. */
const WINDOW = 30;
const TRACK_MIN_PX = WINDOW * 8;

const Marker: React.FC<{ name: string; left: number; className: string }> = ({ name, left, className }) => (
  <span
    data-testid={name}
    className={`absolute h-4 w-4 -translate-x-1/2 rounded-full border-2 ${className}`}
    style={{ left: `${left}%` }}
  />
);

/** The close-up of the track around the two Moons, with the places where a tithi starts. */
const CloseUp: React.FC<{ book: number; sky: number }> = ({ book, sky }) => {
  const gap = around(book - sky);
  const middle = sky + gap / 2;
  const left = (lead: number) => ((around(lead - middle) + WINDOW / 2) / WINDOW) * 100;
  const edges: number[] = [];
  for (let edge = Math.ceil((middle - WINDOW / 2) / 12) * 12; edge <= middle + WINDOW / 2; edge += 12) {
    edges.push(turn(edge));
  }
  const apart = Math.abs(gap).toFixed(1);
  const words = apart === '0.0'
    ? "The two Moons are less than 0.1° apart."
    : `The book's Moon is ${apart}° ${gap > 0 ? 'ahead of' : 'behind'} the sky's.`;

  return (
    <>
      <div
        role="img"
        aria-label={`${WINDOW}° of the track. ${words}`}
        className="relative mx-2 h-16 overflow-hidden"
        style={{ minWidth: TRACK_MIN_PX }}
      >
        <div className="absolute top-6 h-1 w-full rounded bg-orange-200" />
        {edges.map(edge => {
          const at = left(edge);
          return (
            <div key={edge} data-testid="tithi-edge" className="absolute top-0 -translate-x-1/2 text-center" style={{ left: `${at}%` }}>
              <span className="mx-auto block h-12 w-0.5 bg-gray-500" />
              {/* The line (3rem) and this label (1rem) fill the h-16 box. The shift, a share of the label's
                  own width, keeps the label inside the track: left-aligned at 0%, right-aligned at 100%. */}
              <span className="block whitespace-nowrap text-xs leading-4 text-gray-600" style={{ transform: `translateX(${50 - at}%)` }}>
                tithi {edge / 12 + 1}
              </span>
            </div>
          );
        })}
        <Marker name="book-moon" left={left(book)} className="top-1 border-orange-700 bg-orange-400" />
        <Marker name="sky-moon" left={left(sky)} className="top-7 border-indigo-700 bg-indigo-300" />
      </div>
      <p className="text-center text-sm">
        <span className="text-orange-700">Top: the book&apos;s Moon.</span>{' '}
        <span className="text-indigo-700">Bottom: the sky&apos;s Moon.</span>{' '}
        Each is measured from its own Sun. A new tithi starts at each upright line.
      </p>
      <p className="text-center font-semibold">{words}</p>
      <div className="flex items-center justify-center gap-2 text-xs text-gray-600">
        <WholeCircle book={book} sky={sky} />
        <span>The whole circle of 360°. The track above is only {WINDOW}° of it.</span>
      </div>
    </>
  );
};

const WholeCircle: React.FC<{ book: number; sky: number }> = ({ book, sky }) => (
  <svg width="56" height="56" viewBox="-28 -28 56 56" aria-hidden="true" className="shrink-0">
    <circle r="22" fill="none" strokeWidth="3" className="stroke-orange-200" />
    {[{ lead: book, color: 'fill-orange-500' }, { lead: sky, color: 'fill-indigo-500' }].map(({ lead, color }) => (
      <circle key={color} r="4" className={color} cx={22 * Math.sin((lead * Math.PI) / 180)} cy={-22 * Math.cos((lead * Math.PI) / 180)} />
    ))}
  </svg>
);

const DayTrack: React.FC<{ day: DaySky; date: string; settings: Settings }> = ({ day, date, settings }) => {
  const { snapshots } = day;
  const { index, last, times, setTimeMs } = useDayMoment(snapshots);
  const leads = leadsOf(snapshots[index]);
  if (!leads) return <p className="text-sm text-amber-700">The book&apos;s Moon is not available right now.</p>;

  const clock = {
    timeZone: settings.location.timezone,
    offsetMinutes: offsetMinutesOf(day.sunrise),
    baseDate: date,
  };
  const now = describeTime(snapshots[index].timestamp, clock, settings.time_format) ?? '';
  const today = date === todayAt(settings.location.timezone);
  // The first snapshot is at this day's sunrise, so its list is this day's.
  const changes = snapshots[0].tithi_changes;

  return (
    <div className="mt-3 space-y-2">
      {changes?.map(change => (
        <p key={change.sky_time} className="text-center font-semibold text-orange-800">
          {changeLine(change, today, clock, settings.time_format)}
        </p>
      ))}
      {changes?.length === 0 && (
        <p className="text-center font-semibold text-orange-800">
          The sky&apos;s tithi does not change from {today ? "today's" : "this day's"} sunrise to the next one.
        </p>
      )}
      {!changes && <p className="text-center text-sm text-amber-700">The tithi change times are not available right now.</p>}
      <p className="text-center font-semibold">{date}, {now}</p>
      <input
        type="range"
        min={0}
        max={last}
        value={index}
        onChange={event => setTimeMs(times(Number(event.target.value)))}
        aria-label="Time for the two Moons, from sunrise to the next sunrise"
        aria-valuetext={now}
        className="h-8 w-full accent-orange-500"
      />
      <CloseUp book={leads.book} sky={leads.sky} />
    </div>
  );
};

export const MoonCompare: React.FC<{ settings: Settings }> = ({ settings }) => {
  const { date } = useSelectedTime();
  const day = date ?? todayAt(settings.location.timezone);
  const { data, error, retry } = useDaySky(day, settings);

  return (
    <section aria-label="The book's Moon and the real Moon" className="rounded-lg bg-white p-4 shadow-lg">
      <h3 className="text-lg font-bold text-orange-800">The book&apos;s Moon and the real Moon</h3>
      <p className="text-xs text-gray-600">
        This is our own rebuild of the book&apos;s method. The starting values 90° (the Moon&apos;s slow point) and
        77.28° (the Sun&apos;s) come from tradition, not from a verse we quote. Some small corrections are left out.
        The calendar on this site uses modern positions.
      </p>
      {error && (
        <div role="alert" className="text-center text-sm text-red-700">
          {error} <button type="button" onClick={retry} className="underline">Try again</button>
        </div>
      )}
      {!error && !data && <p className="text-center text-gray-600">Loading the two Moons…</p>}
      <SavedNotice saved={data?.saved} place={settings.location} className="rounded-lg border border-amber-400 bg-amber-50 p-2 text-center text-sm text-amber-900" />
      {data && <DayTrack key={data.sunrise} day={data} date={day} settings={settings} />}
    </section>
  );
};
