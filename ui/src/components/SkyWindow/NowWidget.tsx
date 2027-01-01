// "What is it right now?" in one look, over the sky's top right corner and below the sky on a phone (#301).
// Approved in the prototype of 31 December 2026.
import { useEffect, useState, type Ref } from 'react';
import { ADITYAS } from '../../data/dinakarma';
import { masaName } from './almanac';
import { clockText } from './panelText';
import { cityName, type RightNow } from './rightNow';
import { RASHIS, type Place } from './skyMath';

/** The running time, by the second; a chosen time stands still. */
function Clock({ timeZone, now, live }: { timeZone: string; now: number; live: boolean }) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const update = () => { if (!document.hidden) setTick(Date.now()); };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [live]);
  return (
    <p className="clock">
      {new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', ...(live && { second: '2-digit' }) })
        .format(live ? Math.max(tick, now) : now)}
    </p>
  );
}

interface NowWidgetProps {
  place: Place;
  now: number;
  live: boolean;
  facts: RightNow;
  /** In the space view it shrinks, so that it does not cover the wheel. */
  slim: boolean;
  onDay: () => void;
  widgetRef: Ref<HTMLElement>;
}

export function NowWidget({ place, now, live, facts, slim, onDay, widgetRef }: NowWidgetProps) {
  const { part, running, masa, year, paksha, tithi, lagna } = facts;
  const clock = (at: number) => clockText(place.timezone, at, now);
  const date = new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(now);
  const rows = [
    ['Year', `${year.name}, Shaka ${year.shaka}`],
    ['Masa', masaName(masa)],
    ['Surya', ADITYAS[masa.index].name],
    ['Paksha', paksha],
    ['Tithi', tithi],
    ['Lagna', lagna && `${RASHIS[lagna.rashi]} until ${clock(lagna.end)}`],
  ].filter(([, value]) => value);

  return (
    <aside id="right-now" className={slim ? 'slim' : undefined} ref={widgetRef} aria-label="Right now">
      <Clock timeZone={place.timezone} now={now} live={live} />
      <p className="soft date">{cityName(place)}, {date}</p>
      <dl className="almanac">
        {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      {part && (
        <div className="running">
          <p className="soft label">{live ? 'Running now' : 'At this time'}</p>
          <p className="part">{part.name}</p>
          <p className="duty">Until {clock(part.end)}. {part.duty}.</p>
          {running.map(({ name, start, end, says }) => <p key={`${name}${start}`} className="also"><b>{name}</b> until {clock(end)}<span className="says">. {says}</span></p>)}
        </div>
      )}
      <button type="button" onClick={onDay}>What to do today</button>
    </aside>
  );
}
