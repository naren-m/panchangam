// Verses of the Ashtanga Hridayam with our plain meanings, and the note that says where they come from (#301).
import { ASHTANGA, type OldVerse } from '../../data/dinakarma';

export function OldVerses({ verses, note = '' }: { verses: readonly OldVerse[]; note?: string }) {
  return (
    <>
      {verses.map(({ verse, deva, meaning }) => (
        <div key={verse} className="old-verse">
          <p className="sa" lang="sa">{deva}</p>
          <p>{meaning}</p>
          <p className="cap">Ashtanga Hridayam, Sutrasthana {verse}{note}</p>
        </div>
      ))}
    </>
  );
}

export function OldTextLabel() {
  return (
    <p className="cap">
      This is what an old medical text says, with its lines on meat, alcohol and treatments. It is for reading, not health advice.
    </p>
  );
}

export function AshtangaCredit() {
  const { edition, licence, url } = ASHTANGA.source;
  return (
    <>
      Verses: Ashtanga Hridayam, Sutrasthana, text from <a href={url}>{edition}</a>,{' '}
      <a href="https://creativecommons.org/licenses/by-sa/3.0/">{licence}</a>, put into Devanagari here. The English meanings
      are ours and no Sanskrit reader has checked them yet. It is an old medical text, not health advice.
    </>
  );
}
