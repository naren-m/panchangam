import React from 'react';
import { PanchangamData, Settings } from '../../types/panchangam';
import { formatTime, sunsetDayNote } from '../../utils/dateHelpers';
import { getMoonPhase } from '../../utils/moonPhase';
import { clockMinutes, clockOnly, type TimeLabel } from '../../utils/naazhikai';
import { Moon, Star, Sunrise } from 'lucide-react';

interface LunarTimingsProps {
  data: PanchangamData;
  settings: Settings;
  label?: TimeLabel;
}

export const LunarTimings: React.FC<LunarTimingsProps> = ({ data, settings, label = clockOnly }) => {
  const moonPhaseDetails = getMoonPhase(data);

  return (
    <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-lg p-4 border border-indigo-200">
      <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
        <Moon className="w-5 h-5 mr-2 text-indigo-600" />
        Lunar & Solar Timings
      </h3>
      
      <div className="grid grid-cols-2 gap-4">
        {/* Solar Timings */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 flex items-center text-sm">
            <Sunrise className="w-4 h-4 mr-1 text-yellow-500" />
            Solar Events
          </h4>
          
          <div className="space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-x-2 text-sm">
              <span className="text-gray-600">Sunrise</span>
              <span className="font-mono text-gray-800">
                {label(formatTime(data.sunrise_time, settings.time_format), clockMinutes(data.sunrise_time))}
              </span>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-x-2 text-sm">
              <span className="text-gray-600">Sunset</span>
              <span className="font-mono text-gray-800">
                {label(
                  formatTime(data.sunset_time, settings.time_format) + sunsetDayNote(data.sunrise_time, data.sunset_time),
                  clockMinutes(data.sunset_time),
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Lunar Timings */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 flex items-center text-sm">
            <Moon className="w-4 h-4 mr-1 text-blue-400" />
            Lunar Events
          </h4>
          
          <div className="space-y-2">
            {data.moonrise_time && (
              <div className="flex flex-wrap justify-between items-center gap-x-2 text-sm">
                <span className="text-gray-600">Moonrise</span>
                <span className="font-mono text-gray-800">
                  {label(formatTime(data.moonrise_time, settings.time_format), clockMinutes(data.moonrise_time))}
                </span>
              </div>
            )}
            {data.moonset_time && (
              <div className="flex flex-wrap justify-between items-center gap-x-2 text-sm">
                <span className="text-gray-600">Moonset</span>
                <span className="font-mono text-gray-800">
                  {label(formatTime(data.moonset_time, settings.time_format), clockMinutes(data.moonset_time))}
                </span>
              </div>
            )}
            {!data.moonrise_time && !data.moonset_time && (
              <div className="text-sm text-gray-500 italic">
                Lunar times not available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Moon Phase Information */}
      {moonPhaseDetails && (
        <div className="mt-4 pt-4 border-t border-indigo-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <Star className="w-4 h-4 mr-2 text-purple-500" />
              <span className="font-medium text-gray-700">{moonPhaseDetails.phaseName}</span>
            </div>
            {moonPhaseDetails.illumination !== null && (
              <div className="flex items-center">
                <div className="w-16 bg-gray-200 rounded-full h-2 mr-2">
                  <div 
                    className="bg-purple-500 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${moonPhaseDetails.illumination}%` }}
                  ></div>
                </div>
                <span className="text-sm text-gray-600 font-mono">
                  {moonPhaseDetails.illumination.toFixed(1)}%
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
