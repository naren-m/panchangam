import React from 'react';
import { SIGNS, northIndianHouse, southIndianCell, type Graha, type GrahaId } from '../../utils/jyotishaChart';

interface ChartProps {
  grahas: Graha[];
  lagnaSign?: number;
  selected: GrahaId | null;
  onSelect: (id: GrahaId) => void;
}

type ChipsProps = Omit<ChartProps, 'lagnaSign'> & { dense?: boolean; bottomUp?: boolean };

const Chips: React.FC<ChipsProps> = ({ grahas, selected, onSelect, dense, bottomUp }) => (
  <div className={`flex justify-center gap-0.5 ${bottomUp ? 'flex-wrap-reverse' : 'flex-wrap'}`}>
    {grahas.map(g => (
      <button
        key={g.id}
        type="button"
        onClick={() => onSelect(g.id)}
        aria-label={g.name}
        aria-pressed={selected === g.id}
        className={`rounded text-xs font-semibold sm:text-sm ${
          dense ? 'min-w-[1.375rem] leading-[1.375rem] sm:min-w-[1.75rem] sm:leading-6' : 'min-w-[1.75rem] px-0.5 leading-6'} ${
          selected === g.id ? 'bg-orange-500 text-white' : 'bg-orange-100 text-orange-900'}`}
      >
        {g.short}
      </button>
    ))}
  </div>
);

const SIGN_NUMBERS = SIGNS.map((_, i) => i + 1);

export const SouthIndianChart: React.FC<ChartProps> = ({ grahas, lagnaSign, ...chips }) => (
  <div className="grid grid-cols-4 grid-rows-4 border border-orange-300 bg-white">
    {SIGN_NUMBERS.map(sign => {
      const { row, column } = southIndianCell(sign);
      const isLagna = sign === lagnaSign;
      return (
        <div
          key={sign}
          role="group"
          aria-label={isLagna ? `${SIGNS[sign - 1]}, lagna` : SIGNS[sign - 1]}
          style={{ gridRow: row, gridColumn: column }}
          className={`flex min-h-[5.25rem] min-w-0 flex-col gap-0.5 border border-orange-300 p-0.5 ${
            isLagna ? 'bg-yellow-100 ring-2 ring-inset ring-orange-600' : ''}`}
        >
          <span className="truncate text-center text-[10px] text-gray-500 sm:text-xs">{SIGNS[sign - 1]}</span>
          {isLagna && <span className="text-center text-[10px] font-bold text-orange-700">Lagna</span>}
          <Chips grahas={grahas.filter(g => g.sign === sign)} {...chips} />
        </div>
      );
    })}
  </div>
);

// Centre of each house (percent of the chart) and the width its planets wrap in. House 1 is the top diamond.
// Corner houses are wide and short, side houses narrow and tall.
const HOUSES: [number, number, number][] = [
  [50, 25, 34], [25, 8, 31], [8, 25, 15], [25, 50, 34], [8, 75, 15], [25, 92, 31],
  [50, 75, 34], [75, 92, 31], [92, 75, 15], [75, 50, 34], [92, 25, 15], [75, 8, 31],
];
// The bottom corners are wide at the bottom, so their planets fill from there.
const BOTTOM_CORNERS = [6, 8];

export const NorthIndianChart: React.FC<ChartProps & { lagnaSign: number }> = ({ grahas, lagnaSign, ...chips }) => (
  <div className="relative aspect-[4/5] w-full border border-orange-300 bg-white">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full stroke-orange-300">
      <path d="M0 0L100 100M100 0L0 100M50 0L100 50L50 100L0 50Z" fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
    {SIGN_NUMBERS.map(sign => {
      const house = northIndianHouse(sign, lagnaSign);
      const [x, y, width] = HOUSES[house - 1];
      return (
        <div
          key={sign}
          role="group"
          aria-label={`House ${house}, ${SIGNS[sign - 1]}${house === 1 ? ', lagna' : ''}`}
          style={{ left: `${x}%`, top: `${y}%`, width: `${width}%` }}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
        >
          <span className="text-[10px] leading-3 text-gray-500 sm:text-xs">
            {SIGNS[sign - 1].slice(0, 3)}
            {house === 1 && <strong className="text-orange-700"> Lagna</strong>}
          </span>
          <Chips
            dense
            bottomUp={BOTTOM_CORNERS.includes(house)}
            grahas={grahas.filter(g => g.sign === sign)}
            {...chips}
          />
        </div>
      );
    })}
  </div>
);
