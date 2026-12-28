// Writes src/data/verseTerms.json from the draft word splits. Run: npm run build:terms (Node 22.18 or later).
import { readFileSync, writeFileSync } from 'node:fs';
import { findTerms, staleVerses } from './verse-analysis.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const analysis = read('../../texts/surya-siddhanta/analysis.json');
const stale = await staleVerses(analysis, read('../src/data/suryaSiddhantaBook.json'));
if (stale.length > 0) throw new Error(`The text has changed since the word splits were made: ${stale.join(', ')}`);

const terms = findTerms(analysis);
writeFileSync(new URL('../src/data/verseTerms.json', import.meta.url),
  `[\n${terms.map(term => JSON.stringify(term)).join(',\n')}\n]\n`);
for (const { name, verses } of terms) console.log(`${name}: ${verses.length} verses`);
