// Bright stars for the sky pictures. Positions are J2000, in degrees.
// Credits: positions from Wikidata (CC0) and PyEphem's star list (MIT).

export interface Star {
  name: string;
  ra: number;
  dec: number;
  magnitude: number;
}

export interface NakshatraStar extends Star {
  /** 1 to 27. */
  number: number;
  nakshatra: string;
  /** Where the position was checked, to within 0.01°. */
  source: 'Wikidata' | 'PyEphem';
}

/** One main star for each nakshatra. Traditions differ, so the choice of star is not checked yet. */
export const NAKSHATRA_STARS: NakshatraStar[] = [
  { number: 1, nakshatra: 'Ashwini', name: 'Sheratan', ra: 28.661, dec: 20.808, magnitude: 2.65, source: 'Wikidata' },
  { number: 2, nakshatra: 'Bharani', name: 'Bharani (41 Arietis)', ra: 42.496, dec: 27.261, magnitude: 3.59, source: 'Wikidata' },
  { number: 3, nakshatra: 'Krittika', name: 'Alcyone', ra: 56.871, dec: 24.105, magnitude: 2.85, source: 'PyEphem' },
  { number: 4, nakshatra: 'Rohini', name: 'Aldebaran', ra: 68.980, dec: 16.509, magnitude: 0.87, source: 'PyEphem' },
  { number: 5, nakshatra: 'Mrigashira', name: 'Meissa', ra: 83.784, dec: 9.934, magnitude: 3.66, source: 'Wikidata' },
  { number: 6, nakshatra: 'Ardra', name: 'Betelgeuse', ra: 88.793, dec: 7.407, magnitude: 0.45, source: 'PyEphem' },
  { number: 7, nakshatra: 'Punarvasu', name: 'Pollux', ra: 116.329, dec: 28.026, magnitude: 1.16, source: 'PyEphem' },
  { number: 8, nakshatra: 'Pushya', name: 'Asellus Australis (Delta Cancri)', ra: 131.171, dec: 18.154, magnitude: 3.94, source: 'Wikidata' },
  { number: 9, nakshatra: 'Ashlesha', name: 'Ashlesha (Epsilon Hydrae)', ra: 131.694, dec: 6.419, magnitude: 3.38, source: 'Wikidata' },
  { number: 10, nakshatra: 'Magha', name: 'Regulus', ra: 152.093, dec: 11.967, magnitude: 1.36, source: 'PyEphem' },
  { number: 11, nakshatra: 'Purva Phalguni', name: 'Zosma', ra: 168.526, dec: 20.524, magnitude: 2.53, source: 'Wikidata' },
  { number: 12, nakshatra: 'Uttara Phalguni', name: 'Denebola', ra: 177.265, dec: 14.572, magnitude: 2.14, source: 'PyEphem' },
  { number: 13, nakshatra: 'Hasta', name: 'Algorab', ra: 187.465, dec: -16.515, magnitude: 2.94, source: 'Wikidata' },
  { number: 14, nakshatra: 'Chitra', name: 'Spica', ra: 201.298, dec: -11.161, magnitude: 0.98, source: 'PyEphem' },
  { number: 15, nakshatra: 'Swati', name: 'Arcturus', ra: 213.915, dec: 19.182, magnitude: -0.05, source: 'PyEphem' },
  { number: 16, nakshatra: 'Vishakha', name: 'Zubenelgenubi', ra: 222.720, dec: -16.042, magnitude: 2.75, source: 'PyEphem' },
  { number: 17, nakshatra: 'Anuradha', name: 'Dschubba', ra: 240.084, dec: -22.622, magnitude: 2.32, source: 'Wikidata' },
  { number: 18, nakshatra: 'Jyeshtha', name: 'Antares', ra: 247.352, dec: -26.432, magnitude: 1.06, source: 'PyEphem' },
  { number: 19, nakshatra: 'Mula', name: 'Shaula', ra: 263.402, dec: -37.104, magnitude: 1.62, source: 'PyEphem' },
  { number: 20, nakshatra: 'Purva Ashadha', name: 'Kaus Media', ra: 275.249, dec: -29.828, magnitude: 2.67, source: 'Wikidata' },
  { number: 21, nakshatra: 'Uttara Ashadha', name: 'Nunki', ra: 283.816, dec: -26.297, magnitude: 2.05, source: 'PyEphem' },
  { number: 22, nakshatra: 'Shravana', name: 'Altair', ra: 297.696, dec: 8.868, magnitude: 0.76, source: 'PyEphem' },
  { number: 23, nakshatra: 'Dhanishta', name: 'Rotanev', ra: 309.387, dec: 14.595, magnitude: 3.63, source: 'Wikidata' },
  { number: 24, nakshatra: 'Shatabhisha', name: 'Hydor (Lambda Aquarii)', ra: 343.154, dec: -7.580, magnitude: 3.79, source: 'Wikidata' },
  { number: 25, nakshatra: 'Purva Bhadrapada', name: 'Markab', ra: 346.190, dec: 15.205, magnitude: 2.49, source: 'PyEphem' },
  { number: 26, nakshatra: 'Uttara Bhadrapada', name: 'Algenib', ra: 3.309, dec: 15.184, magnitude: 2.83, source: 'PyEphem' },
  { number: 27, nakshatra: 'Revati', name: 'Revati (Zeta Piscium)', ra: 18.434, dec: 7.575, magnitude: 5.19, source: 'Wikidata' },
];

