import React from 'react';
import { PanchangamData, Settings } from '../../types/panchangam';
import { Moon, Star, Sun, Zap, Calendar } from 'lucide-react';
import { buildClock, describeTime, minutesFromIso, minutesFromNow } from '../../utils/placeTime';
import { currentIndex, intervalsFor, LimbKind, type TimedInterval } from '../../utils/limbs';
import { lookupKarana, lookupNakshatra, lookupTithi, lookupVara, lookupYoga } from '../../utils/nameLookup';
import { limbContent, whyKaranaNow, whyNakshatraNow, whyTithiNow, whyVaraNow, whyYogaNow } from '../../utils/whyThisOne';
import { ExplainableName, type ExplanationContent } from './NameExplanationDialog';
import { LocalizedName } from '../common/LocalizedName';
import { clockOnly, type TimeLabel } from '../../utils/naazhikai';

/** A change line; `named` is the interval whose name it shows, between `before` and `after`. */
interface ChangeLine {
  before: string;
  named: TimedInterval | null;
  namedIsNow: boolean;
  after: string;
  isNow: boolean;
}

interface FiveAngasProps {
  data: PanchangamData;
  settings: Settings;
  /** Current moment; set by tests. Defaults to the real clock. */
  now?: Date;
  label?: TimeLabel;
}

