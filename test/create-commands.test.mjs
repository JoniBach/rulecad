// Every `npm create rulecad` command in the documents puts -- before its first option. npm 7 and later keep an option
// given before -- for themselves, so `npm create rulecad my-arm --machine arm` would never pass --machine on (the
// initializer refuses it, naming this fix); a command copied from the documents has to work as written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['node_modules', '.git', '.cache', 'dist']);

// The Markdown files a reader or an agent copies commands from (a CHANGELOG records what was, and is left as it is,
// as are the working papers in docs/internal, which quote commands as they were run, and the wiki's pages in wiki/:
// dated reviews, one of which quotes the command without -- as the fault it found)
const RECORDS = ['docs/internal', 'wiki'];
function* documents(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (RECORDS.includes(path.relative(ROOT, p).split(path.sep).join('/'))) continue;
    if (e.isDirectory()) yield* documents(p);
    else if (e.name.endsWith('.md') && e.name !== 'CHANGELOG.md') yield p;
  }
}

// The command's words up to the end of its code span or line; wrong when an option comes before any --
function missingDashes(line) {
  const wrong = [];
  for (const m of line.matchAll(/npm create rulecad(?:@\S+)?((?: [^\s`]+)*)/g)) {
    const words = m[1].trim().split(/\s+/).filter(Boolean),
      first = words.findIndex((w) => w.startsWith('-'));
    if (first !== -1 && words[first] !== '--') wrong.push(m[0]);
  }
  return wrong;
}

test('the check tells a command with -- from one without', () => {
  assert.deepEqual(missingDashes('`npm create rulecad my-arm -- --machine arm --sheet a5`'), []);
  assert.deepEqual(missingDashes('npm create rulecad my-designs'), []);
  assert.deepEqual(missingDashes('`npm create rulecad -- --machine leg`'), []);
  assert.equal(missingDashes('`npm create rulecad my-arm --machine arm`').length, 1);
  assert.equal(missingDashes('npm create rulecad@latest --machine leg').length, 1);
});

test('every documented npm create rulecad command puts -- before its options', () => {
  const wrong = [];
  let seen = 0;
  for (const file of documents(ROOT))
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (line.includes('npm create rulecad')) seen++;
        for (const c of missingDashes(line)) wrong.push(`${path.relative(ROOT, file)}:${i + 1}: ${c}`);
      });
  assert.ok(seen > 10, `found ${seen} commands: is the search looking in the right place?`);
  assert.deepEqual(wrong, [], 'put -- before the first option, as npm create rulecad my-arm -- --machine arm');
});
