import React from 'react';
import { MoonPhase } from '../../utils/moonPhase';

/** A small drawing of the Moon. A waxing Moon is lit on the right, a waning one on the left. */
export const MoonShape: React.FC<MoonPhase> = ({ phaseName, illumination }) => {
  if (illumination === null) return null;
  const lit = Math.min(Math.max(illumination / 100, 0), 1);
  const waning = /Waning|Last Quarter/.test(phaseName);
  // The shadow's edge is half an ellipse: it bulges into the lit side up to half, then away.
  const edge = `A ${9 * Math.abs(1 - 2 * lit)} 9 0 0 ${lit > 0.5 ? 1 : 0} 10 1`;

  return (
    <svg viewBox="0 0 20 20" className="w-5 h-5" data-testid="moon-shape">
      <circle cx="10" cy="10" r="9" className="fill-slate-600" />
      <path
        d={`M 10 1 A 9 9 0 0 1 10 19 ${edge} Z`}
        className="fill-amber-200"
        transform={waning ? 'matrix(-1 0 0 1 20 0)' : undefined}
      />
    </svg>
  );
};