export const FiveAngas: React.FC<FiveAngasProps> = ({ data, settings, now, label = clockOnly }) => {
  const clock = buildClock(data);
  const nowMin = minutesFromNow((now ?? new Date()).getTime(), clock);
  // Only "today" in the place's zone has a current moment (minutes inside 0..1440 of the selected date).
  const todayMin = nowMin !== null && nowMin >= 0 && nowMin < 1440 ? nowMin : null;
  const format = settings?.time_format ?? '12';

  const changesFor = (kind: LimbKind) => {
    const intervals = intervalsFor(data, kind, clock);
    const current = currentIndex(intervals, todayMin);
    const lines = intervals.flatMap((interval, i): ChangeLine[] => {
      const clockEnd = describeTime(interval.end, clock, format);
      if (!clockEnd) return [];
      const end = label(clockEnd, minutesFromIso(interval.end, clock));
      const isNow = i === current;
      const next = intervals[i + 1];
      if (next) {
        const before = isNow ? `Now, until ${end}. Then ` : `until ${end}, then `;
        return [{ before, named: next, namedIsNow: i + 1 === current, after: isNow ? '.' : '', isNow }];
      }
      const before = isNow ? 'Now, ' : '';
      const after = isNow ? '.' : '';
      return intervals.length > 1
        ? [{ before, named: interval, namedIsNow: isNow, after: ` until ${end}${after}`, isNow }]
        : [{ before: `${isNow ? 'Now, u' : 'u'}ntil ${end}${after}`, named: null, namedIsNow: false, after: '', isNow }];
    });
    const now = current >= 0 ? intervals[current] : null;
    return { lines, now };
  };

  // Prefer direct API fields, then fall back to event data.
  const varaEvent = data.events?.find(event => event.event_type === 'VARA');
  const weekday = data.vara || varaEvent?.name?.replace('Vara: ', '') || 'Not available';
  const ruler = data.vara ? data.planetary_ruler : '';
  const varaName = ruler ? `${weekday} (${ruler})` : weekday;
  const locale = settings?.locale;

  const when = now ?? new Date();
  const explanationFor = (name: string): ExplanationContent | null => {
    if (name === 'Tithi') {
      const match = lookupTithi(data.tithi);
      return match ? { entry: match.entry, why: whyTithiNow(data, when)?.text ?? null } : null;
    }
    if (name === 'Nakshatra') {
      const entry = lookupNakshatra(data.nakshatra);
      return entry ? { entry, why: whyNakshatraNow(data, when)?.text ?? null } : null;
    }
    if (name === 'Yoga') {
      const entry = lookupYoga(data.yoga);
      return entry ? { entry, why: whyYogaNow(data, when)?.text ?? null } : null;
    }
    if (name === 'Karana') {
      const entry = lookupKarana(data.karana);
      return entry ? { entry, why: whyKaranaNow(data, when)?.text ?? null } : null;
    }
    if (name === 'Vara') {
      const match = lookupVara(data.vara);
      return match ? { entry: match.entry, why: whyVaraNow(data, when)?.text ?? null } : null;
    }
    return null;
  };

  const angas = [
    {
      kind: 'tithi' as LimbKind,
      name: 'Tithi',
      value: data.tithi || 'Loading...',
      icon: Moon,
      color: 'blue',
      description: 'Lunar day phase'
    },
    {
      kind: 'nakshatra' as LimbKind,
      name: 'Nakshatra',
      value: data.nakshatra || 'Loading...',
      icon: Star,
      color: 'purple',
      description: 'Lunar mansion'
    },
    {
      kind: 'yoga' as LimbKind,
      name: 'Yoga',
      value: data.yoga || 'Loading...',
      icon: Sun,
      color: 'yellow',
      description: 'Sun-Moon combination'
    },
    {
      kind: 'karana' as LimbKind,
      name: 'Karana',
      value: data.karana || 'Loading...',
      icon: Zap,
      color: 'green',
      description: 'Half-tithi period'
    },
    {
      kind: undefined as LimbKind | undefined,
      name: 'Vara',
      value: varaName,
      icon: Calendar,
      color: 'red',
      description: 'Weekday and ruler'
    }
  ];

  const getColorClasses = (color: string) => {
    const colors = {
      blue: 'bg-blue-50 text-blue-800 border-blue-200',
      purple: 'bg-purple-50 text-purple-800 border-purple-200',
      yellow: 'bg-yellow-50 text-yellow-800 border-yellow-200',
      green: 'bg-green-50 text-green-800 border-green-200',
      red: 'bg-red-50 text-red-800 border-red-200'
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  const getIconColorClasses = (color: string) => {
    const colors = {
      blue: 'text-blue-600',
      purple: 'text-purple-600',
      yellow: 'text-yellow-600',
      green: 'text-green-600',
      red: 'text-red-600'
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  return (
    <div className="bg-gradient-to-br from-orange-50 to-yellow-50 rounded-lg p-4 border border-orange-200">
      <h3 className="text-lg font-semibold text-orange-800 mb-4 flex items-center">
        The Five Angas (पञ्चाङ्ग)
      </h3>
      <div className="space-y-3">
        {angas.map((anga) => {
          const Icon = anga.icon;
          const changes = anga.kind ? changesFor(anga.kind) : { lines: [], now: null };
          return (
            <div
              key={anga.name}
              className={`p-3 rounded-lg border ${getColorClasses(anga.color)} transition-all hover:shadow-md`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center space-x-3">
                  <Icon className={`w-5 h-5 ${getIconColorClasses(anga.color)}`} />
                  <div>
                    <div className="font-semibold">{anga.name}</div>
                    <div className="text-xs opacity-75">{anga.description}</div>
                  </div>
                </div>
                <div className="text-right min-w-0 break-words">
                  <div className="font-bold">
                    <ExplainableName label={anga.value} content={explanationFor(anga.name)}>
                      {anga.kind ? (
                        <LocalizedName kind={anga.kind} name={anga.value} locale={locale} />
                      ) : (
                        <>
                          <LocalizedName kind="vara" name={weekday} locale={locale} />
                          {ruler && <> (<LocalizedName kind="graha" name={ruler} locale={locale} />)</>}
                        </>
                      )}
                    </ExplainableName>
                  </div>
                  {changes.now && anga.kind && (
                    <div className="text-xs font-semibold">
                      Now:{' '}
                      <ExplainableName
                        label={changes.now.name}
                        content={limbContent(data, anga.kind, changes.now, true, when, format, label)}
                        className="inline-block min-h-6 leading-6 font-bold text-right break-words"
                      >
                        <LocalizedName kind={anga.kind} name={changes.now.name} number={changes.now.number} locale={locale} />
                      </ExplainableName>
                    </div>
                  )}
                  {changes.lines.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-sm" aria-label={`${anga.name} changes`}>
                      {changes.lines.map((line, i) => (
                        <li
                          key={i}
                          aria-current={line.isNow ? 'true' : undefined}
                          className={line.isNow ? 'font-semibold underline decoration-2' : ''}
                        >
                          {line.isNow ? '▶ ' : ''}{line.before}
                          {line.named && anga.kind && (
                            <ExplainableName
                              label={line.named.name}
                              content={limbContent(data, anga.kind, line.named, line.namedIsNow, when, format, label)}
                            >
                              <LocalizedName kind={anga.kind} name={line.named.name} number={line.named.number} locale={locale} />
                            </ExplainableName>
                          )}
                          {line.after}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
