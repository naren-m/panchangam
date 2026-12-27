import React from 'react';
import { Clock } from 'lucide-react';
import { Event, Muhurta, Settings } from '../../types/panchangam';
import { clockOnly, eventTimeLabel, type TimeLabel } from '../../utils/naazhikai';
import { customLabel } from '../../utils/customLabel';
import { describeTime, minutesFromIso, formatDayMinutes, offsetMinutesOf } from '../../utils/placeTime';
import { MUHURTA_QUALITY, DURMUHURTAM_SOURCE, durmuhurtamNumbers } from '../../data/muhurtaQuality';

interface MuhurtaTimelineProps {
  events: Event[];
  settings: Settings;
  /** The 30 muhurtas from the API, when present. */
  muhurtas?: Muhurta[];
  /** Selected date, YYYY-MM-DD, and the place's IANA zone, for reading muhurta times. */
  date?: string;
  timezone?: string;
  label?: TimeLabel;
}

export const MuhurtaTimeline: React.FC<MuhurtaTimelineProps> = ({ events, settings, muhurtas, date, timezone, label = clockOnly }) => {
  const [open, setOpen] = React.useState(false);
  const format = settings?.time_format ?? '12';
  const clock = {
    timeZone: timezone || undefined,
    offsetMinutes: offsetMinutesOf(muhurtas?.[0]?.start),
    baseDate: date ?? muhurtas?.[0]?.start?.slice(0, 10) ?? '',
  };
  const range = (m: Muhurta) => {
    const a = describeTime(m.start, clock, format);
    const bMin = minutesFromIso(m.end, clock);
    if (!a || bMin === null) return null;
    return `${label(a, minutesFromIso(m.start, clock))} to ${label(formatDayMinutes(bMin, format), bMin)}`;
  };
  const hasMuhurtas = !!muhurtas && muhurtas.length > 0;
  const durNumbers = durmuhurtamNumbers(clock.baseDate);
  const durmuhurtams = muhurtas?.filter(m => durNumbers.includes(m.number)) ?? [];

  const getQualityColor = (quality: string) => {
    switch (quality) {
      case 'auspicious':
        return 'bg-green-500';
      case 'inauspicious':
        return 'bg-red-500';
      default:
        return 'bg-yellow-500';
    }
  };

  const getQualityBgColor = (quality: string) => {
    switch (quality) {
      case 'auspicious':
        return 'bg-green-50 border-green-200';
      case 'inauspicious':
        return 'bg-red-50 border-red-200';
      default:
        return 'bg-yellow-50 border-yellow-200';
    }
  };

  const sortedEvents = [...events].sort((a, b) => {
    const timeA = a.time.split('-')[0];
    const timeB = b.time.split('-')[0];
    return timeA.localeCompare(timeB);
  });

  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200">
      <h3 className="text-lg font-semibold text-gray-800 mb-2 flex items-center">
        <Clock className="mr-2 h-5 w-5" aria-hidden="true" />
        Muhurta Timeline
      </h3>
      {durmuhurtams.length > 0 && (
        <section aria-label="Durmuhurtam" className="mb-3 p-3 rounded border border-red-300 bg-red-50 text-sm text-red-900">
          <h4 className="font-semibold">Warning: Durmuhurtam on this day</h4>
          <ul>
            {durmuhurtams.map(m => (
              <li key={m.number}>Muhurta {m.number}, {m.name}: {range(m) ?? ''}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs">By custom, many people do not begin new things in it. Source: {DURMUHURTAM_SOURCE}.</p>
        </section>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="muhurta-list"
        onClick={() => setOpen(o => !o)}
        className="px-3 py-1 mb-3 rounded border border-gray-400 text-sm font-medium text-gray-800"
      >
        {open ? 'Hide the 30 muhurtas' : 'Show the 30 muhurtas'}
      </button>
      {open && hasMuhurtas && (
        <ol id="muhurta-list" className="space-y-2">
          {muhurtas!.map(m => {
            // Durmuhurtam on this weekday outweighs the muhurta's general quality.
            const mark = durNumbers.includes(m.number)
              ? { quality: 'bad', source: DURMUHURTAM_SOURCE }
              : MUHURTA_QUALITY[m.number];
            return (
              <li key={m.number} className="p-2 rounded border border-gray-200 text-sm break-words">
                <span className="font-semibold">{m.number}. {m.name}</span>{' '}
                <span className="text-gray-600">({m.is_night ? 'night' : 'day'})</span>
                <div className="text-gray-700">{range(m) ?? ''}</div>
                {mark && (
                  <div className={mark.quality === 'good' ? 'text-green-800' : 'text-red-800'}>
                    <span className="font-semibold">{mark.quality === 'good' ? 'Good' : 'Bad'}</span>
                    <span className="text-xs"> (source: {mark.source})</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {open && !hasMuhurtas && (
      <div id="muhurta-list" className="space-y-3">
        {sortedEvents.map((event, index) => (
          <div
            key={index}
            className={`p-3 rounded-lg border ${getQualityBgColor(event.quality)} transition-all hover:shadow-sm`}
          >
            <div className="flex items-center space-x-3">
              <div className={`w-3 h-3 rounded-full ${getQualityColor(event.quality)}`}></div>
              <div className="flex-1">
                <div className="font-semibold text-gray-800">{event.name}</div>
                <div className="text-sm text-gray-600">
                  {eventTimeLabel(event.time, settings.time_format, label)}
                </div>
              </div>
              <div className={`
                px-2 py-1 rounded-full text-xs font-medium
                ${event.quality === 'auspicious' ? 'bg-green-100 text-green-800' :
                  event.quality === 'inauspicious' ? 'bg-red-100 text-red-800' :
                  'bg-yellow-100 text-yellow-800'}
              `}>
                {customLabel(event.quality)}
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
};
