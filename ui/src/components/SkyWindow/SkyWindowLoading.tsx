// What the first page shows while the sky window's code, three.js included, is on its way (#211).
// Nothing here may import three.js, or the wait comes back.
import { popularLocations } from '../../services/locationData';
import { useLook } from './useLook';
import './SkyWindow.css';

/** The way to the calendar, whose view switcher opens every other page. */
export function OtherPages() {
  return (
    <nav className="pages" aria-label="Other pages">
      <a href="#calendar" onClick={() => window.scrollTo?.(0, 0)}>Calendar and other pages</a>
    </nav>
  );
}

/** The last note, with the credits. The eclipse view also says what it draws differently, and warns about the Sun. */
export function Note({ eclipse = false }: { eclipse?: boolean }) {
  return (
    <p className="note">
      {eclipse && (
        <>
          In the eclipse view the Moon's path is drawn much steeper than its real 5°, and distances are squeezed, but the
          sizes of the Earth, the Moon and the shadows are right. Very faint eclipses, where the Moon only meets the edge
          of the shadow, are left out. Never look at the Sun without eclipse glasses.{' '}
        </>
      )}
      Sun and Moon use modern positions, and nakshatras use the Lahiri ayanamsa. Sizes and distances are not to
      scale, and the Moon and Sun are drawn much bigger than they look. Sanskrit text:{' '}
      <a href="https://sa.wikisource.org/wiki/सूर्यसिद्धान्तः">Sanskrit Wikisource</a>, CC BY-SA 4.0. Stars and star lines: d3-celestial,
      © 2015 Olaf Frohn, BSD licence. Coastlines: Natural Earth.
    </p>
  );
}

export function SkyWindowLoading() {
  const { look } = useLook();
  const { name, timezone } = popularLocations[0];
  const city = name.split(',')[0];
  const now = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(Date.now());

  return (
    <main className="sky-window" data-look={look}>
      <section id="stage" aria-label="Sky picture">
        <div className="head">
          <h1>The sky above {city}</h1>
          <p id="when">{city}, {now} (now)</p>
        </div>
        <p id="err" role="status">Loading the sky picture…</p>
      </section>
      <section className="panel">
        <h2>What the Surya Siddhanta says</h2>
        <p>Loading today's tithi, nakshatra and verses…</p>
        <OtherPages />
        <Note />
      </section>
    </main>
  );
}
