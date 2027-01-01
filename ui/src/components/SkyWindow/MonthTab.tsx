// The Month tab: the lunar month and its Aditya, the season, and the Sun's next change of rashi (#301).
import { ADITYAS, ADITYAS_SOURCE, ASHTANGA, EXTRA_MONTH, OBSERVANCES, SEASONS } from '../../data/dinakarma';
import { MASAS, masaName } from './almanac';
import { AshtangaCredit, OldTextLabel, OldVerses } from './OldVerses';
import { clockText } from './panelText';
import { monthAhead, type RightNow } from './rightNow';
import { RASHIS } from './skyMath';

const WEEK = 7 * 86_400_000;
/** How many of the season's lines show before "All the verses". */
const FIRST_LINES = 4;
/** Ashtanga Hridayam, Sutrasthana 13.33 names Chaitra, Shravana and Kartika. */
const NAMED_MONTHS = [0, 4, 7];

interface MonthTabProps {
  timeZone: string;
  now: number;
  facts: RightNow;
  onGo: (ms: number) => void;
}

export function MonthTab({ timeZone, now, facts: { masa }, onGo }: MonthTabProps) {
  const { season, next, sankranti } = monthAhead(masa, now);
  const { name, means } = SEASONS[season.index];
  const verses = ASHTANGA.seasons[name];
  const date = (ms: number) => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(ms);
  const dateAndTime = (ms: number) => `${date(ms)}, ${clockText(timeZone, ms, ms)}`;
  const shifting = now > season.end - WEEK;
  const [from, to] = sankranti.holy;

  return (
    <>
      <h2>{masaName(masa)}</h2>
      <p>
        This month's Surya is <b>{ADITYAS[masa.index].name}</b>. The next month, {masaName(next)}, begins after Amavasya on {date(masa.end)}.
      </p>
      <ul>{(masa.adhika ? EXTRA_MONTH : OBSERVANCES[masa.index]).map(line => <li key={line}>{line}</li>)}</ul>
      <p className="cap">Common custom. These still need a source.</p>
      <details>
        <summary>All twelve Adityas</summary>
        <ol className="adityas">
          {ADITYAS.map((aditya, i) => (
            <li key={aditya.name} aria-current={i === masa.index || undefined}>
              <b>{aditya.name}</b>{MASAS[i]}<small>12.11.{aditya.verse}</small>
            </li>
          ))}
        </ol>
        <p className="cap">The small numbers are verses of the Bhagavata Purana.</p>
      </details>

      <h2>{name}, {means}</h2>
      <p>What the Ashtanga Hridayam says for this season:</p>
      <ul>
        {verses.filter(({ treatment }) => !treatment).slice(0, FIRST_LINES)
          .map(({ verse, meaning }) => <li key={verse}>{meaning} <span className="cap">{verse}</span></li>)}
      </ul>
      <details>
        <summary>All the verses for this season</summary>
        <OldTextLabel />
        <OldVerses verses={[...verses, ...(NAMED_MONTHS.includes(masa.index) ? [ASHTANGA.namedMonths] : []), ...ASHTANGA.seasonRule]} />
      </details>

      <h3>When the season shifts</h3>
      <p>
        {shifting ? 'We are in the changeover now. It' : 'The changeover'} runs from {date(season.end - WEEK)} to {date(season.end + WEEK)}.
        Let go of the old routine and take up the new one step by step.
      </p>
      <details>
        <summary>The verses on ritu-sandhi</summary>
        <OldVerses verses={ASHTANGA.rituSandhi} />
      </details>

      <h3>When the Sun changes rashi</h3>
      <p>
        The Sun {now < sankranti.at ? 'enters' : 'entered'} {RASHIS[sankranti.rashi]} on {date(sankranti.at)} at
        about {clockText(timeZone, sankranti.at, sankranti.at)}. By the Surya Siddhanta (<a href="#book-14-11">14.11</a>), the holy time
        is {dateAndTime(from)} to {dateAndTime(to)}. Custom: bathing, tarpana, japa, giving.
      </p>
      <div className="times">
        <button type="button" onClick={() => onGo(sankranti.at)}>
          <span className="at">{new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(sankranti.at)}</span>
          <b>See the sky at that moment</b>
        </button>
      </div>
      <details>
        <summary>Where this comes from</summary>
        <p className="cap">
          Aditya names: <a href={ADITYAS_SOURCE}>Bhagavata Purana 12.11</a>. Months start after Amavasya. <AshtangaCredit /> It goes by
          season, not by month. The monthly observances are common custom and still need a source.
        </p>
      </details>
    </>
  );
}
