import { describe, expect, it } from 'vitest';
import type { ComingEclipse } from '../../services/eclipseApi';
import type { SkySnapshot } from '../../services/skyViewApi';
import { cityPlace, type StandingPlace } from './eclipseGround';
import { toEclipseMoment, type EclipseMoment } from './eclipseMath';
import { comingWords, eclipseClock, eclipseWords, raceWords } from './eclipseText';
import fixture from './eclipses.fixture.json';
import { PLACES, type Place } from './skyMath';

const [home] = PLACES;
const coming = fixture.coming.Milpitas as ComingEclipse[];
const eclipse = (day: string) => coming.find(e => e.middle.startsWith(day))!;
const sky = (snapshot: unknown, place = home) => toEclipseMoment(snapshot as SkySnapshot, place);
const middleSky = (day: keyof typeof fixture.skies) => sky(fixture.skies[day][1]);
const best = (day: string) => cityPlace(eclipse(day).best_place!, home);
const luxor = best('2027-08-02');

describe('the words of an eclipse', () => {
  it.each<[string, ComingEclipse, EclipseMoment, StandingPlace, object, Place?]>([
    ['a ring of Sun, not seen from home', eclipse('2027-02-06'), middleSky('2027-02-06'), home, {
      name: 'Ring eclipse of the Sun', date: 'Saturday, February 6, 2027',
      covered: 'Not over Milpitas. Stand under the shadow to see it.',
      why: "The Moon is just south of the Sun's path, close to Rahu, so at new Moon it passes in front of the Sun. The Moon is far away and looks small, so a ring of Sun is left.",
      home: 'It cannot be seen from Milpitas. It can be seen from Accra.',
    }],
    ['a total Sun, from the place that sees it', eclipse('2027-08-02'), sky(fixture.ground[1].steps[3].sky, luxor), luxor, {
      name: 'Total eclipse of the Sun', date: 'Monday, August 2, 2027', covered: 'From Luxor: 100% of the Sun is covered now.',
      why: "The Moon is just north of the Sun's path, close to Ketu, so at new Moon it passes in front of the Sun.",
      home: 'It cannot be seen from Milpitas. It can be seen from Luxor.',
    }],
    ['a part of the Sun, seen from home', eclipse('2029-01-14'), sky(fixture.ground[2].steps[2].sky), home, {
      name: 'Partial eclipse of the Sun', covered: 'From Milpitas: 50% of the Sun is covered now.',
      home: 'You can see it from Milpitas: 56% covered at most, at 8:22 AM.',
    }],
    ['the same, from somewhere else: the time stays home\'s and says so', eclipse('2029-01-14'), sky(fixture.ground[2].steps[2].sky), luxor, {
      home: 'You can see it from Milpitas: 56% covered at most, at 8:22 AM Milpitas time.',
    }],
    ['the place the person stands in, when it has become home', {
      ...eclipse('2028-07-22'), local: { visible: true, fraction: 1, middle: '2028-07-22T04:02:00Z' },
    }, middleSky('2027-08-02'), best('2028-07-22'), {
      home: 'You can see it from Sydney: 100% covered at most, at 2:02 PM.',
    }, PLACES.find(p => p.name === 'Sydney')],
    ['a red Moon, seen from home', eclipse('2028-12-31'), middleSky('2028-12-31'), home, {
      name: 'Total eclipse of the Moon', date: 'Sunday, December 31, 2028', covered: "100% of the Moon is in the Earth's shadow now.",
      // the Sun is near Rahu, so the Moon is at Ketu
      why: "The Moon is full and close to Ketu, with the Sun near Rahu on the other side, so it goes through the Earth's shadow.",
      home: 'You can see at least part of it from Milpitas.',
    }],
    ['a part of the Moon, not seen from home', eclipse('2028-07-06'), { ...middleSky('2028-12-31'), rahu: 100 }, home, {
      name: 'Partial eclipse of the Moon',
      why: "The Moon is full and close to Rahu, with the Sun near Ketu on the other side, so it goes through the Earth's shadow. Only a part of it goes in.",
      home: 'It cannot be seen from Milpitas. It can be seen from Hyderabad.',
    }],
    ['one that no city sees', { ...eclipse('2027-02-06'), best_place: undefined }, middleSky('2027-02-06'), home, {
      home: 'It cannot be seen from Milpitas.',
    }],
  ])('%s', (_, one, moment, place, words, at = home) => {
    expect(eclipseWords(one, moment, place, at)).toMatchObject(words);
  });

  it.each([
    [335, 'The Sun is 15° from Rahu.', 'This is eclipse season.'],
    [50, 'The Sun is 90° from ', 'The Sun is far from both crossing points.'],
  ])('while time races with the Sun at %s°', (sun, date, why) => {
    const words = raceWords({ ...middleSky('2027-02-06'), sun, rahu: 320 });
    expect(words.name).toBe('Racing ahead');
    expect(words.date).toContain(date);
    expect(words.why).toContain(why);
  });

  it.each<[string, StandingPlace, boolean, string]>([
    ['space: home\'s clock', home, false, 'Milpitas time, Mon, Aug 2, 2027, 3:05 AM'],
    ['the ground: the place\'s clock', luxor, true, 'Luxor, Mon, Aug 2, 2027, 1:05 PM'],
    ['a city with no known zone: home\'s clock, and it says so', cityPlace({ name: 'Quito', latitude: -.18, longitude: -78.47 }, home), true,
      'Quito (Milpitas time), Mon, Aug 2, 2027, 3:05 AM'],
  ])('the clock in %s', (_, place, ground, words) => {
    expect(eclipseClock(place, ground, Date.parse('2027-08-02T10:05:00Z'))).toBe(words);
  });

  it.each([
    ['Milpitas', ['Best near Accra', 'Best near Luxor', 'Seen from Milpitas']],
    ['Hyderabad', ['Best near Accra', 'Seen from Hyderabad']],
  ] as const)('the coming eclipses for %s', (name, where) => {
    const place = PLACES.find(p => p.name === name)!;
    const list = (fixture.coming[name] as ComingEclipse[]).map(e => comingWords(e, place));
    expect(list).toHaveLength(8);
    expect(list.slice(0, where.length).map(l => l.where)).toEqual(where);
    expect(list[1]).toMatchObject({ date: 'Aug 2, 2027', name: 'Total eclipse of the Sun' });
    // the same moment is already the next day in India
    expect(list[7].date).toBe('Jan 14, 2029');
  });

  it('says nothing of a place when no city sees it', () => {
    expect(comingWords({ ...coming[0], best_place: undefined }, home).where).toBe('');
  });
});
