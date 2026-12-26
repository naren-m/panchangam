// The numbers and rules of chapter 12, worked out. Lengths are in yojanas unless the name says otherwise.

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (rad: number) => (rad * 180) / Math.PI;

/** A nadika is a sixtieth of a day. */
export const NADIKA_MINUTES = 24;
export const nadikasToHours = (nadikas: number) => (nadikas * NADIKA_MINUTES) / 60;

export const YEAR_DAYS = 365.2422;
export const HALF_YEAR_DAYS = YEAR_DAYS / 2;
/** Today: days from the March equinox to the September equinox. */
export const NORTHERN_HALF_DAYS = 186.4;
/** Today: days from one new moon to the next. */
export const SYNODIC_MONTH_DAYS = 29.53059;
export const FORTNIGHT_DAYS = SYNODIC_MONTH_DAYS / 2;

export const SIGN_DEGREES = 360 / 12;
export const NAKSHATRA_MINUTES = (360 * 60) / 27;

/** Verse 12.68: the tropics are a fifteenth of the circle from the equator. */
export const BOOK_TROPIC_DEGREES = 360 / 15;
/** Verse 12.75: one degree of an orbit. */
export const degreeLength = (orbit: number) => orbit / 360;

/** Verse 1.59: the Earth is 1600 yojanas across, and its circle is the root of ten times that squared. */
export const EARTH_DIAMETER = 1600;
export const EARTH_CIRCUMFERENCE = Math.sqrt(10 * EARTH_DIAMETER ** 2);
/** Today: the Earth's circle at the equator, and the tilt of its axis. */
export const MODERN_CIRCUMFERENCE_KM = 40075;
export const MODERN_OBLIQUITY = 23.44;
/** Verse 2.28: the sine of the greatest declination is 1397, on a radius of 3438. */
export const BOOK_OBLIQUITY = degrees(Math.asin(1397 / 3438));

export const yojanasForDegrees = (angle: number) => (EARTH_CIRCUMFERENCE * angle) / 360;
export const kmForDegrees = (angle: number) => (MODERN_CIRCUMFERENCE_KM * angle) / 360;

/** How far north or south of the equator the Sun is, at this many degrees along its path. */
export const declinationAt = (longitude: number, obliquity: number) =>
  degrees(Math.asin(Math.sin(radians(obliquity)) * Math.sin(radians(longitude))));

/** The latitude where the Sun at this longitude only just fails to set, or to rise. */
export const darkLatitude = (longitude: number, obliquity: number) => 90 - declinationAt(longitude, obliquity);

export const colatitude = (latitude: number) => 90 - latitude;

/** From sunrise to sunset, for the centre of the Sun and with no bending of light by the air. */
export const dayNadikas = (latitude: number, declination: number) =>
  30 + degrees(Math.asin(Math.tan(radians(latitude)) * Math.tan(radians(declination)))) / 3;

/** Verses 1.29 to 1.33: trips around the sky in one great age. */
export const TRIPS = {
  sun: 4_320_000,
  moon: 57_753_336,
  mercury: 17_937_060,
  venus: 7_022_376,
  mars: 2_296_832,
  jupiter: 364_220,
  saturn: 146_568,
  moonApogee: 488_203,
  node: 232_238,
};
/** Verse 1.37. */
export const CIVIL_DAYS = 1_577_917_828;
/** A kalpa is a thousand great ages. */
const AGES_IN_KALPA = 1000;

/** Verse 12.85. */
export const MOON_ORBIT = 324_000;
/** Verse 12.81. */
export const SKY_ORBIT = MOON_ORBIT * TRIPS.moon * AGES_IN_KALPA;
/** Verse 12.82. */
export const orbitOf = (trips: number) => SKY_ORBIT / (trips * AGES_IN_KALPA);
export const DAILY_YOJANAS = SKY_ORBIT / (CIVIL_DAYS * AGES_IN_KALPA);
/** Verse 12.80: sixty times the Sun's orbit. */
export const STAR_ORBIT = 60 * orbitOf(TRIPS.sun);
/** Verse 12.83: minutes of arc a day. */
export const dailyMinutes = (trips: number) => (DAILY_YOJANAS * MOON_ORBIT) / orbitOf(trips) / 15;
/** Days for one trip around the sky. */
export const periodDays = (trips: number) => CIVIL_DAYS / trips;
/** Verse 12.84: height above the Earth's surface. */
export const heightAbove = (orbit: number) => ((orbit * EARTH_DIAMETER) / EARTH_CIRCUMFERENCE - EARTH_DIAMETER) / 2;
/** Distance from the Earth's centre, counted in half-widths of the Earth. */
export const earthRadii = (orbit: number) => orbit / EARTH_CIRCUMFERENCE;

/** Verse 12.31: from the farthest to the nearest. */
export const ORBIT_ORDER = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'] as const;

/** Verses 12.78 and 12.79: seven lords, stepping down (+) or up (-) through the orbits. */
export const lordsFrom = (first: (typeof ORBIT_ORDER)[number], step: number): string[] =>
  ORBIT_ORDER.map((_, i) => ORBIT_ORDER[(((ORBIT_ORDER.indexOf(first) + i * step) % 7) + 7) % 7]);
