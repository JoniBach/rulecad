// The table of the kit's rule sets in packages/rules/README.md, written from the set files by the list cad rules list
// gives (packages/cad/lib/sheet.mjs setTable), so it cannot fall behind them: a set added, removed or given more rules
// changes it. packages/cad/test/rules-list.test.mjs fails while the README's table differs from what this writes.
//
//   node scripts/rules-table.mjs           writes the table into the README, between its two markers
//   node scripts/rules-table.mjs --check   says whether the README's table is as the files give it (exit 1 if not)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTable } from '../packages/cad/lib/sheet.mjs';

export const README = fileURLToPath(new URL('../packages/rules/README.md', import.meta.url));
const START = '<!-- sets: written by node scripts/rules-table.mjs from the set files; do not edit by hand -->',
  END = '<!-- /sets -->';

/** The table as the set files give it. @returns {string} */
export const written = () => setTable();

/** The table in a README's text, between its markers, or null when it has none. @param {string} text @returns {string | null} */
export function tableIn(text) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  return a < 0 || b < a ? null : t.slice(a + START.length, b).trim();
}

/** A README's text with its table written afresh. @param {string} text @returns {string} */
export function withTable(text) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${README} has no ${START} … ${END} markers to write the table between`);
  return `${t.slice(0, a + START.length)}\n${written()}\n${t.slice(b)}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const text = fs.readFileSync(README, 'utf8');
  if (process.argv.includes('--check')) {
    const same = tableIn(text) === written();
    console.log(
      same
        ? 'the README lists every rule set as its file has it'
        : "the README's table is stale: run node scripts/rules-table.mjs",
    );
    process.exitCode = same ? 0 : 1;
  } else {
    fs.writeFileSync(README, withTable(text));
    console.log(`wrote the table of ${written().split('\n').length - 2} rule sets into ${README}`);
  }
}
