import { useCallback, useEffect, useRef, useState } from 'react';
import { clearPeople, loadPeople, SavedPerson, storePeople } from '../services/birthdayStorage';
import { buildBirthdayRequest, fetchIndianBirthdays, IndianBirthdayResult } from '../services/api/birthdayApi';
import type { Location } from '../types/panchangam';

export function useSavedBirthdays() {
  const [state, setState] = useState(loadPeople);

  // The list on screen changes only after the device has accepted the change.
  const save = useCallback((people: SavedPerson[]) => {
    const failure = storePeople(people);
    if (!failure) setState({ people, error: null });
    return failure;
  }, []);

  const clear = useCallback(() => {
    const failure = clearPeople();
    if (!failure) setState({ people: [], error: null });
    return failure;
  }, []);

  return { people: state.people, loadError: state.error, save, clear };
}

export type SavedBirthdays = ReturnType<typeof useSavedBirthdays>;

export interface BirthdayLookup {
  data?: IndianBirthdayResult;
  error?: string;
}

/** Looks up each person's birthdays, asking the server once per distinct request. */
export function useBirthdayResults(people: SavedPerson[], residence: Location, years: number, from?: string) {
  const [answers, setAnswers] = useState<Record<string, BirthdayLookup>>({});
  const [attempt, setAttempt] = useState(0);
  const requested = useRef(new Set<string>());
  const bodies = people.map(person => JSON.stringify(buildBirthdayRequest(person, residence, years, from)));
  const signature = bodies.join('\n');

  useEffect(() => {
    for (const body of signature ? signature.split('\n') : []) {
      if (requested.current.has(body)) continue;
      requested.current.add(body);
      fetchIndianBirthdays(body).then(
        data => setAnswers(previous => ({ ...previous, [body]: { data } })),
        (error: Error) => setAnswers(previous => ({ ...previous, [body]: { error: error.message } })),
      );
    }
  }, [signature, attempt]);

  const retry = useCallback(() => {
    setAnswers(previous => Object.fromEntries(
      Object.entries(previous).filter(([body, answer]) => {
        if (answer.error) requested.current.delete(body);
        return !answer.error;
      }),
    ));
    setAttempt(count => count + 1);
  }, []);

  const results: Record<string, BirthdayLookup> = {};
  people.forEach((person, index) => {
    results[person.id] = answers[bodies[index]] ?? {};
  });
  return { results, retry };
}
