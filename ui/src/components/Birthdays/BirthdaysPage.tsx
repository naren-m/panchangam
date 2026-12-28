import React, { useState } from 'react';
import { PersonForm } from './PersonForm';
import { BirthdayLookup, SavedBirthdays, useBirthdayResults } from '../../hooks/useBirthdays';
import { parsePeople, SavedPerson, serializePeople } from '../../services/birthdayStorage';
import { IndianBirthdayResult, TIME_UNKNOWN_WARNING } from '../../services/api/birthdayApi';
import { parseApiDate } from '../../utils/dateHelpers';
import type { Location } from '../../types/panchangam';

const BUTTON = 'rounded-lg border border-orange-300 bg-white px-3 py-2 text-sm hover:bg-orange-50 disabled:opacity-50';

function whyLine({ birth }: IndianBirthdayResult): string {
  const month = `${birth.is_adhika_month ? 'Adhika ' : ''}${birth.lunar_month}`;
  return `Born on ${birth.tithi.paksha} ${birth.tithi.name} in the month of ${month}.`;
}

const formatDay = (date: string) =>
  parseApiDate(date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });

const readText = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsText(file);
});

const Birthdays: React.FC<{ lookup: BirthdayLookup; onRetry: () => void }> = ({ lookup, onRetry }) => {
  if (lookup.error) {
    return (
      <div role="alert" className="mt-2 text-sm text-red-700">
        {lookup.error} <button type="button" onClick={onRetry} className="underline">Try again</button>
      </div>
    );
  }
  if (!lookup.data) return <p className="mt-2 text-sm text-gray-600">Finding birthdays…</p>;
  const [next, ...later] = lookup.data.birthdays;
  return (
    <div className="mt-2 text-sm text-gray-700">
      <p>{whyLine(lookup.data)}</p>
      {lookup.data.warnings.includes(TIME_UNKNOWN_WARNING) && (
        <p className="mt-1 text-amber-700">Birth time is unknown, so these dates can be one day off.</p>
      )}
      {next && <p className="mt-2 font-semibold text-orange-800">Next Indian birthday: {formatDay(next.date)}</p>}
      <ul aria-label="Later birthdays" className="mt-1 list-disc pl-5">
        {later.map(({ date }) => <li key={date}>{formatDay(date)}</li>)}
      </ul>
    </div>
  );
};

interface BirthdaysPageProps {
  saved: SavedBirthdays;
  /** Where the person lives now; birthdays are dated for this place. */
  residence: Location;
  /** Opens the sky window at this person's birth. */
  onBirthSky?: (id: string) => void;
}

export const BirthdaysPage: React.FC<BirthdaysPageProps> = ({ saved, residence, onBirthSky }) => {
  const { people, loadError, save, clear } = saved;
  const { results, retry } = useBirthdayResults(people, residence, 5);
  const [editing, setEditing] = useState<SavedPerson | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const commit = (next: SavedPerson[]) => {
    const failure = save(next);
    setMessage(failure);
    return !failure;
  };

  const handleSubmit = (person: SavedPerson) => {
    const next = editing
      ? people.map(existing => (existing.id === person.id ? person : existing))
      : [...people, person];
    const ok = commit(next);
    if (ok) setEditing(null);
    return ok;
  };

  const handleDelete = (id: string) => {
    if (commit(people.filter(person => person.id !== id)) && editing?.id === id) setEditing(null);
  };

  const handleDeleteAll = () => {
    if (!window.confirm('Delete every saved person from this device?')) return;
    const failure = clear();
    setMessage(failure);
    if (!failure) setEditing(null);
  };

  const handleExport = () => {
    const url = URL.createObjectURL(new Blob([serializePeople(people)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'birthdays.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  // Imported people are added to the list; one with the same id replaces the saved entry.
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    let imported: SavedPerson[];
    try {
      imported = parsePeople(await readText(file));
    } catch {
      setMessage('That file is not a valid birthdays export. Nothing was changed.');
      return;
    } finally {
      input.value = '';
    }
    const merged = new Map([...people, ...imported].map(person => [person.id, person]));
    if (commit([...merged.values()])) setEditing(null);
  };

  return (
    <section aria-label="Birthdays" className="mx-auto max-w-2xl space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">Birthdays</h2>
        <p className="text-sm font-medium text-gray-700">Saved on this device only.</p>
        <p className="text-xs text-gray-600">
          Names stay here. Birth date, time and place are sent to the server only to calculate the dates and the sky.
          Clearing your browser data deletes this list, so export a copy.
        </p>
      </div>

      {[loadError, message].map(text => text && (
        <p key={text} role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {text}
        </p>
      ))}

      <PersonForm
        key={editing?.id ?? 'new'}
        person={editing}
        disabled={loadError !== null}
        onSubmit={handleSubmit}
        onCancel={() => setEditing(null)}
      />

      <ul aria-label="Saved people" className="space-y-3">
        {people.map(person => (
          <li key={person.id} className="rounded-lg border border-orange-200 bg-white p-4 shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 break-words">
                <h3 className="text-lg font-semibold text-gray-800">{person.name}</h3>
                <p className="text-xs text-gray-600">
                  {person.birthDate} {person.birthTime ?? '(time unknown)'}, {person.place.name}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={BUTTON} aria-label={`See the birth sky of ${person.name}`}
                  onClick={() => onBirthSky?.(person.id)}>See the birth sky</button>
                <button type="button" className={BUTTON} aria-label={`Edit ${person.name}`}
                  onClick={() => setEditing(person)}>Edit</button>
                <button type="button" className={BUTTON} aria-label={`Delete ${person.name}`}
                  onClick={() => handleDelete(person.id)}>Delete</button>
              </div>
            </div>
            <Birthdays lookup={results[person.id]} onRetry={retry} />
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={BUTTON} onClick={handleExport} disabled={people.length === 0}>
          Export
        </button>
        <label className={`${BUTTON} cursor-pointer`}>
          Import
          <input type="file" accept="application/json,.json" className="sr-only"
            disabled={loadError !== null} onChange={handleImport} />
        </label>
        <button type="button" className={BUTTON} onClick={handleDeleteAll}
          disabled={people.length === 0 && loadError === null}>
          Delete all
        </button>
      </div>
    </section>
  );
};
