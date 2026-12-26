import React from 'react';
import { PanchangamData, Settings } from '../../types/panchangam';
import {
  buildClock, formatDayMinutes, minutesFromClockText, minutesFromNow, PlaceClock,
} from '../../utils/placeTime';
import { currentIndex, intervalsFor, LIMB_KINDS } from '../../utils/limbs';

interface DayBarProps {
  data: PanchangamData;
  settings: Settings;
  now?: Date;
}

interface Segment {
  label: string;
  start: number;
  end: number;
  isNow?: boolean;
}

const PERIODS = [
  { type: 'RAHU_KALAM', label: 'Rahu Kalam', border: 'border-dashed border-red-600 bg-red-100' },
  { type: 'YAMAGANDAM', label: 'Yamagandam', border: 'border-dotted border-orange-600 bg-orange-100' },
  { type: 'GULIKA_KALAM', label: 'Gulika Kalam', border: 'border-double border-yellow-700 bg-yellow-100' },
  { type: 'ABHIJIT_MUHURTA', label: 'Abhijit', border: 'border-solid border-green-700 bg-green-100' },
];

function periodMinutes(time: string, clock: PlaceClock, sunrise: number): [number, number] | null {
  const parts = time.split('-');
  if (parts.length !== 2) return null;
  const a = minutesFromClockText(parts[0], clock);
  let b = minutesFromClockText(parts[1], clock);
  if (a === null || b === null) return null;
  let start = a;
  // Wall-clock periods carry no date: place them on the bar's day starting at sunrise.
  while (start < sunrise) start += 1440;
  if (b < a) b += 1440;
  return [start, start + (b - a)];
}

export const DayBar: React.FC<DayBarProps> = ({ data, settings, now }) => {
  const clock = buildClock(data);
  const format = settings?.time_format ?? '12';
  const sunrise = minutesFromClockText(data.sunrise_time ?? '', clock);
  if (sunrise === null) return null;
  const barEnd = sunrise + 1440;
  const pct = (m: number) => Math.min(100, Math.max(0, ((m - sunrise) / 1440) * 100));
  const fmt = (m: number) => formatDayMinutes(m, format);

  const nowMin = minutesFromNow((now ?? new Date()).getTime(), clock);
  const isToday = nowMin !== null && nowMin >= 0 && nowMin < 1440;
  const nowOnBar = isToday && nowMin >= sunrise && nowMin < barEnd ? nowMin : null;

  const limbRows = LIMB_KINDS.map(kind => {
    const intervals = intervalsFor(data, kind, clock);
    const cur = currentIndex(intervals, isToday ? nowMin : null);
    const segments: Segment[] = intervals.map((i, idx) => ({
      label: i.name, start: Math.max(i.startMin, sunrise), end: Math.min(i.endMin, barEnd), isNow: idx === cur,
    })).filter(s => s.end > s.start);
    return { title: kind[0].toUpperCase() + kind.slice(1), segments };
  }).filter(r => r.segments.length > 0);

  const periodRows = PERIODS.flatMap(p => {
    const ev = data.events?.find(e => e.event_type === p.type);
    const range = ev ? periodMinutes(ev.time, clock, sunrise) : null;
    return range ? [{ ...p, range }] : [];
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
              {row.segments.map(seg => (
                <span
                  key={seg.start}
                  role="img"
                  aria-label={`${row.title} ${seg.label}, ${fmt(seg.start)} to ${fmt(seg.end)}${seg.isNow ? ', current' : ''}`}
                  aria-current={seg.isNow ? 'true' : undefined}
                  className={`absolute top-0 bottom-0 border-l-2 border-gray-700 px-1 text-[10px] leading-7 truncate ${seg.isNow ? 'bg-orange-200 font-bold ring-2 ring-inset ring-orange-700' : 'bg-white'}`}
                  style={{ left: `${pct(seg.start)}%`, width: `${pct(seg.end) - pct(seg.start)}%` }}
                >
                  {seg.isNow ? '▶ ' : ''}{seg.label}
                </span>
              ))}
            </div>
            <ul className="text-xs text-gray-600 flex flex-wrap gap-x-3">
              {row.segments.slice(1).map(seg => (
                <li key={seg.start}>{row.title} changes to {seg.label} at {fmt(seg.start)}</li>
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
