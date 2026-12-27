import React from 'react';
import { Event, Settings } from '../../types/panchangam';
import { formatTime } from '../../utils/dateHelpers';
import { clockMinutes, clockOnly, type TimeLabel } from '../../utils/naazhikai';
import { customLabel } from '../../utils/customLabel';
import { AlertTriangle, CheckCircle, Clock } from 'lucide-react';

interface TraditionalPeriodsProps {
  events: Event[];
  settings: Settings;
  label?: TimeLabel;
}

export const TraditionalPeriods: React.FC<TraditionalPeriodsProps> = ({ events, settings, label = clockOnly }) => {
  // Filter traditional period events
  const traditionalEvents = events.filter(event => 
    ['RAHU_KALAM', 'YAMAGANDAM', 'GULIKA_KALAM', 'ABHIJIT_MUHURTA'].includes(event.event_type)
  );

  if (traditionalEvents.length === 0) {
    return null;
  }

  // The API client marks Abhijit inauspicious on the day it is Durmuhurtam.
  const isDurmuhurtam = (event: Event) =>
    event.event_type === 'ABHIJIT_MUHURTA' && event.quality === 'inauspicious';

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'ABHIJIT_MUHURTA':
        return 'bg-green-50 border-green-200 text-green-800';
      case 'RAHU_KALAM':
        return 'bg-red-50 border-red-200 text-red-800';
      case 'YAMAGANDAM':
        return 'bg-orange-50 border-orange-200 text-orange-800';
      case 'GULIKA_KALAM':
        return 'bg-yellow-50 border-yellow-200 text-yellow-800';
      default:
        return 'bg-gray-50 border-gray-200 text-gray-800';
    }
  };

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'ABHIJIT_MUHURTA':
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'RAHU_KALAM':
      case 'YAMAGANDAM':
      case 'GULIKA_KALAM':
        return <AlertTriangle className="w-4 h-4 text-red-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  const getEventTitle = (eventType: string) => {
    const titles = {
      RAHU_KALAM: 'Rahu Kalam',
      YAMAGANDAM: 'Yamagandam',
      GULIKA_KALAM: 'Gulika Kalam',
      ABHIJIT_MUHURTA: 'Abhijit Muhurta'
    };
    return titles[eventType as keyof typeof titles] || eventType;
  };

  const getEventExplanation = (eventType: string) => {
    const eighth = 'One of eight equal parts of the daylight. Which part depends on the weekday. By custom, many people do not begin new things in it.';
    const explanations = {
      RAHU_KALAM: eighth,
      YAMAGANDAM: eighth,
      GULIKA_KALAM: eighth,
      ABHIJIT_MUHURTA: 'The middle one of 15 equal parts of the daylight, around solar noon. By custom, many people see it as a good time.'
    };
    return explanations[eventType as keyof typeof explanations] || '';
  };

  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200">
      <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
        <Clock className="w-5 h-5 mr-2 text-indigo-600" />
        Traditional Time Periods
      </h3>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {traditionalEvents.map((event, index) => (
          <div 
            key={index} 
            className={`p-3 rounded-lg border ${getEventColor(isDurmuhurtam(event) ? 'RAHU_KALAM' : event.event_type)}`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center">
                {getEventIcon(isDurmuhurtam(event) ? 'RAHU_KALAM' : event.event_type)}
                <h4 className="font-semibold ml-2">
                  {getEventTitle(event.event_type)}
                </h4>
              </div>
              <span className="font-mono text-sm">
                {label(formatTime(event.time, settings.time_format), clockMinutes(event.time))}
              </span>
            </div>
            
            <p className="text-sm opacity-90">
              {isDurmuhurtam(event)
                ? 'The middle one of 15 equal parts of the daylight. On this weekday it is Durmuhurtam: by custom, many people do not begin new things in it.'
                : getEventExplanation(event.event_type)}
            </p>
            
            <div className="mt-2">
              <span className={`
                inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                ${event.quality === 'auspicious' ? 'bg-green-100 text-green-700' :
                  event.quality === 'inauspicious' ? 'bg-red-100 text-red-700' :
                  'bg-gray-100 text-gray-700'}
              `}>
                {customLabel(event.quality)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};