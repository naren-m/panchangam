import React from 'react';
import { NotCheckedNote } from '../common/NotCheckedNote';
import { LICENCE_URL, MOON_VERSE, VERSES, WIKISOURCE_URL } from '../../data/suryaSiddhanta';
import { NumberCodePuzzle } from './NumberCodePuzzle';
import { MoonCompare } from './MoonCompare';
import { BookChapters } from './BookChapters';
import { VerseNotes } from './VerseNotes';
import type { Settings } from '../../types/panchangam';

const LINK = 'underline text-orange-700';

export const BookPage: React.FC<{ settings: Settings }> = ({ settings }) => (
  <section aria-label="Read the book" className="space-y-4 break-words text-gray-800">
    <div className="rounded-lg bg-white p-4 shadow-lg">
      <h2 className="text-2xl font-bold text-orange-800">Read the book</h2>
      <p className="text-sm">
        The Surya Siddhanta is an old Sanskrit book of astronomy. All 14 chapters are here in Sanskrit, and chapter 12 and a few other verses have our own English.
      </p>
      <p className="mt-2 text-xs text-gray-600">
        Sanskrit text from{' '}
        <a href={WIKISOURCE_URL} target="_blank" rel="noreferrer" className={LINK}>Sanskrit Wikisource</a>, shared under{' '}
        <a href={LICENCE_URL} target="_blank" rel="noreferrer" className={LINK}>CC BY-SA 4.0</a>.
        The text is one copy, not a critical edition, and it has typing errors.
      </p>
      <p className="mt-2 text-xs text-gray-600">
        We compared the word splits with our Sanskrit Analyzer. No Sanskrit reader has checked them yet.
      </p>
    </div>

    <BookChapters />

    <MoonCompare settings={settings} />

    {VERSES.map(verse => (
      <article key={verse.id} aria-label={`Verse ${verse.id}`} className="rounded-lg bg-white p-4 shadow-lg">
        <h3 className="text-lg font-bold text-orange-800">Verse {verse.id}</h3>
        {!verse.reviewed && <NotCheckedNote />}
        <p lang="sa" className="mt-2 text-lg">
          {verse.sanskrit[0]}<br />{verse.sanskrit[1]}
        </p>
        {verse.corrections?.map(({ from, to, note }) => (
          <p key={from} className="text-xs text-gray-600">
            Corrected: <span lang="sa">{from.trim()}</span>
            {to ? <> is shown as <span lang="sa">{to}</span></> : ' is left out'}. {note}
          </p>
        ))}
        {verse.numberingNote && <p className="text-xs text-gray-600">{verse.numberingNote}</p>}

        <h4 className="mt-3 font-semibold">Words</h4>
        <ul className="text-sm">
          {verse.words.map(([word, means], i) => (
            // A verse can repeat a word, so the word alone is not a key.
            <li key={`${i}-${word}`}><span lang="sa" className="font-semibold">{word}</span>: {means}</li>
          ))}
        </ul>
        <h4 className="mt-3 font-semibold">Meaning</h4>
        <p className="text-sm">{verse.meaning}</p>
        <h4 className="mt-3 font-semibold">What it computes</h4>
        <p className="text-sm">{verse.computes}</p>
        {verse.modernNote && <p className="mt-2 text-sm text-gray-600">Note: {verse.modernNote}</p>}
        <VerseNotes verse={verse} />

        {verse.id === MOON_VERSE.id && <NumberCodePuzzle />}

        <p className="mt-3 text-xs text-gray-600">
          Source:{' '}
          <a href={verse.source.url} target="_blank" rel="noreferrer" className={LINK}>
            Wikisource, revision {verse.source.revision}
          </a>
        </p>
      </article>
    ))}
  </section>
);
