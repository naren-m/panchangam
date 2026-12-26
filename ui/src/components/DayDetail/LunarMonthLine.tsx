import React from 'react';
import type { LunarMonth } from '../../types/panchangam';
import { lookupMonth } from '../../utils/nameLookup';
import { whyMonth } from '../../utils/whyThisOne';
import { ExplainableName } from './NameExplanationDialog';

/** "Margashirsha. In North India: Pausha." Each month name opens its explanation. */
export const LunarMonthLine: React.FC<{ month: LunarMonth }> = ({ month }) => {
  const name = (label: string, fullMoonNakshatra: number | undefined) => {
    const entry = lookupMonth(label);
    return (
      <ExplainableName
        label={label}
        content={entry ? { entry, why: whyMonth(entry, fullMoonNakshatra, label.startsWith('Adhika ')) } : null}
        className="inline-block min-h-6 leading-6 font-bold break-words"
      />
    );
  };

  return (
    <section className="rounded-lg border border-orange-200 bg-orange-50 p-4 break-words" aria-label="Lunar month">
      <h3 className="text-lg font-semibold text-orange-800">Lunar month</h3>
      <p>
        {name(month.amanta, month.amanta_full_moon_nakshatra)}. In North India:{' '}
        {name(month.purnimanta, month.purnimanta_full_moon_nakshatra)}.
      </p>
    </section>
  );
};
