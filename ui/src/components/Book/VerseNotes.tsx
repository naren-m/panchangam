import React from 'react';
import type { Verse, VerseKind } from '../../data/suryaSiddhanta';

const KINDS: Record<VerseKind, string> = {
  describes: 'Describes: can be checked against the sky',
  computes: 'Computes: gives a number or rule',
  belief: 'Belief: part of the old picture or story',
};

interface Props {
  verse: Verse;
  onPick?: (target: { chapter: number; verse: number }) => void;
}

/** What a verse is doing, the verses that go with it, and what we are not sure of. */
export const VerseNotes: React.FC<Props> = ({ verse: { kind, related, notSure }, onPick }) => (
  <>
    {kind && <p className="text-sm text-gray-600">{KINDS[kind]}</p>}
    {related && (
      <p className="text-sm text-gray-600">
        Read with:{' '}
        {related.map(id => {
          const [chapter, verse] = id.split('.').map(Number);
          return (
            <a key={id} href={`#book-${chapter}-${verse}`} onClick={() => onPick?.({ chapter, verse })}
              className="mr-2 underline text-orange-700">
              {id}
            </a>
          );
        })}
      </p>
    )}
    {notSure && <p className="text-sm text-amber-800">Not sure: {notSure}</p>}
  </>
);
