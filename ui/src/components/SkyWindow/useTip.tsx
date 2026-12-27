// The note with a word's meaning, shown on hover, keyboard focus and tap.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { wordMeaning } from './panelText';
import { clamp } from './skyMath';

/** `x` is the middle of the word; `y` the edge the note hangs from, `height` the word's height. */
interface TipAt {
  word: string;
  x: number;
  y: number;
  height: number;
}

export function useTip() {
  const [tip, setTip] = useState<TipAt | null>(null);
  const element = useRef<HTMLDivElement>(null);
  // whether the last input was a key: then a scroll is most likely the page bringing the focused word into view
  const byKey = useRef(false);

  const show = useCallback((word: string, x: number, y: number, height = 0) => {
    setTip(old => (old?.word === word ? old : { word, x, y, height }));
  }, []);
  const showAt = useCallback((target: Element) => {
    const box = target.getBoundingClientRect();
    show(target.getAttribute('data-w')!, box.left + box.width / 2, box.top, box.height);
  }, [show]);
  const hide = useCallback(() => setTip(null), []);

  useLayoutEffect(() => {
    const note = element.current;
    if (!note || !tip) return;
    const box = note.getBoundingClientRect(), width = document.documentElement.clientWidth;
    note.style.left = `${clamp(tip.x - box.width / 2, 12, width - box.width - 12)}px`;
    note.style.top = `${tip.y + tip.height + box.height + 16 > window.innerHeight
      ? Math.max(8, tip.y - box.height - 8) : tip.y + tip.height + 8}px`;
  }, [tip]);

  useEffect(() => {
    const down = (e: Event) => {
      byKey.current = false;
      if (!(e.target as Element).closest?.('[data-w],#gl')) hide();
    };
    const key = (e: KeyboardEvent) => {
      byKey.current = true;
      if (e.key === 'Escape') hide();
    };
    // the note goes when the page scrolls, but follows a word reached with the keyboard
    const scroll = () => {
      const word = document.activeElement;
      if (!byKey.current || !word?.hasAttribute('data-w')) return hide();
      const box = word.getBoundingClientRect();
      setTip(old => old && { word: word.getAttribute('data-w')!, x: box.left + box.width / 2, y: box.top, height: box.height });
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    document.addEventListener('scroll', scroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
      document.removeEventListener('scroll', scroll, { capture: true });
    };
  }, [hide]);

  const note = (
    <div id="tip" role="tooltip" ref={element} hidden={!tip}>
      {tip && <><b>{tip.word}</b>{wordMeaning(tip.word)}</>}
    </div>
  );
  return { note, show, showAt, hide };
}
