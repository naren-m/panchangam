import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotCheckedNote } from '../common/NotCheckedNote';
import { ORIGIN_NOT_CERTAIN, type NakshatraExplanation, type NameExplanation } from '../../data/nameExplanations';

export interface ExplanationContent {
  entry: NameExplanation | NakshatraExplanation;
  /** Part 3 text from utils/whyThisOne. */
  why: string | null;
}

const isNakshatra = (e: NameExplanation): e is NakshatraExplanation => 'stars' in e;

const STORY_HEADINGS = { god: 'A story about its god', nakshatra: 'A story about these stars' };

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

interface DialogProps extends ExplanationContent {
  onClose: () => void;
}

const ExplanationDialog: React.FC<DialogProps> = ({ entry, why, onClose }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3"
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md outline-none max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-lg bg-white p-4 text-gray-800 shadow-xl break-words"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="text-lg font-bold text-orange-800">Why is it called {entry.name}?</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="shrink-0 rounded border border-gray-300 px-2 py-1 text-sm hover:bg-gray-100"
          >
            Close
          </button>
        </div>

        {!entry.reviewed && <NotCheckedNote />}

        <section className="mt-3">
          <h3 className="font-semibold">What does the word mean?</h3>
          <p className="text-sm">{entry.meaning}</p>
        </section>

        <section className="mt-3">
          <h3 className="font-semibold">What is happening in the sky?</h3>
          <p className="text-sm">{entry.sky}</p>
          {isNakshatra(entry) && (
            <ul className="mt-1 list-disc pl-5 text-sm">
              <li>Stars: {entry.stars}</li>
              <li>Symbol: {entry.symbol}</li>
              <li>Deity: {entry.deity}</li>
            </ul>
          )}
          {entry.verse && (
            <figure className="mt-2 text-sm">
              <blockquote lang="sa">{entry.verse.sanskrit}</blockquote>
              <figcaption className="text-xs text-gray-600">{entry.verse.ref}. In our words: {entry.verse.gloss}</figcaption>
            </figure>
          )}
        </section>

        <section className="mt-3">
          <h3 className="font-semibold">Why this one, now?</h3>
          <p className="text-sm">{why ?? 'There is not enough information on the page to work this out.'}</p>
        </section>

        {entry.fact && (
          <section className="mt-3">
            <h3 className="font-semibold">A fun fact</h3>
            <p className="text-sm">{entry.fact}</p>
          </section>
        )}

        {entry.story && (
          <section className="mt-3">
            <h3 className="font-semibold">
              {entry.storyAbout ? STORY_HEADINGS[entry.storyAbout] : 'The traditional story'}
            </h3>
            <p className="text-sm">{entry.story}</p>
          </section>
        )}

        <p className="mt-3 text-xs text-gray-600">
          Sources: {entry.sources.length > 0 ? entry.sources.join('; ') : ORIGIN_NOT_CERTAIN}
          {entry.storySource && (
            <>
              {'; '}
              <a
                href={entry.storySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline break-words"
              >
                {entry.storySource.label}
              </a>
            </>
          )}
        </p>
      </div>
    </div>,
    document.body,
  );
};

type ExplainableNameProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'content'> & {
  label: string;
  content: ExplanationContent | null;
};

/**
 * A name that is a button; opening it shows the three-part explanation in a dialog.
 * Other button attributes go to the button; `children` replaces the label as its text.
 */
export const ExplainableName: React.FC<ExplainableNameProps> = ({
  label, content, children, className = 'font-bold text-right break-words', ...buttonProps
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (!content) return <>{children ?? label}</>;

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        {...buttonProps}
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`underline decoration-dotted underline-offset-2 ${className}`}
      >
        {children ?? label}
      </button>
      {open && <ExplanationDialog {...content} onClose={close} />}
    </>
  );
};
