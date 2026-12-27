import React from 'react';
import type { LunarMonth, RegionalMonth } from '../../types/panchangam';
import { lookupMonth } from '../../utils/nameLookup';
import { whyMonth } from '../../utils/whyThisOne';
import { ExplainableName } from './NameExplanationDialog';

interface LunarMonthLineProps {
  month: LunarMonth;
  /** The system whose month name comes first. */
  system?: 'amanta' | 'purnimanta';
  regional?: RegionalMonth;
}

/**
 * "Margashirsha. In North India: Pausha." or, for Purnimanta, "Pausha. In South India (Amanta): Margashirsha."
 * Each month name opens its explanation.
 */
export const LunarMonthLine: React.FC<LunarMonthLineProps> = ({ month, system = 'amanta', regional }) => {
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

  const amanta = name(month.amanta, month.amanta_full_moon_nakshatra);
  const purnimanta = name(month.purnimanta, month.purnimanta_full_moon_nakshatra);
  const [first, otherLabel, other] = system === 'purnimanta'
    ? [purnimanta, 'In South India (Amanta)', amanta]
    : [amanta, 'In North India', purnimanta];

  return (
    <section className="rounded-lg border border-orange-200 bg-orange-50 p-4 break-words" aria-label="Lunar month">
      <h3 className="text-lg font-semibold text-orange-800">Lunar month</h3>
      <p>
        {first}. {otherLabel}: {other}.
      </p>
      {regional && (
        <p>
          {regional.calendar}: <strong>{regional.name}</strong>. {regional.convention}
        </p>
      )}
    </section>
  );
};
