// The panel's three tabs and the way to another day (#301).
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

const TABS = ['Sky', 'Day', 'Month'] as const;
export type Tab = (typeof TABS)[number];

/** A tab's panel. Its content is kept only if it is given while another tab is chosen. */
export function TabPanel({ tab, chosen, className, children }: { tab: Tab; chosen: Tab; className?: string; children: ReactNode }) {
  return <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} hidden={tab !== chosen} className={className}>{children}</div>;
}

export function SkyTabs({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length];
    onTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <div className="views" role="tablist" aria-label="Panel" onKeyDown={arrows}>
      {TABS.map(name => (
        <button key={name} type="button" role="tab" id={`tab-${name}`} aria-controls={`panel-${name}`}
          aria-selected={name === tab} tabIndex={name === tab ? 0 : -1} onClick={() => onTab(name)}>{name}</button>
      ))}
    </div>
  );
}

const FIRST_DAY = '1950-01-01';
const LAST_DAY = '2099-12-31';

/** `date` is the day on show. The field keeps its own text, so that typing a date is not disturbed half way. */
export function DayPicker({ date, onPick }: { date: string; onPick: (date: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const show = () => { field.current!.value = date; };
  useEffect(() => {
    if (document.activeElement !== field.current) field.current!.value = date;
  }, [date]);
  return (
    <div className="row pick-day">
      <label htmlFor="day">Go to a day</label>
      <input type="date" id="day" ref={field} defaultValue={date} min={FIRST_DAY} max={LAST_DAY} onBlur={show}
        onChange={e => { if (e.target.value >= FIRST_DAY && e.target.value <= LAST_DAY) onPick(e.target.value); }} />
    </div>
  );
}
