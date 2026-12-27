// The four verses of the panel, with the sum each one does with the numbers on screen.
// The Sanskrit, meaning and words are the book's entries in data/suryaSiddhanta.ts.
import type { ReactNode } from 'react';
import { VERSES } from '../../data/suryaSiddhanta';
import { tithiName, type SkyNumbers } from './panelText';
import { NAKSHATRAS, type Hit } from './skyMath';

export type VerseKey = NonNullable<Hit['verse']>;

interface PanelVerse {
  key: VerseKey;
  tab: string;
  id: string;
  /** What was corrected in the source text. */
  note?: string;
  sum: (numbers: SkyNumbers, placeName: string) => ReactNode;
}

/** "More from the book": the other verses on each button's topic, in the order shown. A fixed list, never picked at run time. */
export const MORE_VERSES: Record<VerseKey, readonly string[]> = {
  you: ['13.15', '13.03', '12.54', '12.32', '12.38', '12.39', '12.40', '12.41', '12.55', '12.70', '12.71', '12.72'],
  tithi: ['14.12', '14.14', '2.69'],
  nak: ['2.65', '3.09', '3.10', '14.09'],
  moon: ['10.01', '10.15'],
};

const minutes = (degrees: number) => Math.round(degrees * 60).toLocaleString('en');

const entry = (verse: PanelVerse) => ({ ...verse, verse: VERSES.find(v => v.id === verse.id)! });

export const PANEL_VERSES = [
  entry({
    key: 'you', tab: 'You on top', id: '12.53', note: 'One typing error in the source text is corrected.',
    sum: (_, placeName) => <>You are on top in <b>{placeName}</b>. So is everyone else, wherever they stand.</>,
  }),
  entry({
    key: 'tithi', tab: 'Tithi', id: '2.66',
    sum: ({ sun, moon, diff, tithi }) => (
      <>
        Moon {moon.toFixed(1)}° − Sun {sun.toFixed(1)}° = {diff.toFixed(1)}°, or {minutes(diff)} minutes of arc.<br />
        ÷ 720 = <b>{(diff / 12).toFixed(2)}</b>. So {tithi} {tithi === 1 ? 'tithi is' : 'tithis are'} complete, and number {tithi + 1}, <b>{tithiName(tithi)}</b>, is running.
      </>
    ),
  }),
  entry({
    key: 'nak', tab: 'Nakshatra', id: '2.64', note: 'A spelling mark in the source text is written in the usual way.',
    sum: ({ sidereal, nakshatra }) => (
      <>
        Moon among the stars: {sidereal.toFixed(1)}°, or {minutes(sidereal)} minutes of arc.<br />
        ÷ 800 = <b>{(sidereal * 60 / 800).toFixed(2)}</b>. So {nakshatra} are passed, and number {nakshatra + 1}, <b>{NAKSHATRAS[nakshatra]}</b>, is running.
      </>
    ),
  }),
  entry({
    key: 'moon', tab: 'The Moon\'s face', id: '10.09',
    sum: ({ diff, lit }) => {
      const waxing = diff < 180;
      // past full Moon the rule counts the dark part
      const degrees = waxing ? diff : diff - 180;
      const digits = degrees * 60 / 900;
      return (
        <>
          {waxing ? 'Moon minus Sun' : 'Past full Moon, count the dark part instead (verse 10.15): Moon minus Sun, minus 180°'} = {degrees.toFixed(1)}°.<br />
          {minutes(degrees)} ÷ 900 = <b>{digits.toFixed(1)}</b> of 12 digits {waxing ? 'bright' : 'dark'}.<br />
          The book's rule: <b>{((waxing ? digits : 12 - digits) / 12 * 100).toFixed(0)}%</b> bright. The real Moon: <b>{(lit * 100).toFixed(0)}%</b>. The rule grows evenly and the real Moon does not, but they agree at new, half and full Moon.
        </>
      );
    },
  }),
];
