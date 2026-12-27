import React from 'react';
import { X, Calendar, MapPin, Clock } from 'lucide-react';
import { PanchangamData, Settings } from '../../types/panchangam';
import { FiveAngas } from './FiveAngas';
import { DayBar } from './DayBar';
import { LunarMonthLine } from './LunarMonthLine';
import { MuhurtaTimeline } from './MuhurtaTimeline';
import { EventsList } from './EventsList';
import { LunarTimings } from './LunarTimings';
import { TraditionalPeriods } from './TraditionalPeriods';
import { NotCheckedNote } from '../common/NotCheckedNote';
import { ErrorMessage } from '../common/Error/ErrorMessage';
import { SkeletonDayDetail } from '../common/Loading/SkeletonDayDetail';
import { naazhikaiLabel } from '../../utils/naazhikai';

interface DayDetailModalProps {
  date: Date;
  data: PanchangamData | null;
  settings: Settings;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClose: () => void;
}

export const DayDetailModal: React.FC<DayDetailModalProps> = ({
  date,
  data,
  settings,
  isLoading = false,
  error = null,
  onRetry,
  onClose
}) => {

  const formatDate = (date: Date) => {
    return date.toLocaleDateString(settings.locale === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Festivals are shown at the top, so no list below repeats them or gives them a time.
  const events = data?.events.filter(e => e.event_type !== 'FESTIVAL') ?? [];
  const festivalInfo = new Map(data?.festival_info?.map(f => [f.name, f]));
  const label = settings.naazhikai ? naazhikaiLabel(data?.sunrise_time) : undefined;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold mb-2">{formatDate(date)}</h2>
              <div className="flex items-center space-x-4 text-orange-100">
                <div className="flex items-center space-x-1">
                  <MapPin className="w-4 h-4" />
                  <span>{settings.location.name}</span>
                </div>
                <div className="flex items-center space-x-1">
                  <Clock className="w-4 h-4" />
                  <span>{settings.calculation_method}</span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-orange-600 rounded-full transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
          {/* Loading State */}
          {isLoading && (
            <SkeletonDayDetail />
          )}

          {/* Error State */}
          {error && (
            <ErrorMessage
              title="Failed to Load Day Details"
              message={error}
              type="error"
              onRetry={onRetry}
            />
          )}

          {/* Content when data is available */}
          {!isLoading && !error && data && (
            <div className="space-y-6">
              {/* Festivals */}
              {data.festivals && data.festivals.length > 0 && (
                <div className="bg-red-50 rounded-lg p-4 break-words">
                  <h3 className="text-lg font-semibold text-red-800 mb-3">
                    Festivals & Observances
                  </h3>
                  <div className="space-y-3">
                    {data.festivals.map((festival, index) => {
                      const info = festivalInfo.get(festival);
                      return (
                        <div key={index}>
                          <h4 className="text-red-800 font-semibold">{festival}</h4>
                          {info && (
                            <>
                              <p className="text-sm text-gray-800">{info.what}</p>
                              <p className="text-sm text-gray-800">{info.how}</p>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-sm text-red-700">
                    Families and regions can keep a different day.
                  </p>
                  {festivalInfo.size > 0 && <NotCheckedNote />}
                </div>
              )}

              {data.lunar_month && (
                <LunarMonthLine
                  month={data.lunar_month}
                  regional={data.regional_month}
                  system={settings.calendar_system === 'purnimanta' ? 'purnimanta' : 'amanta'}
                />
              )}

              {/* Five Angas */}
              <FiveAngas label={label} data={data} settings={settings} />

              {/* Day bar: when each limb changes */}
              <DayBar label={label} data={data} settings={settings} />

              {/* Enhanced Lunar & Solar Timings */}
              <LunarTimings label={label} data={data} settings={settings} />

              {/* Traditional Time Periods */}
              <TraditionalPeriods label={label} events={events} settings={settings} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left Column */}
                <div className="space-y-6 min-w-0">
                  {/* Muhurta Timeline */}
                  <MuhurtaTimeline label={label} events={events} settings={settings} muhurtas={data.muhurtas} date={data.date} timezone={data.timezone} />
                </div>

                {/* Right Column */}
                <div className="space-y-6 min-w-0">
                  {/* Events List */}
                  <EventsList label={label} events={events} settings={settings} hasLimbIntervals={!!data.limb_intervals?.length} />
                </div>
              </div>
            </div>
          )}

          {/* No data state */}
          {!isLoading && !error && !data && (
            <div className="text-center py-12">
              <div className="text-gray-500 mb-4">
                <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
                <h3 className="text-lg font-medium">No data available</h3>
                <p className="text-sm">Panchangam data for this date is not available.</p>
              </div>
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="mt-4 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors"
                >
                  Try Again
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-6 py-4 border-t">
          <div className="flex items-center justify-between text-sm text-gray-600">
            <div>
              Calculated using {settings.calculation_method} method
            </div>
            <div className="flex items-center space-x-4">
              <button className="text-orange-600 hover:text-orange-700 font-medium">
                Share
              </button>
              <button className="text-orange-600 hover:text-orange-700 font-medium">
                Export
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
