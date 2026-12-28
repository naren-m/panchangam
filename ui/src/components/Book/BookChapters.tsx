import React, { useEffect, useRef, useState } from 'react';
import { NotCheckedNote } from '../common/NotCheckedNote';
import { VERSES } from '../../data/suryaSiddhanta';
import TERMS from '../../data/verseTerms.json';
import { VerseNotes } from './VerseNotes';
import type { BookVerse } from '../../../scripts/surya-siddhanta-parser';

const CHAPTERS = [
  'Average motion', 'True motion', 'Direction, place and time', 'Lunar eclipse', 'Solar eclipse',
  'Drawing an eclipse', 'Planets meeting', 'Star positions', 'Rising and setting near the Sun', 'The Moon',
  'Equal declination (pata)', 'The Earth and the universe', 'Building the model', 'Kinds of time',
];

const explained = new Map(VERSES.map(verse => [verse.id, verse]));

interface Target { chapter: number; verse: number }

const targetOf = (hash: string): Target | null => {
  const match = hash.match(/^#book-(\d+)-(\d+)$/);
  return match && { chapter: Number(match[1]), verse: Number(match[2]) };
};

const termNamed = (query: string) => TERMS.find(term => term.search.includes(query.toLowerCase().replace(/^the /, '')));

/** A query that is a verse number finds that verse; any other is looked for in the Sanskrit, the English and the terms. */
const search = (verses: BookVerse[], query: string): BookVerse[] => {
  const number = query.match(/^(\d+)\.(\d+)$/);
  if (number) return verses.filter(v => v.chapter === Number(number[1]) && v.verse === Number(number[2]));
  const wanted = query.normalize().toLowerCase();
  const term = termNamed(query);
  return verses.filter(v => {
    const known = explained.get(v.id);
    return term?.verses.includes(v.id) || [
      ...v.lines,
      ...v.variants.map(variant => variant.note),
      ...(known ? [known.meaning, known.computes, ...known.words.map(([, means]) => means)] : []),
    ].some(text => text.normalize().toLowerCase().includes(wanted));
  });
};

const VerseList: React.FC<{ verses: BookVerse[]; onPick: (target: Target) => void }> = ({ verses, onPick }) => (
  <ul>
    {verses.map(({ id, chapter, verse, lines, variants, numberingNote }) => {
      const known = explained.get(id);
      return (
        <li key={id} id={`book-${chapter}-${verse}`} className="border-t border-orange-100 py-2">
          <a href={`#book-${chapter}-${verse}`} onClick={() => onPick({ chapter, verse })}
            className="text-sm font-semibold underline text-orange-700">
            {id}
          </a>
          <p lang="sa" className="text-base">
            {lines.map((line, i) => <span key={i} className="block">{line}</span>)}
          </p>
          {variants.map(({ words, note }, i) => (
            <p key={i} className="text-xs text-gray-600">
              Other reading{words.length > 0 && <> for <span lang="sa">{words.join(', ')}</span></>}
              {note && <>: <span lang="sa">{note}</span></>}
            </p>
          ))}
          {numberingNote && <p className="text-xs text-gray-600">{numberingNote}</p>}
          <p className="text-sm">{known ? known.meaning : 'No meaning yet'}</p>
          {known?.modernNote && <p className="text-sm text-gray-600">Note: {known.modernNote}</p>}
          {known && <VerseNotes verse={known} onPick={onPick} />}
          {known && !known.reviewed && <NotCheckedNote />}
        </li>
      );
    })}
  </ul>
);

/** All 14 chapters. The full text is a separate download, fetched the first time it is needed. */
export const BookChapters: React.FC = () => {
  const [target, setTarget] = useState(() => targetOf(window.location.hash));
  const [open, setOpen] = useState(target?.chapter);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<(typeof TERMS)[number]>();
  const [verses, setVerses] = useState<BookVerse[]>();
  const [failed, setFailed] = useState(false);
  const scrolled = useRef<Target | null>(null);
  const wanted = query.trim();
  const term = picked ?? termNamed(wanted);
  const listing = wanted !== '' || picked !== undefined;
  const needed = open !== undefined || listing;

  const goTo = (next: Target) => {
    setTarget(next);
    setOpen(next.chapter);
    setQuery('');
    setPicked(undefined);
  };

  useEffect(() => {
    const follow = () => {
      const next = targetOf(window.location.hash);
      if (next) goTo(next);
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  useEffect(() => {
    if (!needed || verses) return;
    import('../../data/suryaSiddhantaBook.json')
      .then(module => setVerses(module.default))
      .catch(() => setFailed(true));
  }, [needed, verses]);

  // Scroll once for each link, so opening a chapter again does not jump back to the verse.
  useEffect(() => {
    if (!verses || !target || scrolled.current === target) return;
    scrolled.current = target;
    document.getElementById(`book-${target.chapter}-${target.verse}`)?.scrollIntoView();
  }, [verses, target]);

  const found = !verses || !listing ? []
    : picked ? verses.filter(({ id }) => picked.verses.includes(id)) : search(verses, wanted);
  const loading = (
    <p role="status" className="text-sm">
      {failed ? 'The verses could not be loaded. Reload the page.' : 'Loading the verses...'}
    </p>
  );

  return (
    <section aria-label="All chapters" className="rounded-lg bg-white p-4 shadow-lg">
      <h3 className="text-lg font-bold text-orange-800">All 14 chapters</h3>
      <label className="mt-2 block text-sm">
        Find a verse by number (like 12.53) or by a word
        <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPicked(undefined); }}
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1" />
      </label>

      <div role="group" aria-label="Verses that speak of" className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span>Verses that speak of:</span>
        {TERMS.map(choice => (
          <button key={choice.name} type="button" aria-pressed={picked === choice}
            onClick={() => { setPicked(picked === choice ? undefined : choice); setQuery(''); }}
            className={`rounded-lg border border-orange-300 px-3 py-1 ${picked === choice ? 'bg-orange-800 text-white' : 'bg-white'}`}>
            {choice.name}
          </button>
        ))}
      </div>

      {listing ? (
        verses ? (
          <>
            <p role="status" className="mt-2 text-sm">Verses found: {found.length}</p>
            {term && <p className="mb-2 text-xs text-gray-600">Found by a program. Some may be wrong or missing.</p>}
            <VerseList verses={found} onPick={goTo} />
          </>
        ) : loading
      ) : (
        <ol className="mt-2">
          {CHAPTERS.map((name, i) => {
            const chapter = i + 1;
            const isOpen = open === chapter;
            return (
              <li key={name}>
                <h4>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : chapter)}
                    className="w-full py-2 text-left font-semibold text-orange-800">
                    {chapter}. {name}
                  </button>
                </h4>
                {isOpen && (verses
                  ? <VerseList verses={verses.filter(v => v.chapter === chapter)} onPick={goTo} />
                  : loading)}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
