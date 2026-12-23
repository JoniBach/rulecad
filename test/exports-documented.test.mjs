// Every name a package exports is described somewhere a person can find it (issue #433, review finding
// docs-readiness-8): its README names it, or its reference page (scripts/reference.mjs, at docs/reference/<package>/
// on the docs site) gives it a sentence, the first of its JSDoc. In November 2026, 141 of 726 exports were named in no
// README and the declarations made from their JSDoc were shown nowhere: a function could be found only by reading the
// source. This imports every entry and subpath of every package, as a program would, and holds each name it gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './browser-promise.mjs';
import { firstSentence, reference, referencePackages } from '../scripts/reference.mjs';

const escape = (s) => s.replace(/[$]/g, '\\$&');
const named = (readme, name) => new RegExp(`(?<![\\w$])${escape(name)}(?![\\w$])`).test(readme);

test('every export of every package is named in its README or given a sentence on its reference page', async () => {
  const missing = [],
    unlisted = [];
  for (const dir of referencePackages()) {
    const readme = fs.readFileSync(path.join(ROOT, 'packages', dir, 'README.md'), 'utf8'),
      ref = reference(dir);
    for (const entry of ref.entries) {
      const mod = await import(pathToFileURL(path.join(ROOT, 'packages', dir, entry.file)).href),
        listed = new Map(entry.exports.map((e) => [e.name, e]));
      for (const name of Object.keys(mod)) {
        const e = listed.get(name);
        if (!e) unlisted.push(`${entry.name}: ${name}`);
        else if (!e.summary && !named(readme, name)) missing.push(`${entry.name}: ${name} (${entry.file})`);
      }
    }
  }
  assert.deepEqual(
    unlisted,
    [],
    'these are exported but the reference does not list them: scripts/reference.mjs reads each entry as the compiler does, so an export it misses is one it cannot see (a name made at run time)',
  );
  assert.deepEqual(
    missing,
    [],
    "these exports are described nowhere: give each a JSDoc block whose first sentence says what it is, right above it (the reference page shows that sentence), or name it in the package's README",
  );
});

test("the reference gives a function its signature and its JSDoc's first sentence", () => {
  const ref = reference('versions'),
    main = ref.entries.find((e) => e.name === '@rulecad/versions');
  assert.ok(main, 'the main entry is listed under the package name');
  const bump = main.exports.find((e) => e.kind === 'function');
  assert.ok(bump, 'a function is listed');
  assert.match(bump.signature, new RegExp(`^${bump.name}\\(`), 'the signature starts with its name');
  for (const e of main.exports) assert.doesNotMatch(e.signature, /import\("/, 'no path on this machine in a signature');
});

test('a first sentence ends at a full stop before a space, not inside a figure or an abbreviation', () => {
  assert.equal(firstSentence('A 0.4 mm wall. Then more.'), 'A 0.4 mm wall.');
  assert.equal(firstSentence('Holes, e.g. M3, and nuts. More'), 'Holes, e.g. M3, and nuts.');
  assert.equal(firstSentence('Is it printable?\n Each check'), 'Is it printable?');
  assert.equal(firstSentence('No full stop at the end'), 'No full stop at the end');
  assert.equal(firstSentence(''), '');
  assert.equal(firstSentence(undefined), '');
});
