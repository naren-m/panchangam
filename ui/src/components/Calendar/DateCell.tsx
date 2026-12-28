import React from 'react';
import { PanchangamData, Settings } from '../../types/panchangam';
import { formatTime, isToday, sunsetDayNote } from '../../utils/dateHelpers';
import { getMoonPhase } from '../../utils/moonPhase';
import { MoonShape } from './MoonShape';
import { LocalizedName } from '../common/LocalizedName';
import { Sunrise, Sunset, Star, Moon, Cake } from 'lucide-react';

interface DateCellProps {
  date: Date;
  data?: PanchangamData;
  isCurrentMonth: boolean;
  settings: Settings;
  onClick: () => void;
  birthdayNames?: string[];
}

// The plain lunar days that every month has. Anything else is a named festival.
const PLAIN_LUNAR_DAY =
  /Ekadashi$|^((Adhika )?(Chaitra|Vaishakha|Jyeshtha|Ashadha|Shravana|Bhadrapada|Ashwin|Kartik|Margashirsha|Pausha|Magha|Phalguna) )?(Purnima|Amavasya|Chaturthi|Navami)$/;

export const DateCell: React.FC<DateCellProps> = ({
  date,
  data,
  isCurrentMonth,
  settings,
  onClick,
  birthdayNames
}) => {
  const today = isToday(date);
  const hasFestival = data?.festivals && data.festivals.length > 0;
  // The cell has room for one name: a named festival beats a plain lunar day.
  const headline = data?.festivals?.find(f => !PLAIN_LUNAR_DAY.test(f)) ?? data?.festivals?.[0];

  const moonPhase = data && isCurrentMonth ? getMoonPhase(data) : null;

  // Phones show only marks, so the label carries the names.
  const tithiName = data?.tithi?.split(' - ')[0].replace(/ \(\d+\)$/, '');
  const label = [
    date.toLocaleDateString(settings.locale === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }),
    tithiName,
    hasFestival && `festival: ${data.festivals!.join(', ')}`,
    birthdayNames && `Indian birthday: ${birthdayNames.join(', ')}`
  ].filter(Boolean).join(', ');

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onClick();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`
        relative min-h-[120px] md:min-h-[140px] p-1 md:p-2 border-r border-b border-orange-100 cursor-pointer
        transition-all duration-200 hover:bg-orange-50 hover:shadow-md
        ${!isCurrentMonth ? 'bg-gray-50 text-gray-400' : 'bg-cream-50'}
        ${today ? 'bg-gradient-to-br from-orange-100 to-yellow-100 border-2 border-orange-400' : ''}
      `}
      onClick={onClick}
    >
      {/* Date number */}
      <div className="flex items-center justify-between mb-1">
        <span className={`
          text-lg font-bold
          ${today ? 'text-orange-600' : isCurrentMonth ? 'text-gray-800' : 'text-gray-400'}
        `}>
          {date.getDate()}
        </span>
        {hasFestival && (
          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
        )}
      </div>

      {/* Phone marks: the names and times are in the day view. */}
      <div className="flex flex-col items-center gap-1 md:hidden">
        {moonPhase && <MoonShape {...moonPhase} />}
        {birthdayNames && (
          <Cake className="w-4 h-4 text-pink-600" data-testid="birthday-mark" />
        )}
      </div>

      {birthdayNames && (
        <div
          className="hidden md:block mb-1 truncate rounded bg-pink-100 px-1 text-[10px] font-medium text-pink-800"
          title={`Indian birthday: ${birthdayNames.join(', ')}`}
          aria-label={`Indian birthday: ${birthdayNames.join(', ')}`}
        >
          🎂 {birthdayNames.join(', ')}
        </div>
      )}

      {/* Panchangam data */}
      {data && isCurrentMonth && (
        <div className="hidden md:block space-y-1 text-xs">
          {/* Tithi */}
          <div className="flex items-center space-x-1">
            <Moon className="w-3 h-3 text-blue-600" />
            <div className="flex flex-col min-w-0">
              <span className="text-blue-700 font-medium truncate" title={data.tithi || 'Loading...'}>
                {data.tithi ? (
                  <LocalizedName
                    kind="tithi"
                    name={data.tithi}
                    locale={settings.locale}
                    fallback={data.tithi.includes(' - ') ? data.tithi.split(' - ')[0] : data.tithi.split(' ')[0]}
                  />
                ) : (
                  'Loading...'
                )}
              </span>
              {data.tithi_start_time && (
                <span className="text-blue-500 text-[10px]" title="Tithi start time">
                  {formatTime(data.tithi_start_time, settings.time_format)}
                </span>
              )}
            </div>
          </div>

          {/* Nakshatra */}
          <div className="flex items-center space-x-1">
            <Star className="w-3 h-3 text-purple-600" />
            <span className="text-purple-700 truncate">
              <LocalizedName kind="nakshatra" name={data.nakshatra} locale={settings.locale} />
            </span>
          </div>

          {/* Sun times */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-1">
              <Sunrise className="w-3 h-3 text-yellow-600" />
              <span className="text-yellow-700">
                {formatTime(data.sunrise_time, settings.time_format)}
              </span>
            </div>
            <div className="flex items-center space-x-1">
              <Sunset className="w-3 h-3 text-orange-600" />
              <span className="text-orange-700">
                {formatTime(data.sunset_time, settings.time_format)}
                {sunsetDayNote(data.sunrise_time, data.sunset_time) && <abbr title="next day" className="no-underline"> +1</abbr>}
              </span>
            </div>
          </div>

          {/* Festival indicator */}
          {hasFestival && (
            <div className="text-xs text-red-600 font-medium truncate">
              {headline}
            </div>
          )}

          {/* Auspicious time indicator */}
          {data.events.some(e => e.quality === 'auspicious') && (
            <div className="absolute bottom-1 right-1">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            </div>
          )}
        </div>
      )}

      {/* Loading state */}
      {!data && isCurrentMonth && (
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500"></div>
        </div>
      )}
    </div>
  );
};