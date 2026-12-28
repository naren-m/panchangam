// The four verses of the eclipse panel, with the sum each one does with the numbers on screen.
// Ported from docs/prototypes/eclipse/index.html. The verses are entries in data/suryaSiddhanta.ts.
import type { ReactNode } from 'react';
import { VERSES } from '../../data/suryaSiddhanta';
import { inUmbra, nearNode, shadowAt, type EclipseMoment } from './eclipseMath';
import { mod } from './skyMath';

export type EclipseVerseKey = 'rahu' | 'when' | 'who' | 'red';

const KM_PER_AU = 149597870.7;

interface EclipseVerse {
  key: EclipseVerseKey;
  tab: string;
  id: string;
  /** What was changed in the source text. */
  note?: string;
  sum: (moment: EclipseMoment) => ReactNode;
}

const entry = (verse: EclipseVerse) => ({ ...verse, verse: VERSES.find(v => v.id === verse.id)! });

export const ECLIPSE_VERSES = [
  entry({
    key: 'rahu', tab: 'Rahu', id: '2.06', note: 'The copy gives two other readings for this verse.',
    sum: ({ rahu, moonLatitude }) => (
      <>
        Rahu is at {rahu.toFixed(1)}°, and Ketu is opposite, at {mod(rahu + 180, 360).toFixed(1)}°.<br />
        The Moon is <b>{Math.abs(moonLatitude).toFixed(2)}° {moonLatitude >= 0 ? 'north' : 'south'}</b> of the Sun's path now. It is never more than about 5° away.
      </>
    ),
  }),
  entry({
    key: 'when', tab: 'When it happens', id: '4.06',
    sum: moment => {
      const { name, degrees } = nearNode(moment);
      return (
        <>
          The Sun is <b>{degrees.toFixed(1)}°</b> from {name}.{' '}
          {degrees < 12 ? 'That is close enough. If the Moon is new or full now, the shadows can meet.'
            : degrees < 18 ? 'That is on the edge. A small eclipse is possible.'
              : 'That is too far. New and full Moons pass above or below, and nothing happens.'}
        </>
      );
    },
  }),
  entry({
    key: 'who', tab: 'Who covers whom', id: '4.09',
    sum: ({ sunDistance, moonDistance }) => (
      <>
        No demon is needed: the book itself says it is shadows.<br />
        The Moon is <b>{Math.round(moonDistance * KM_PER_AU).toLocaleString('en')} km</b> away now, and the Sun is about <b>{Math.round(sunDistance / moonDistance)} times</b> farther.
      </>
    ),
  }),
  entry({
    key: 'red', tab: 'The red Moon', id: '6.23', note: 'Two typing errors in the source text are corrected (सधूंरं, कृष्णतांरं).',
    sum: moment => {
      const part = inUmbra(shadowAt(moment));
      return (
        <>
          The Earth's shadow covers <b>{Math.round(part * 100)}%</b> of the Moon now.{' '}
          {part <= 0 ? 'So its color is the usual one.'
            : part < .5 ? 'The book says: smoky.'
              : part < .999 ? 'The book says: black, or dark copper as it comes free.'
                : 'The book says: tawny. The light is every sunrise and sunset on Earth, bent into the shadow.'}
        </>
      );
    },
  }),
];
