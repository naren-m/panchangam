// The panel's words, ported from docs/prototypes/204-sky-window/index.html: the Moon's face and
// the tithi, the day's list, and what the Surya Siddhanta says.
import { Fragment, useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { VERSES } from '../../data/suryaSiddhanta';
import type { PanchangamData } from '../../types/panchangam';
import { bookMoment } from './bookMoment';
import { maria } from './maria';
import { clockText, panelDay, skyNumbers, tithiName, tithiWhy } from './panelText';
import { MORE_VERSES, PANEL_VERSES, type VerseKey } from './panelVerses';
import { NAKSHATRAS, R, RASHIS, rashiIndex, type Place, type SkyMoment } from './skyMath';
import type { useTip } from './useTip';
import { VerseText } from './VerseText';

type Tip = ReturnType<typeof useTip>;

/** A word that shows its meaning. */
export function Word({ word, tip, children = word }: { word: string; tip: Tip; children?: ReactNode }) {
  const show = (e: PointerEvent | FocusEvent | MouseEvent) => tip.showAt(e.currentTarget);
  return (
    <button type="button" className="w" data-w={word} aria-describedby="tip" onPointerOver={show} onFocus={show}
      onClick={show} onPointerOut={e => { if (e.pointerType === 'mouse') tip.hide(); }} onBlur={tip.hide}>
      {children}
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

const verseById = (id: string) => VERSES.find(v => v.id === id)!;
const RASHI_VERSE = verseById('1.28');

/** The Book page's link to a verse: 3.09 is #book-3-9. */
const bookHref = (id: string) => `#book-${id.split('.').map(Number).join('-')}`;

/** The opening words of a verse, to know it by in a list. */
const firstWords = (line: string) => line.split(' ').filter(word => !/^[।॥]+$/.test(word)).slice(0, 2).join(' ');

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
  /** The verse picked from "More from the book"; without one, the button's own verse is shown. */
  related: string | undefined;
  onRelated: (id: string | undefined) => void;
  bookRef: Ref<HTMLDivElement>;
  tip: Tip;
  /** A birth sky: the names come from the very moment, with the pada and more meanings. */
  birth?: boolean;
}

export function SkyPanel({ place, moment, day, now, verse, onVerse, related, onRelated, bookRef, tip, birth = false }: SkyPanelProps) {
  const numbers = moment && skyNumbers(moment);
  const speaks = moment && bookMoment(moment);
  const list = day && panelDay(day, now);
  const shown = PANEL_VERSES.find(v => v.key === verse)!;
  const text = related ? verseById(related) : shown.verse;
  const [more, setMore] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const pressed = useRef<HTMLButtonElement>(null);
  // Focus goes to what changed. It only brings its own button on show, so the verse follows it.
  const pick = (id: string) => {
    flushSync(() => onRelated(id));
    back.current!.focus();
    back.current!.parentElement!.scrollIntoView?.({ block: 'nearest' });
  };
  const goBack = () => {
    onRelated(undefined);
    pressed.current!.focus();
  };
  const until = (end: number) => `until ${clockText(place.timezone, end, now)}`;
  const tithi = birth ? numbers?.tithi : list?.tithi && list.tithi.number - 1;
  // the day's times are of whole seconds, so right at a change they can still name the one before
  const tithiEnd = list?.tithi?.number === (tithi ?? -1) + 1 ? list.tithi.end : undefined;
  const nakshatraEnd = list?.nakshatra?.number === (numbers?.nakshatra ?? -1) + 1 ? list.nakshatra.end : undefined;
  const rashi = moment && RASHIS[rashiIndex(moment.moon, moment.ayanamsa)];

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
          <p id="tEnd">{tithiEnd !== undefined && until(tithiEnd)}</p>
          {numbers && <p className="cap" id="lit">{Math.round(numbers.lit * 100)}% lit. This is its face from {place.name}.</p>}
        </div>
      </div>
      {speaks && (
        <p id="speaks">
          The book speaks about this moment: {speaks.words}.{speaks.note && ` ${speaks.note}`}{' '}
          <button type="button" onClick={() => pick(speaks.id)}>Read verse {speaks.id}</button>
        </p>
      )}
      <p id="why">{tithi !== undefined && tithiWhy(tithi)}</p>
      <dl id="facts">
        {birth && numbers && (
          <>
            <dt>Nakshatra</dt>
            <dd>
              <Word word={NAKSHATRAS[numbers.nakshatra]} tip={tip} />, <Word word="Pada" tip={tip}>pada {numbers.pada} of 4</Word>
              {nakshatraEnd !== undefined && <>, {until(nakshatraEnd)}</>}
            </dd>
          </>
        )}
        {!birth && list?.nakshatra && (
          <><dt>Nakshatra</dt><dd><Word word={list.nakshatra.name} tip={tip} />, {until(list.nakshatra.end)}</dd></>
        )}
        {moment && <><dt>Moon's rashi</dt><dd><Word word={rashi!} tip={tip} /></dd></>}
        {list && (
          <>
            {list.yoga && <><dt>Yoga</dt><dd>{list.yoga.name}</dd></>}
            {list.karana && <><dt>Karana</dt><dd>{list.karana.name}</dd></>}
            <dt>Vara</dt><dd>{birth ? <Word word={list.vara} tip={tip} /> : list.vara}</dd>
            {list.sunriseTithi !== undefined && <><dt>Tithi at sunrise</dt><dd>{tithiName(list.sunriseTithi - 1)}</dd></>}
          </>
        )}
      </dl>
      <TwoNames />
      <div id="book" ref={bookRef}>
        <h2>What the Surya Siddhanta says</h2>
        <div className="tabs">
          {PANEL_VERSES.map(v => (
            <button key={v.key} ref={v.key === verse ? pressed : undefined} type="button" aria-pressed={v.key === verse}
              onClick={() => onVerse(v.key)}>{v.tab}</button>
          ))}
        </div>
        <div className="verse">
          {related && (
            <button ref={back} type="button" className="back" onClick={goBack}>Back to verse {shown.id}</button>
          )}
          <VerseText text={text} sum={!related && numbers && shown.sum(numbers, place.name)}
            note={related ? [...new Set(text.corrections?.map(c => ` ${c.note}`))] : shown.note && ` ${shown.note}`} />
          {/* the button's own verse is credited at the foot of the page */}
          {related && (
            <p className="note">Sanskrit text: <a href={text.source.url}>Sanskrit Wikisource</a>, CC BY-SA 4.0.</p>
          )}
        </div>
        <div className="more">
          <button type="button" aria-expanded={more} aria-controls="more" onClick={() => setMore(!more)}>More from the book</button>
          <div id="more" hidden={!more}>
            <ul>
              {MORE_VERSES[verse].map(id => (
                <li key={id}>
                  <button type="button" aria-current={id === related || undefined} onClick={() => pick(id)}>
                    <b>{id}</b> <span lang="sa">{firstWords(verseById(id).sanskrit[0])}…</span>
                  </button>
                </li>
              ))}
            </ul>
            <a href={bookHref(text.id)}>Read verse {text.id} in its chapter</a>
          </div>
        </div>
      </div>
    </>
  );
}
