// One verse with its meaning, the sum it does and its words, ported from docs/prototypes/204-sky-window/index.html.
import type { ReactNode } from 'react';
import type { Verse } from '../../data/suryaSiddhanta';

export function VerseText({ text, sum, note }: { text: Verse; sum?: ReactNode; note?: ReactNode }) {
  return (
    <>
      <p className="sa" lang="sa">{text.sanskrit[0]}<br />{text.sanskrit[1]}</p>
      <p className="mean">{text.meaning}</p>
      {sum && <p className="sum">{sum}</p>}
      <details className="words">
        <summary>Word by word</summary>
        {text.words.map(([word, means], i) => <div key={i}><span lang="sa">{word}</span><span>{means}</span></div>)}
      </details>
      <p className="note">Verse {text.id}. Meaning not checked yet by a Sanskrit reader.{note}</p>
    </>
  );
}
