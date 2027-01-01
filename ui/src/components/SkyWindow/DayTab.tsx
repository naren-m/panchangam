// The Day tab: dinakarma by part of day, and the times to know. A tap moves the sky there (#301).
import { ASHTANGA, DUTIES_SOURCE } from '../../data/dinakarma';
import type { TimedPart } from './dayTimes';
import { AshtangaCredit, OldTextLabel, OldVerses } from './OldVerses';
import { clockText } from './panelText';
import type { RightNow } from './rightNow';

/** Just inside a stretch, so that the sky lands in it and not on its edge. */
const INSIDE_MS = 60_000;

interface TimeRow {
  name: string;
  start: number;
  more: string;
  on: boolean;
}

function TimeList({ rows, timeZone, onGo }: { rows: TimeRow[]; timeZone: string; onGo: (ms: number) => void }) {
  return (
    <div className="times">
      {rows.map(({ name, start, more, on }) => (
        <button key={`${name}${start}`} type="button" aria-current={on ? 'time' : undefined} onClick={() => onGo(start + INSIDE_MS)}>
          <span className="at">{clockText(timeZone, start, start)}</span>
          <span><b>{name}</b><span className="more-about">{more}</span></span>
        </button>
      ))}
    </div>
  );
}

/** The verse for the part of the day, and which of the text's times it is for. */
function PartVerse({ part }: { part: TimedPart }) {
  const [time, verses] = Object.entries(ASHTANGA.day).find(([, group]) => group.some(({ verse }) => verse === part.verse))!;
  return <OldVerses verses={verses.filter(({ verse }) => verse === part.verse)} note={`, for: ${time.toLowerCase()}`} />;
}

interface DayTabProps {
  timeZone: string;
  facts: RightNow;
  onGo: (ms: number) => void;
}

export function DayTab({ timeZone, facts: { times, part, running }, onGo }: DayTabProps) {
  const to = (end: number) => `to ${clockText(timeZone, end, end)}`;
  return (
    <>
      <h2>Dinakarma</h2>
      {times && part ? (
        <>
          <p className="cap">Tap a time and the sky moves there.</p>
          <TimeList timeZone={timeZone} onGo={onGo}
            rows={times.parts.map(one => ({ name: `${one.name}, ${one.when}`, start: one.start, more: one.duty, on: one === part }))} />
          <PartVerse part={part} />
          <h3>Times to know</h3>
          <TimeList timeZone={timeZone} onGo={onGo} rows={times.times.map(one => ({
            name: one.name,
            start: one.start,
            more: `${to(one.end)}. ${one.avoid === undefined ? 'Shivaratri puja hour' : one.avoid ? 'Avoid new starts' : 'Good for starting'}`,
            on: running.includes(one),
          }))} />
        </>
      ) : <p>The times of this day are not here yet.</p>}
      <details>
        <summary>All the daily verses</summary>
        <OldTextLabel />
        {Object.entries(ASHTANGA.day).map(([time, verses]) => <div key={time}><h3>{time}</h3><OldVerses verses={verses} /></div>)}
      </details>
      <details>
        <summary>Where this comes from</summary>
        <p className="cap">
          Duties: <a href={DUTIES_SOURCE}>Hindu Dharma, Kanchi Kamakoti Peetham</a>. <AshtangaCredit /> Rahu Kalam, Yamagandam and
          Gulika Kalam are custom. Durmuhurtam follows the app's table from Muhurta Chintamani, not checked yet.
        </p>
      </details>
    </>
  );
}
