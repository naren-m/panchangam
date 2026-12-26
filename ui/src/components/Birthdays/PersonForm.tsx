import React, { useId, useState } from 'react';
import { countryOf, popularLocations } from '../../services/locationData';
import { personProblem, SavedPerson } from '../../services/birthdayStorage';

const MANUAL = 'manual';
const INPUT = 'w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2';

interface PersonFormProps {
  person: SavedPerson | null;
  disabled: boolean;
  /** Returns false when the person could not be saved, so the typed values stay. */
  onSubmit: (person: SavedPerson) => boolean;
  onCancel: () => void;
}

const bundledIndex = (person: SavedPerson) =>
  popularLocations.findIndex(location =>
    location.name === person.place.name &&
    location.latitude === person.place.latitude &&
    location.longitude === person.place.longitude &&
    location.timezone === person.place.timezone);

// Option values stay the index into popularLocations, whatever order they are shown in.
const placeGroups = Array.from(new Set(popularLocations.map(countryOf)))
  .sort((a, b) => Number(b === 'India') - Number(a === 'India') || a.localeCompare(b))
  .map(country => ({
    country,
    places: popularLocations
      .map((location, index) => ({ location, index }))
      .filter(({ location }) => countryOf(location) === country)
      .sort((a, b) => a.location.name.localeCompare(b.location.name)),
  }));

/** Time zones to suggest, or none when the browser cannot list them. */
function timeZoneList(): string[] {
  const { supportedValuesOf } = Intl as { supportedValuesOf?: (key: 'timeZone') => string[] };
  if (!supportedValuesOf) return [];
  // Some browsers list only the old name Asia/Calcutta, so add the zones of the bundled places.
  return Array.from(new Set([...supportedValuesOf('timeZone'), ...popularLocations.map(l => l.timezone)])).sort();
}

function initialFields(person: SavedPerson | null) {
  const index = person ? bundledIndex(person) : -1;
  const manual = person !== null && index < 0;
  return {
    name: person?.name ?? '',
    birthDate: person?.birthDate ?? '',
    birthTime: person?.birthTime ?? '',
    choice: manual ? MANUAL : index >= 0 ? String(index) : '',
    placeName: manual ? person.place.name : '',
    latitude: manual ? String(person.place.latitude) : '',
    longitude: manual ? String(person.place.longitude) : '',
    timezone: manual ? person.place.timezone : '',
  };
}

const toNumber = (text: string) => (text.trim() ? Number(text) : NaN);

// Inputs carry no `name` attribute and submit is prevented, so no value can reach the page URL.
export const PersonForm: React.FC<PersonFormProps> = ({ person, disabled, onSubmit, onCancel }) => {
  const [fields, setFields] = useState(() => initialFields(person));
  const [problem, setProblem] = useState<string | null>(null);
  const [timeZones] = useState(timeZoneList);
  const timeZonesId = useId();

  const bind = (key: keyof typeof fields) => ({
    value: fields[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFields(previous => ({ ...previous, [key]: event.target.value })),
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const bundled = popularLocations[Number(fields.choice)];
    if (!fields.choice) {
      setProblem('Choose a birth place.');
      return;
    }
    const place = fields.choice === MANUAL
      ? {
          name: fields.placeName.trim() || 'Custom place',
          latitude: toNumber(fields.latitude),
          longitude: toNumber(fields.longitude),
          timezone: fields.timezone.trim(),
        }
      : { name: bundled.name, latitude: bundled.latitude, longitude: bundled.longitude, timezone: bundled.timezone };
    const next: SavedPerson = {
      id: person?.id ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      name: fields.name.trim(),
      birthDate: fields.birthDate,
      ...(fields.birthTime ? { birthTime: fields.birthTime.slice(0, 5) } : {}),
      place,
    };
    const found = personProblem(next);
    setProblem(found);
    if (!found && onSubmit(next)) setFields(initialFields(null));
  };

  return (
    <form onSubmit={handleSubmit} noValidate autoComplete="off" aria-label="Person"
      className="rounded-lg border border-orange-200 bg-white p-4 shadow-md">
      <h3 className="mb-3 text-lg font-semibold text-gray-800">{person ? 'Edit person' : 'Add a person'}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm text-gray-700">Name
          <input type="text" className={INPUT} {...bind('name')} />
        </label>
        <label className="min-w-0 text-sm text-gray-700">Birth date
          <input type="date" className={INPUT} {...bind('birthDate')} />
        </label>
        <label className="min-w-0 text-sm text-gray-700">Birth time (optional)
          <input type="time" className={INPUT} {...bind('birthTime')} />
        </label>
        <label className="min-w-0 text-sm text-gray-700">Birth place
          <select className={INPUT} {...bind('choice')}>
            <option value="">Choose a place</option>
            <option value={MANUAL}>Enter coordinates by hand</option>
            {placeGroups.map(({ country, places }) => (
              <optgroup key={country} label={country}>
                {places.map(({ location, index }) => (
                  <option key={location.name} value={index}>{location.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {fields.choice === MANUAL && (
          <>
            <label className="min-w-0 text-sm text-gray-700">Place name (optional)
              <input type="text" className={INPUT} {...bind('placeName')} />
            </label>
            <label className="min-w-0 text-sm text-gray-700">Latitude
              <input type="text" inputMode="text" className={INPUT} {...bind('latitude')} />
            </label>
            <label className="min-w-0 text-sm text-gray-700">Longitude
              <input type="text" inputMode="text" className={INPUT} {...bind('longitude')} />
            </label>
            <label className="min-w-0 text-sm text-gray-700">Time zone
              <input type="text" placeholder="Asia/Kolkata" className={INPUT}
                list={timeZones.length ? timeZonesId : undefined} {...bind('timezone')} />
            </label>
            {timeZones.length > 0 && (
              <datalist id={timeZonesId}>
                {timeZones.map(zone => <option key={zone} value={zone} />)}
              </datalist>
            )}
          </>
        )}
      </div>
      {problem && <p role="alert" className="mt-3 text-sm text-red-700">{problem}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={disabled}
          className="rounded-lg bg-orange-500 px-4 py-2 text-white hover:bg-orange-600 disabled:opacity-50">
          {person ? 'Save changes' : 'Add person'}
        </button>
        {person && (
          <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
