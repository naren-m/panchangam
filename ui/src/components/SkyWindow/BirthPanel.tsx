// The panel's parts for a birth sky (#246): choosing whose, and the day's list when the time is not known.
import { useEffect, useRef, useState } from 'react';
import type { SavedBirthdays } from '../../hooks/useBirthdays';
import type { SavedPerson } from '../../services/birthdayStorage';
import { PersonForm } from '../Birthdays/PersonForm';
import { moonDay, type BirthSky, type Stay } from './birthSky';
import { clockText } from './panelText';
import type { SkyMoment } from './skyMath';
import { Word } from './SkyPanel';
import type { useTip } from './useTip';

interface MoonThatDayProps {
  birth: BirthSky;
  moments: SkyMoment[];
  tip: ReturnType<typeof useTip>;
}

/** Without a birth moment: every nakshatra and rashi the Moon was in that day, and when each changed. */
export function MoonThatDay({ birth, moments, tip }: MoonThatDayProps) {
  const found = moonDay(moments, birth.day);
  const { timezone } = birth.place, { start, end } = birth.day;
  const clock = (ms: number) => clockText(timezone, ms, start);
  const when = ({ from, to }: Stay) => {
    if (from === start && to === end) return 'all day';
    if (from === start) return `until ${clock(to)}`;
    return to === end ? `from ${clock(from)}` : `from ${clock(from)} to ${clock(to)}`;
  };
  const list = (stays: Stay[]) => stays.map(stay => (
    <div key={stay.from}><Word word={stay.name} tip={tip} />, {when(stay)}</div>
  ));
  return (
    <div id="that-day">
      <h2>Where the Moon was that day</h2>
      {found && (
        <dl id="facts">
          <dt>Nakshatra</dt><dd>{list(found.nakshatras)}</dd>
          <dt>Moon's rashi</dt><dd>{list(found.rashis)}</dd>
        </dl>
      )}
      {found && (
        <p className="note">
          {found.nakshatras.length + found.rashis.length === 2
            ? 'The Moon stayed in both all day, so they are right for any birth time.'
            : 'The Moon keeps moving, so only the birth time can tell which one it was in at the birth.'}
        </p>
      )}
    </div>
  );
}

interface BirthChooserProps {
  saved: SavedBirthdays;
  /** The person whose time is to be added or corrected; the form opens with what is known. */
  editing: SavedPerson | null;
  onEditingDone: () => void;
  onChoose: (person: SavedPerson) => void;
}

/** The "Birth sky" button, with the saved people and the Birthdays page's own form for a new one. */
export function BirthChooser({ saved: { people, loadError, save }, editing, onEditingDone, onChoose }: BirthChooserProps) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const showForm = Boolean(editing) || (open && (adding || people.length === 0));

  useEffect(() => {
    if (!editing) return;
    form.current?.scrollIntoView?.({ block: 'start' });
    form.current?.querySelector<HTMLInputElement>('input[type=time]')?.focus({ preventScroll: true });
  }, [editing]);

  const show = (opened: boolean) => {
    setOpen(opened);
    setAdding(false);
    setProblem(null);
    onEditingDone();
  };
  const choose = (person: SavedPerson) => {
    show(false);
    onChoose(person);
  };
  const submit = (person: SavedPerson) => {
    const failure = save(editing ? people.map(old => (old.id === person.id ? person : old)) : [...people, person]);
    setProblem(failure);
    if (!failure) choose(person);
    return !failure;
  };

  return (
    <div className="birth">
      <button type="button" ref={opener} aria-expanded={open || showForm} aria-controls="birth-choice"
        onClick={() => show(!(open || showForm))}>Birth sky</button>
      <div id="birth-choice" hidden={!open && !showForm} ref={form}>
        {open && !editing && people.length > 0 && (
          <ul aria-label="Whose birth sky">
            {people.map(person => (
              <li key={person.id}><button type="button" onClick={() => choose(person)}>{person.name}</button></li>
            ))}
            <li><button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>Someone new</button></li>
          </ul>
        )}
        {[loadError, problem].map(text => text && <p key={text} role="alert">{text}</p>)}
        {showForm && (
          <>
            <PersonForm key={editing?.id ?? 'new'} person={editing} disabled={loadError !== null}
              onSubmit={submit} onCancel={() => { show(false); opener.current?.focus(); }} />
            <p className="note">Saved on this device only. The name stays here.</p>
          </>
        )}
      </div>
    </div>
  );
}