/** From PyEphem's star list. */
export const BACKGROUND_STARS: Star[] = [
  { name: 'Sirius', ra: 101.29, dec: -16.72, magnitude: -1.4 },
  { name: 'Canopus', ra: 95.99, dec: -52.70, magnitude: -0.6 },
  { name: 'Rigil Kentaurus', ra: 219.90, dec: -60.83, magnitude: 0.0 },
  { name: 'Vega', ra: 279.23, dec: 38.78, magnitude: 0.0 },
  { name: 'Capella', ra: 79.17, dec: 46.00, magnitude: 0.1 },
  { name: 'Rigel', ra: 78.63, dec: -8.20, magnitude: 0.2 },
  { name: 'Procyon', ra: 114.83, dec: 5.22, magnitude: 0.4 },
  { name: 'Achernar', ra: 24.43, dec: -57.24, magnitude: 0.5 },
  { name: 'Agena', ra: 210.96, dec: -60.37, magnitude: 0.6 },
  { name: 'Acrux', ra: 186.65, dec: -63.10, magnitude: 0.8 },
  { name: 'Fomalhaut', ra: 344.41, dec: -29.62, magnitude: 1.2 },
  { name: 'Deneb', ra: 310.36, dec: 45.28, magnitude: 1.2 },
  { name: 'Mimosa', ra: 191.93, dec: -59.69, magnitude: 1.2 },
  { name: 'Adara', ra: 104.66, dec: -28.97, magnitude: 1.5 },
  { name: 'Castor', ra: 113.65, dec: 31.89, magnitude: 1.6 },
  { name: 'Gacrux', ra: 187.79, dec: -57.11, magnitude: 1.6 },
  { name: 'Bellatrix', ra: 81.28, dec: 6.35, magnitude: 1.6 },
  { name: 'Elnath', ra: 81.57, dec: 28.61, magnitude: 1.6 },
  { name: 'Miaplacidus', ra: 138.30, dec: -69.72, magnitude: 1.7 },
  { name: 'Alnilam', ra: 84.05, dec: -1.20, magnitude: 1.7 },
  { name: 'Alnair', ra: 332.06, dec: -46.96, magnitude: 1.7 },
  { name: 'Alnitak', ra: 85.19, dec: -1.94, magnitude: 1.7 },
  { name: 'Alioth', ra: 193.51, dec: 55.96, magnitude: 1.8 },
  { name: 'Kaus Australis', ra: 276.04, dec: -34.38, magnitude: 1.8 },
  { name: 'Mirfak', ra: 51.08, dec: 49.86, magnitude: 1.8 },
  { name: 'Dubhe', ra: 165.93, dec: 61.75, magnitude: 1.8 },
  { name: 'Wezen', ra: 107.10, dec: -26.39, magnitude: 1.8 },
  { name: 'Alcaid', ra: 206.89, dec: 49.31, magnitude: 1.9 },
  { name: 'Avior', ra: 125.63, dec: -59.51, magnitude: 1.9 },
  { name: 'Menkalinan', ra: 89.88, dec: 44.95, magnitude: 1.9 },
  { name: 'Atria', ra: 252.17, dec: -69.03, magnitude: 1.9 },
  { name: 'Alhena', ra: 99.43, dec: 16.40, magnitude: 1.9 },
  { name: 'Peacock', ra: 306.41, dec: -56.74, magnitude: 1.9 },
  { name: 'Polaris', ra: 37.95, dec: 89.26, magnitude: 2.0 },
  { name: 'Mirzam', ra: 95.67, dec: -17.96, magnitude: 2.0 },
  { name: 'Alphard', ra: 141.90, dec: -8.66, magnitude: 2.0 },
  { name: 'Algieba', ra: 154.99, dec: 19.84, magnitude: 2.0 },
  { name: 'Hamal', ra: 31.79, dec: 23.46, magnitude: 2.0 },
  { name: 'Diphda', ra: 10.90, dec: -17.99, magnitude: 2.0 },
  { name: 'Menkent', ra: 211.67, dec: -36.37, magnitude: 2.1 },
  { name: 'Alpheratz', ra: 2.10, dec: 29.09, magnitude: 2.1 },
  { name: 'Kochab', ra: 222.68, dec: 74.16, magnitude: 2.1 },
  { name: 'Mirach', ra: 17.43, dec: 35.62, magnitude: 2.1 },
  { name: 'Saiph', ra: 86.94, dec: -9.67, magnitude: 2.1 },
  { name: 'Rasalhague', ra: 263.73, dec: 12.56, magnitude: 2.1 },
  { name: 'Algol', ra: 47.04, dec: 40.96, magnitude: 2.1 },
  { name: 'Almach', ra: 30.97, dec: 42.33, magnitude: 2.1 },
  { name: 'Naos', ra: 120.90, dec: -40.00, magnitude: 2.2 },
  { name: 'Alphecca', ra: 233.67, dec: 26.71, magnitude: 2.2 },
  { name: 'Mizar', ra: 200.98, dec: 54.93, magnitude: 2.2 },
  { name: 'Sadr', ra: 305.56, dec: 40.26, magnitude: 2.2 },
  { name: 'Suhail', ra: 137.00, dec: -43.43, magnitude: 2.2 },
  { name: 'Eltanin', ra: 269.15, dec: 51.49, magnitude: 2.2 },
  { name: 'Schedar', ra: 10.13, dec: 56.54, magnitude: 2.2 },
  { name: 'Mintaka', ra: 83.00, dec: -0.30, magnitude: 2.2 },
  { name: 'Caph', ra: 2.29, dec: 59.15, magnitude: 2.3 },
  { name: 'Merak', ra: 165.46, dec: 56.38, magnitude: 2.3 },
  { name: 'Izar', ra: 221.25, dec: 27.07, magnitude: 2.4 },
  { name: 'Enif', ra: 326.05, dec: 9.88, magnitude: 2.4 },
  { name: 'Ankaa', ra: 6.57, dec: -42.31, magnitude: 2.4 },
  { name: 'Phecda', ra: 178.46, dec: 53.69, magnitude: 2.4 },
  { name: 'Sabik', ra: 257.59, dec: -15.72, magnitude: 2.4 },
  { name: 'Scheat', ra: 345.94, dec: 28.08, magnitude: 2.4 },
  { name: 'Alderamin', ra: 319.64, dec: 62.59, magnitude: 2.5 },
  { name: 'Menkar', ra: 45.57, dec: 4.09, magnitude: 2.5 },
  { name: 'Arneb', ra: 83.18, dec: -17.82, magnitude: 2.6 },
  { name: 'Gienah Corvi', ra: 183.95, dec: -17.54, magnitude: 2.6 },
  { name: 'Unukalhai', ra: 236.07, dec: 6.43, magnitude: 2.6 },
  { name: 'Tarazed', ra: 296.56, dec: 10.61, magnitude: 2.7 },
  { name: 'Cebalrai', ra: 265.87, dec: 4.57, magnitude: 2.8 },
  { name: 'Rasalgethi', ra: 258.66, dec: 14.39, magnitude: 2.8 },
  { name: 'Nihal', ra: 82.06, dec: -20.76, magnitude: 2.8 },
  { name: 'Vindemiatrix', ra: 195.54, dec: 10.96, magnitude: 2.9 },
  { name: 'Acamar', ra: 44.57, dec: -40.30, magnitude: 2.9 },
  { name: 'Sadalmelik', ra: 331.45, dec: -0.32, magnitude: 3.0 },
  { name: 'Zaurak', ra: 59.51, dec: -13.51, magnitude: 3.0 },
];
