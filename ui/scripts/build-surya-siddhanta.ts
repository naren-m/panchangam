// Writes src/data/suryaSiddhantaBook.json from the text files. Run: npm run build:book (Node 22.18 or later).
import { readFileSync, writeFileSync } from 'node:fs';
import { buildBook } from './surya-siddhanta-parser.ts';

const texts = new URL('../../texts/surya-siddhanta/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, texts), 'utf8');
const chapters = Array.from({ length: 14 }, (_, i) => read(`chapter-${String(i + 1).padStart(2, '0')}.wiki`));
const verses = buildBook(chapters, JSON.parse(read('source.json')));

// One verse a line, so a change to the text shows as a change to that verse.
const json = `[\n${verses.map(verse => JSON.stringify(verse)).join(',\n')}\n]\n`;
writeFileSync(new URL('../src/data/suryaSiddhantaBook.json', import.meta.url), json);
console.log(`Wrote ${verses.length} verses.`);
