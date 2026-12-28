import React from 'react';
import { Muhurta, PanchangamData, Settings } from '../../types/panchangam';
import {
  buildClock, formatDayMinutes, minutesFromClockText, minutesFromIso, minutesFromNow, PlaceClock,
} from '../../utils/placeTime';
import { currentIndex, intervalsFor, LIMB_KINDS } from '../../utils/limbs';
import { limbContent } from '../../utils/whyThisOne';
import { clockOnly, type TimeLabel } from '../../utils/naazhikai';
import { ExplainableName, type ExplanationContent } from './NameExplanationDialog';
import { LocalizedName } from '../common/LocalizedName';

interface DayBarProps {
  data: PanchangamData;
  settings: Settings;
  now?: Date;
  label?: TimeLabel;
}

interface Segment {
  label: string;
  number?: number;
  start: number;
  end: number;
  isNow?: boolean;
  content: ExplanationContent | null;
}

const PERIODS = [
  { type: 'RAHU_KALAM', label: 'Rahu Kalam', border: 'border-dashed border-red-600 bg-red-100' },
  { type: 'YAMAGANDAM', label: 'Yamagandam', border: 'border-dotted border-orange-600 bg-orange-100' },
  { type: 'GULIKA_KALAM', label: 'Gulika Kalam', border: 'border-double border-yellow-700 bg-yellow-100' },
  { type: 'ABHIJIT_MUHURTA', label: 'Abhijit', border: 'border-solid border-green-700 bg-green-100' },
];

/** Place a wall-clock time on the bar's day, which starts at sunrise. */
function onBarDay(minutes: number, sunrise: number): number {
  let m = minutes;
  while (m < sunrise) m += 1440;
  return m;
}

/**
 * The API sends only a start ("10:30:00") for these four periods. A "start-end" range is also read,
 * in case the API sends one later. With only a start, the end is worked out: Rahu Kalam, Yamagandam
 * and Gulika Kalam last 1/8 of sunrise to sunset; Abhijit is the 8th day muhurta when the API sends
 * the muhurtas, otherwise 1/15 of the daytime.
 */
function periodMinutes(
  type: string,
  time: string,
  clock: PlaceClock,
  sunrise: number,
  sunset: number | null,
  muhurtas: Muhurta[] | undefined,
): [number, number] | null {
  const parts = time.split('-');
  if (parts.length === 2) {
    const a = minutesFromClockText(parts[0], clock);
    const b = minutesFromClockText(parts[1], clock);
    if (a === null || b === null) return null;
    const start = onBarDay(a, sunrise);
    return [start, start + (b >= a ? b - a : b + 1440 - a)];
  }
  const a = minutesFromClockText(time, clock);
  if (a === null) return null;
  const start = onBarDay(a, sunrise);
  if (type === 'ABHIJIT_MUHURTA') {
    const m = muhurtas?.find(x => x.number === 8 && !x.is_night);
    const ms = m ? minutesFromIso(m.start, clock) : null;
    const me = m ? minutesFromIso(m.end, clock) : null;
    if (ms !== null && me !== null && me > ms) return [ms, me];
  }
  if (sunset === null) return null;
  let day = sunset - sunrise;
  if (day <= 0) day += 1440;
  return [start, start + day / (type === 'ABHIJIT_MUHURTA' ? 15 : 8)];
}

