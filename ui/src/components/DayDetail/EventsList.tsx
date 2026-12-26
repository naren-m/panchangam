import React from 'react';
import { Event, Settings } from '../../types/panchangam';
import { formatTimeRange } from '../../utils/dateHelpers';
import { Clock, AlertTriangle, CheckCircle, Info, Moon, Star, Sunrise, Sunset, Calendar } from 'lucide-react';

interface EventsListProps {
  events: Event[];
  settings: Settings;
  /** When true, the limbs and day bar show tithi, nakshatra, yoga and karana, so the list leaves them out. */
  hasLimbIntervals?: boolean;
}

const LIMB_EVENT_TYPES = new Set(['TITHI', 'TITHI_START', 'TITHI_END', 'NAKSHATRA', 'YOGA', 'KARANA']);
const UNTIMED_EVENT_TYPES = new Set(['RAASI', 'MOON_PHASE']);
/** TraditionalPeriods shows and explains these, so the list leaves them out. */
const PERIOD_EVENT_TYPES = new Set(['RAHU_KALAM', 'YAMAGANDAM', 'GULIKA_KALAM', 'ABHIJIT_MUHURTA']);

export const EventsList: React.FC<EventsListProps> = ({ events, settings, hasLimbIntervals = false }) => {
  const shown = events.filter(e =>
    !PERIOD_EVENT_TYPES.has(e.event_type) && !(hasLimbIntervals && LIMB_EVENT_TYPES.has(e.event_type))
  );
  const getEventIcon = (eventType: string, quality: string) => {
    // Specific icons for different event types
    switch (eventType) {
      case 'SUNRISE':
        return <Sunrise className="w-4 h-4 text-yellow-500" />;
      case 'SUNSET':
        return <Sunset className="w-4 h-4 text-orange-500" />;
      case 'MOONRISE':
      case 'MOONSET':
        return <Moon className="w-4 h-4 text-blue-400" />;
      case 'MOON_PHASE':
        return <Star className="w-4 h-4 text-purple-400" />;
      case 'BRAHMA_MUHURTA':
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'FESTIVAL':
        return <Calendar className="w-4 h-4 text-purple-600" />;
      default:
        // Fall back to quality-based icons
        switch (quality) {
          case 'auspicious':
            return <CheckCircle className="w-4 h-4 text-green-600" />;
          case 'inauspicious':
            return <AlertTriangle className="w-4 h-4 text-red-600" />;
          default:
            return <Info className="w-4 h-4 text-blue-600" />;
        }
    }
  };

  const getEventDescription = (eventType: string) => {
    const descriptions = {
      // Solar events
      SUNRISE: 'The Sun comes up over the horizon. The panchangam day starts here.',
      SUNSET: 'The Sun goes down below the horizon. Daylight ends here.',
      
      // Lunar events
      MOONRISE: 'The Moon comes up over the horizon.',
      MOONSET: 'The Moon goes down below the horizon.',
      MOON_PHASE: 'How much of the Moon we see lit.',
      
      BRAHMA_MUHURTA: 'A named period before sunrise.',
      
      // Panchangam elements
      TITHI: 'Lunar day: the time the Moon takes to gain 12° on the Sun.',
      NAKSHATRA: 'Lunar mansion: one of 27 equal parts of the circle of the sky.',
      YOGA: 'One of 27 parts, found by adding the positions of the Sun and the Moon.',
      KARANA: 'Half of a tithi.',
      VARA: 'Day of the week.',
      
      // General
      MUHURTA: 'A named part of the day or night.',
      GODHULI: 'A named period at twilight.',
      
      // Festivals
      FESTIVAL: 'A festival or observance day.'
    };
    return descriptions[eventType as keyof typeof descriptions] || 'A time marked in the panchangam.';
  };

  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200">
      <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
        <Clock className="w-5 h-5 mr-2" />
        Daily Events & Timings
      </h3>
      <div className="space-y-4">
        {shown.map((event, index) => (
          <div key={index} className="flex items-start space-x-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
            <div className="flex-shrink-0 mt-1">
              {getEventIcon(event.event_type, event.quality)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <h4 className="font-semibold text-gray-800 break-words min-w-0">{event.name}</h4>
                {!UNTIMED_EVENT_TYPES.has(event.event_type) && (
                  <span className="text-sm text-gray-600 ml-2 shrink-0">
                    {formatTimeRange(event.time, settings.time_format)}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                {getEventDescription(event.event_type)}
              </p>
              <div className="mt-2">
                <span className={`
                  inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                  ${event.quality === 'auspicious' ? 'bg-green-100 text-green-800' :
                    event.quality === 'inauspicious' ? 'bg-red-100 text-red-800' :
                    'bg-yellow-100 text-yellow-800'}
                `}>
                  {event.event_type.replace(/_/g, ' ').toLowerCase()}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
