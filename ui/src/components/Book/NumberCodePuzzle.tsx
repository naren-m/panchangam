import React, { useId, useState } from 'react';
import { DAYS_VERSE, MODERN_MOON_MONTH_DAYS, AGE_DAYS, MOON_MONTH_DAYS, MOON_TRIPS, MOON_VERSE } from '../../data/suryaSiddhanta';

export const NumberCodePuzzle: React.FC = () => {
  const inputId = useId();
  const [guess, setGuess] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | null>(null);

  const check = (event: React.FormEvent) => {
    event.preventDefault();
    setResult(guess.replace(/[,\s]/g, '') === String(MOON_TRIPS) ? 'right' : 'wrong');
  };

  return (
    <section aria-label="Number code puzzle" className="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-3">
      <h4 className="font-semibold text-orange-800">Puzzle: how many times does the Moon go around?</h4>
      <p className="text-sm">
        Each word stands for a digit. Read the digits from right to left: the first word is the last digit of the number.
      </p>
      <ol aria-label="Number words" className="mt-2 space-y-1 text-sm">
        {MOON_VERSE.numberWords!.map(({ word, value, why }, index) => (
          <li key={index}>
            <span lang="sa" className="font-semibold">{word}</span> = {value}. {why}
          </li>
        ))}
      </ol>
      <form onSubmit={check} className="mt-2 flex flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="text-sm">Your number</label>
        <input
          id={inputId}
          inputMode="numeric"
          value={guess}
          onChange={event => { setGuess(event.target.value); setResult(null); }}
          className="rounded border border-gray-300 px-2 py-1"
        />
        <button type="submit" className="rounded-lg border border-orange-300 bg-white px-3 py-1 text-sm">Check</button>
      </form>
      <p role="status" className="mt-2 text-sm font-semibold">
        {result === 'right' && `Correct: the Moon goes around ${MOON_TRIPS.toLocaleString('en-US')} times in one great age.`}
        {result === 'wrong' && 'Not yet. Check the order: the first word goes at the right-hand end.'}
      </p>
      {result === 'right' && (
        <p className="mt-2 text-sm">
          Verse {DAYS_VERSE.id} gives the days in a great age. {AGE_DAYS.toLocaleString('en-US')} days ÷{' '}
          {MOON_TRIPS.toLocaleString('en-US')} trips = <strong>{MOON_MONTH_DAYS.toFixed(5)} days</strong> for one trip
          of the Moon. Today's value is {MODERN_MOON_MONTH_DAYS} days.
        </p>
      )}
    </section>
  );
};
