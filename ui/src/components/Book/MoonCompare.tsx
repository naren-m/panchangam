// The book's Moon beside the real one, at the moment chosen on the time slider.
import React from 'react';
import { useDaySky, type DaySky } from '../../hooks/useDaySky';
import { todayAt, useDayMoment } from '../../hooks/useDayMoment';
import { useSelectedTime } from '../../hooks/useSelectedTime';
import { SIGNS } from '../../utils/jyotishaChart';
import { describeTime, offsetMinutesOf } from '../../utils/placeTime';
import type { SkySnapshot } from '../../services/skyViewApi';
import type { Settings } from '../../types/panchangam';

/** The book's and the sky's Moon, and each one's lead over its own Sun. */
function moonsOf(snapshot: SkySnapshot) {
  const book = snapshot.surya_siddhanta;
  const sun = snapshot.bodies.find(b => b.id === 'sun');
  const moon = snapshot.bodies.find(b => b.id === 'moon');
  if (!book || !sun || !moon) return null;
  return {
    book: book.moon_longitude,
    sky: moon.sidereal_longitude,
    bookLead: book.moon_longitude - book.sun_longitude,
    skyLead: moon.sidereal_longitude - sun.sidereal_longitude,
  };
}

const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

// Method: an estimate from the Moon - Sun gap, not from two solved change times. A tithi changes
// when the Moon's lead over the Sun passes a multiple of 12°, so the gap between the two leads,
// divided by how fast the real lead grows over this day, is how far apart the changes are.
function changeLine(snapshots: SkySnapshot[], index: number, when: string): string | null {
  const first = snapshots[0];
  const final = snapshots[snapshots.length - 1];
  const now = moonsOf(snapshots[index]);
  const start = moonsOf(first);
  const end = moonsOf(final);
  if (!now || !start || !end) return null;
  const perMinute = turn(end.skyLead - start.skyLead)
    / ((Date.parse(final.timestamp) - Date.parse(first.timestamp)) / 60_000);
  if (!(perMinute > 0)) return null;
  const gap = turn(now.bookLead - now.skyLead + 180) - 180;
  const total = Math.round(Math.abs(gap) / perMinute);
  if (total === 0) return `The book's tithi changes at the same time as the sky's ${when}.`;
  const length = total < 60 ? `${total} min` : `${Math.floor(total / 60)} h ${total % 60} min`;
  // A book Moon that is ahead reaches the next tithi first.
  return `The book's tithi changes ${length} ${gap > 0 ? 'earlier' : 'later'} than the sky's ${when}.`;
}

const Marker: React.FC<{ name: string; longitude: number; className: string }> = ({ name, longitude, className }) => (
  <span
    data-testid={name}
    className={`absolute h-4 w-4 -translate-x-1/2 rounded-full border-2 ${className}`}
    style={{ left: `${(longitude / 360) * 100}%` }}
  />
);

const place = (longitude: number) => `${longitude.toFixed(1)}° (${SIGNS[Math.floor(longitude / 30) % 12]})`;

const DayTrack: React.FC<{ day: DaySky; date: string; settings: Settings }> = ({ day, date, settings }) => {
  const { snapshots } = day;
  const { index, last, times, setTimeMs } = useDayMoment(snapshots);
  const moons = moonsOf(snapshots[index]);
  if (!moons) return <p className="text-sm text-amber-700">The book&apos;s Moon is not available right now.</p>;

  const clock = {
    timeZone: settings.location.timezone,
    offsetMinutes: offsetMinutesOf(day.sunrise),
    baseDate: date,
  };
  const now = describeTime(snapshots[index].timestamp, clock, settings.time_format) ?? '';
  const line = changeLine(snapshots, index, date === todayAt(settings.location.timezone) ? 'today' : 'on this day');

  return (
    <div className="mt-3 space-y-2">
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
      <div
        role="img"
        aria-label={`Zodiac track. Book's Moon at ${place(moons.book)}, sky's Moon at ${place(moons.sky)}.`}
        className="relative mx-2 h-10"
      >
        <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded bg-orange-200" />
        <Marker name="book-moon" longitude={moons.book} className="top-0 border-orange-700 bg-orange-400" />
        <Marker name="sky-moon" longitude={moons.sky} className="bottom-0 border-indigo-700 bg-indigo-300" />
      </div>
      <div className="flex justify-between text-xs text-gray-500"><span>0° Aries</span><span>360°</span></div>
      <p className="text-center text-sm">
        <span className="text-orange-700">Top, the book&apos;s Moon: {place(moons.book)}.</span>{' '}
        <span className="text-indigo-700">Bottom, the sky&apos;s Moon: {place(moons.sky)}.</span>
      </p>
      {line && <p className="text-center font-semibold text-orange-800">{line}</p>}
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
      {data && <DayTrack key={data.sunrise} day={data} date={day} settings={settings} />}
    </section>
  );
};
