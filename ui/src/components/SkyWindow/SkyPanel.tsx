// The panel's words, ported from docs/prototypes/204-sky-window/index.html: the Moon's face and
// the tithi, the day's list, and what the Surya Siddhanta says.
import { Fragment, useEffect, useRef, type FocusEvent, type MouseEvent, type PointerEvent, type Ref } from 'react';
import type { PanchangamData } from '../../types/panchangam';
import { VERSES } from '../../data/suryaSiddhanta';
import { maria } from './maria';
import { clockText, panelDay, skyNumbers, tithiName, tithiWhy } from './panelText';
import { PANEL_VERSES, type VerseKey } from './panelVerses';
import { R, RASHIS, rashiIndex, type Place, type SkyMoment } from './skyMath';
import type { useTip } from './useTip';

type Tip = ReturnType<typeof useTip>;

/** A word that shows its meaning. */
function Word({ word, tip }: { word: string; tip: Tip }) {
  const show = (e: PointerEvent | FocusEvent | MouseEvent) => tip.showAt(e.currentTarget);
  return (
    <button type="button" className="w" data-w={word} aria-describedby="tip" onPointerOver={show} onFocus={show}
      onClick={show} onPointerOut={e => { if (e.pointerType === 'mouse') tip.hide(); }} onBlur={tip.hide}>
      {word}
    </button>
  );
}

/** The Moon as it looks from the place: the lit part is on the right while it grows, in the north. */
function Face({ diff, latitude }: { diff: number; latitude: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!.getContext('2d');
    if (!c) return;
    const r = 150, flip = latitude < 0 ? -1 : 1;
    c.setTransform(1, 0, 0, 1, 156, 156);
    c.clearRect(-156, -156, 312, 312);
    c.fillStyle = '#24272d';
    c.beginPath();
    c.arc(0, 0, r, 0, 7);
    c.fill();
    c.save();
    const side = (diff < 180 ? 1 : -1) * flip, k = Math.cos(diff * R);
    c.scale(side, 1);
    c.beginPath();
    c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    c.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    c.clip();
    c.scale(side, 1);
    const g = c.createRadialGradient(0, 0, r * .3, 0, 0, r);
    g.addColorStop(0, '#eceae4');
    g.addColorStop(1, '#c3c0b9');
    c.fillStyle = g;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.scale(flip, flip);
    maria(c, r, r, false);
    c.restore();
  }, [diff, latitude]);
  return <canvas id="face" ref={canvas} width="312" height="312" role="img" aria-label="The Moon's face" />;
}

const RASHI_VERSE = VERSES.find(v => v.id === '1.28')!;

/** Why the Moon's place has two names, a rashi and a nakshatra. */
function TwoNames() {
  return (
    <details className="words" id="two-names">
      <summary>Why two names: rashi and nakshatra</summary>
      <p>
        The same circle is cut in two ways: into 12 rashis of 30° each, or into 27 nakshatras of 13°20′ each.
        So one rashi holds two and a quarter nakshatras.
      </p>
      <p>
        A rashi is an equal 30° part of the sky. The constellation with the same name is a group of stars of its own
        size. They sit close together but do not match exactly. For example, Ashlesha's main star is in Hydra, beside Karka.
      </p>
      <p className="sa" lang="sa">{RASHI_VERSE.sanskrit[0]}<br />{RASHI_VERSE.sanskrit[1]}</p>
      <p className="mean">{RASHI_VERSE.meaning}</p>
      <details className="words">
        <summary>Word by word</summary>
        {RASHI_VERSE.words.map(([word, means]) => <div key={word}><span lang="sa">{word}</span><span>{means}</span></div>)}
      </details>
      <p className="note">Verse {RASHI_VERSE.id}. Meaning not checked yet by a Sanskrit reader.</p>
    </details>
  );
}

interface SkyPanelProps {
  place: Place;
  moment: SkyMoment | null;
  day: PanchangamData | undefined;
  now: number;
  verse: VerseKey;
  onVerse: (verse: VerseKey) => void;
  bookRef: Ref<HTMLDivElement>;
  tip: Tip;
}

export function SkyPanel({ place, moment, day, now, verse, onVerse, bookRef, tip }: SkyPanelProps) {
  const numbers = moment && skyNumbers(moment);
  const list = day && panelDay(day, now);
  const shown = PANEL_VERSES.find(v => v.key === verse)!;
  const until = (end: number) => `until ${clockText(place.timezone, end, now)}`;
  const tithi = list?.tithi && list.tithi.number - 1;

  // The note goes when its word does.
  const { hide } = tip;
  useEffect(() => hide(), [tithi, hide]);

  return (
    <>
      <div className="tithi">
        {numbers ? <Face diff={numbers.diff} latitude={place.latitude} /> : <span />}
        <div>
          <h2 id="tName">
            {tithi !== undefined && tithiName(tithi).split(' ').map((word, i) => (
              <Fragment key={word}>{i > 0 && ' '}<Word word={word} tip={tip} /></Fragment>
            ))}
          </h2>
          <p id="tEnd">{list?.tithi && until(list.tithi.end)}</p>
          {numbers && <p className="cap" id="lit">{Math.round(numbers.lit * 100)}% lit. This is its face from {place.name}.</p>}
        </div>
      </div>
      <p id="why">{tithi !== undefined && tithiWhy(tithi)}</p>
      <dl id="facts">
        {list?.nakshatra && (
          <><dt>Nakshatra</dt><dd><Word word={list.nakshatra.name} tip={tip} />, {until(list.nakshatra.end)}</dd></>
        )}
        {moment && <><dt>Moon's rashi</dt><dd><Word word={RASHIS[rashiIndex(moment.moon, moment.ayanamsa)]} tip={tip} /></dd></>}
        {list && (
          <>
            {list.yoga && <><dt>Yoga</dt><dd>{list.yoga.name}</dd></>}
            {list.karana && <><dt>Karana</dt><dd>{list.karana.name}</dd></>}
            <dt>Vara</dt><dd>{list.vara}</dd>
            {list.sunriseTithi !== undefined && <><dt>Tithi at sunrise</dt><dd>{tithiName(list.sunriseTithi - 1)}</dd></>}
          </>
        )}
      </dl>
      <TwoNames />
      <div id="book" ref={bookRef}>
        <h2>What the Surya Siddhanta says</h2>
        <div className="tabs">
          {PANEL_VERSES.map(v => (
            <button key={v.key} type="button" aria-pressed={v.key === verse} onClick={() => onVerse(v.key)}>{v.tab}</button>
          ))}
        </div>
        <div className="verse">
          <p className="sa" lang="sa">{shown.verse.sanskrit[0]}<br />{shown.verse.sanskrit[1]}</p>
          <p className="mean">{shown.verse.meaning}</p>
          {numbers && <p className="sum">{shown.sum(numbers, place.name)}</p>}
          <details className="words">
            <summary>Word by word</summary>
            {shown.verse.words.map(([word, means]) => <div key={word}><span lang="sa">{word}</span><span>{means}</span></div>)}
          </details>
          <p className="note">
            Verse {shown.id}. Meaning not checked yet by a Sanskrit reader.{shown.note ? ` ${shown.note}` : ''}
          </p>
        </div>
      </div>
    </>
  );
}
