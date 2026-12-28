// The eclipse panel's words, ported from docs/prototypes/eclipse/index.html.
import type { ComingEclipse } from '../../services/eclipseApi';
import { sunAndMoon, type StandingPlace } from './eclipseGround';
import { eclipseName, inUmbra, nearNode, shadowAt, type EclipseMoment } from './eclipseMath';
import { tithiName } from './panelText';
import { tithiSlice, type Place } from './skyMath';

const format = (timeZone: string, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(ms);
const percent = (part: number) => `${Math.round(part * 100)}%`;

export interface EclipseWords {
  name: string;
  date: string;
  covered: string;
  why: string;
  home: string;
}

/** The words while time races to the next eclipse. */
export function raceWords(moment: EclipseMoment): EclipseWords {
  const { name, degrees } = nearNode(moment);
  return {
    name: 'Racing ahead',
    date: `The Sun is ${Math.round(degrees)}° from ${name}.`,
    covered: tithiName(tithiSlice(moment.sun, moment.moon)),
    why: degrees < 18
      ? 'The Sun is near a crossing point. This is eclipse season.'
      : 'The Sun is far from both crossing points. New and full Moons pass above or below, with no eclipse.',
    home: 'An eclipse needs two things at once: a new or full Moon, and the Sun close to Rahu or Ketu.',
  };
}

/** `place` is where the disc is seen from: home, or where the person stands. `eclipse.local` is home's. */
export function eclipseWords(eclipse: ComingEclipse, moment: EclipseMoment, place: StandingPlace, home: Place): EclipseWords {
  const { body, kind, local, best_place: city } = eclipse;
  const { name: node } = nearNode(moment);
  const away = place !== home;
  const words = {
    name: eclipseName(eclipse),
    date: format(place.timezone, Date.parse(eclipse.middle), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  };
  const unseen = `It cannot be seen from ${home.name}.${city ? ` It can be seen from ${city.name}.` : ''}`;
  if (body === 'moon') {
    // the Sun is near one point, so the full Moon is at the other
    const opposite = node === 'Rahu' ? 'Ketu' : 'Rahu';
    return {
      ...words,
      covered: `${percent(inUmbra(shadowAt(moment)))} of the Moon is in the Earth's shadow now.`,
      why: `The Moon is full and close to ${opposite}, with the Sun near ${node} on the other side, so it goes through the Earth's shadow.${kind === 'partial' ? ' Only a part of it goes in.' : ''}`,
      home: local.visible ? `You can see at least part of it from ${home.name}.` : unseen,
    };
  }
  return {
    ...words,
    covered: away || local.visible
      ? `From ${place.name}: ${percent(sunAndMoon(moment.sunSeen, moment.moonSeen).covered)} of the Sun is covered now.`
      : `Not over ${place.name}. Stand under the shadow to see it.`,
    why: `The Moon is ${moment.moonLatitude >= 0 ? 'just north' : 'just south'} of the Sun's path, close to ${node}, so at new Moon it passes in front of the Sun.${kind === 'annular' ? ' The Moon is far away and looks small, so a ring of Sun is left.' : ''}`,
    // home's time is always in home's clock, and says so when the person stands somewhere else
    home: local.visible
      ? `You can see it from ${home.name}: ${percent(local.fraction)} covered at most, at ${format(home.timezone, Date.parse(local.middle!), { hour: 'numeric', minute: '2-digit' })}${away ? ` ${home.name} time` : ''}.`
      : unseen,
  };
}

/** The clock over the picture: the place's own on the ground, home's in space. */
export function eclipseClock(place: StandingPlace, ground: boolean, ms: number): string {
  const where = !ground ? `${place.name} time` : place.clock ? `${place.name} (${place.clock} time)` : place.name;
  return `${where}, ${format(place.timezone, ms, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}

/** One line of the coming eclipses, with home's date. */
export function comingWords(eclipse: ComingEclipse, home: Place) {
  return {
    date: format(home.timezone, Date.parse(eclipse.middle), { month: 'short', day: 'numeric', year: 'numeric' }),
    name: eclipseName(eclipse),
    where: eclipse.local.visible ? `Seen from ${home.name}` : eclipse.best_place ? `Best near ${eclipse.best_place.name}` : '',
  };
}
