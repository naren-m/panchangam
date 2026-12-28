// Prints two reports in Markdown for a person to check: the numbers spelled in words, and the word splits that differ.
// It changes nothing. Run: npm run report:verses
import { readFileSync } from 'node:fs';
import { VERSES } from '../src/data/suryaSiddhanta';
import type { BookVerse } from './surya-siddhanta-parser';
import { compareSplit, editorNumbers, spelledNumbers, type Analysis } from './verse-analysis';

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const analysis: Analysis = read('../../texts/surya-siddhanta/analysis.json');
const book: BookVerse[] = read('../src/data/suryaSiddhantaBook.json');
const commas = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, ',');
const list = (items: string[]) => items.join(', ') || '-';

const rows: string[] = [];
const notFound: string[] = [];
const count = { same: 0, differs: 0, none: 0 };
for (const { id, pieces } of analysis.verses) {
  const printed = editorNumbers(book.find(verse => verse.id === id)!);
  const numbers = spelledNumbers(pieces);
  const left = [...printed];
  const same = numbers.map(({ digits }) => {
    const at = left.indexOf(digits);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
  numbers.forEach(({ start, end, digits }, i) => {
    const result = same[i] ? 'same' : left.length > 0 ? 'differs' : 'none';
    count[result]++;
    const editor = { same: 'same', differs: `**differs**: ${left.map(commas).join(' or ')}`, none: 'no figure' }[result];
    rows.push(`| ${id} | ${pieces.slice(start, end).map(([piece]) => piece).join(' ')} | ${commas(digits)} | ${editor} |`);
  });
  if (left.length > 0) notFound.push(`${id}: ${left.map(commas).join('; ')}`);
}

const splits = VERSES
  .map(({ id, words }) => ({ id, ...compareSplit(words, analysis.verses.find(verse => verse.id === id)!.pieces) }))
  .sort((a, b) => b.onlyOurs.length - a.onlyOurs.length || b.onlyTheirs.length - a.onlyTheirs.length);
const total = splits.reduce((sum, { total }) => sum + total, 0);
const differ = splits.reduce((sum, { onlyOurs }) => sum + onlyOurs.length, 0);
const differing = splits.filter(({ onlyOurs, onlyTheirs }) => onlyOurs.length + onlyTheirs.length > 0);

console.log(`## Numbers spelled in words

${rows.length} numbers of three or more number words. ${count.same} are the same as the editor's figure, ${count.differs} are in a verse whose figure differs, and ${count.none} have no figure to compare.

| Verse | Number words | Worked out | Editor's figure |
|---|---|---|---|
${rows.join('\n')}

Editor's figures that no number above matches:

${notFound.map(line => `- ${line}`).join('\n')}

## Word splits that differ

${total - differ} of our ${total} pieces are also in the file. ${splits.length - differing.length} of the ${splits.length} verses have no difference. The other ${differing.length} are here, with the most differences first.

| Verse | Our pieces not in the file | Only in ours | Only in the file |
|---|---|---|---|
${differing.map(({ id, total, onlyOurs, onlyTheirs }) => `| ${id} | ${onlyOurs.length} of ${total} | ${list(onlyOurs)} | ${list(onlyTheirs)} |`).join('\n')}`);