export const DayBar: React.FC<DayBarProps> = ({ data, settings, now, label = clockOnly }) => {
  const clock = buildClock(data);
  const format = settings?.time_format ?? '12';
  const sunrise = minutesFromClockText(data.sunrise_time ?? '', clock);
  if (sunrise === null) return null;
  const sunset = minutesFromClockText(data.sunset_time ?? '', clock);
  const barEnd = sunrise + 1440;
  const pct = (m: number) => Math.min(100, Math.max(0, ((m - sunrise) / 1440) * 100));
  const fmt = (m: number) => label(formatDayMinutes(m, format), m);

  const when = now ?? new Date();
  const nowMin = minutesFromNow(when.getTime(), clock);
  const isToday = nowMin !== null && nowMin >= 0 && nowMin < 1440;
  const nowOnBar = isToday && nowMin >= sunrise && nowMin < barEnd ? nowMin : null;

  const limbRows = LIMB_KINDS.map(kind => {
    const intervals = intervalsFor(data, kind, clock);
    const cur = currentIndex(intervals, isToday ? nowMin : null);
    const segments: Segment[] = intervals.map((i, idx) => ({
      label: i.name, number: i.number, start: Math.max(i.startMin, sunrise), end: Math.min(i.endMin, barEnd), isNow: idx === cur,
      content: limbContent(data, kind, i, idx === cur, when, format, label),
    })).filter(s => s.end > s.start);
    return { kind, title: kind[0].toUpperCase() + kind.slice(1), segments };
  }).filter(r => r.segments.length > 0);

  const periodRows = PERIODS.flatMap(p => {
    const ev = data.events?.find(e => e.event_type === p.type);
    const range = ev ? periodMinutes(p.type, ev.time, clock, sunrise, sunset, data.muhurtas) : null;
    if (!range) return [];
    // The API client marks Abhijit inauspicious on the day it is Durmuhurtam.
    const durmuhurtam = p.type === 'ABHIJIT_MUHURTA' && ev?.quality === 'inauspicious';
    return [{ ...p, range, ...(durmuhurtam && { label: 'Abhijit (Durmuhurtam)', border: 'border-dashed border-red-600 bg-red-100' }) }];
  });

  if (limbRows.length === 0 && periodRows.length === 0) return null;

  return (
    <section className="bg-white rounded-lg p-4 border border-gray-200" aria-label="Day bar">
      <h3 className="text-lg font-semibold text-gray-800 mb-3">The day, sunrise to next sunrise</h3>
      <div className="flex justify-between text-xs text-gray-600 mb-1">
        <span>Sunrise {fmt(sunrise)}</span>
        <span>Next sunrise</span>
      </div>
      <div className="relative space-y-2">
        {nowOnBar !== null && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-gray-900 z-10 pointer-events-none"
            style={{ left: `${pct(nowOnBar)}%` }}
          />
        )}
        {limbRows.map(row => (
          <div key={row.title}>
            <div className="text-xs font-semibold text-gray-700">{row.title}</div>
            <div className="relative h-7 bg-gray-100 rounded overflow-hidden border border-gray-300">
              {row.segments.map(seg => {
                const shared = {
                  'aria-label': `${row.title} ${seg.label}, ${fmt(seg.start)} to ${fmt(seg.end)}${seg.isNow ? ', current' : ''}`,
                  'aria-current': seg.isNow ? 'true' as const : undefined,
                  className: `absolute top-0 bottom-0 border-l-2 border-gray-700 px-1 text-[10px] leading-7 truncate ${seg.isNow ? 'bg-orange-200 font-bold ring-2 ring-inset ring-orange-700' : 'bg-white'}`,
                  style: { left: `${pct(seg.start)}%`, width: `${pct(seg.end) - pct(seg.start)}%` },
                };
                const text = (
                  <>
                    {seg.isNow ? '▶ ' : ''}
                    <LocalizedName kind={row.kind} name={seg.label} number={seg.number} locale={settings?.locale} />
                  </>
                );
                return seg.content ? (
                  <ExplainableName
                    key={seg.start}
                    label={seg.label}
                    content={seg.content}
                    {...shared}
                    className={`${shared.className} text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600`}
                  >
                    {text}
                  </ExplainableName>
                ) : (
                  <span key={seg.start} role="img" {...shared}>{text}</span>
                );
              })}
            </div>
            <ul className="text-xs text-gray-600 flex flex-wrap gap-x-3">
              {row.segments.slice(1).map(seg => (
                <li key={seg.start}>
                  {row.title} changes to{' '}
                  <ExplainableName label={seg.label} content={seg.content} className="inline-block min-h-6 leading-6 font-semibold">
                    <LocalizedName kind={row.kind} name={seg.label} number={seg.number} locale={settings?.locale} />
                  </ExplainableName>
                  {' '}at {fmt(seg.start)}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {periodRows.map(p => (
          <div key={p.type}>
            <div className="text-xs font-semibold text-gray-700">{p.label}</div>
            <div className="relative h-5 bg-gray-50 rounded overflow-hidden border border-gray-200">
              <span
                role="img"
                aria-label={`${p.label}, ${fmt(p.range[0])} to ${fmt(p.range[1])}`}
                className={`absolute top-0 bottom-0 border-2 px-1 text-[10px] leading-4 truncate ${p.border}`}
                style={{ left: `${pct(p.range[0])}%`, width: `${pct(p.range[1]) - pct(p.range[0])}%` }}
              >
                {p.label}
              </span>
            </div>
            <div className="text-xs text-gray-600">{fmt(p.range[0])} to {fmt(p.range[1])}</div>
          </div>
        ))}
      </div>
      {nowOnBar !== null && (
        <p className="mt-3 text-sm font-semibold text-gray-800" role="img" aria-label={`Current time ${fmt(nowOnBar)}`}>
          ▶ Now: {fmt(nowOnBar)} ({Math.round(pct(nowOnBar))}% of the way to next sunrise)
        </p>
      )}
    </section>
  );
};
