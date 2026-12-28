// Every name a package exports is described somewhere a person can find it (issue #433, review finding
// docs-readiness-8): its README names it, or its reference page (scripts/reference.mjs, at docs/reference/<package>/
// on the docs site) gives it a sentence, the first of its JSDoc. In November 2026, 141 of 726 exports were named in no
// README and the declarations made from their JSDoc were shown nowhere: a function could be found only by reading the
// source. This imports every entry and subpath of every package, as a program would, and holds each name it gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './browser-promise.mjs';
import { firstSentence, reference, referencePackages } from '../scripts/reference.mjs';

const escape = (s) => s.replace(/[$]/g, '\\$&');
const named = (readme, name) => new RegExp(`(?<![\\w$])${escape(name)}(?![\\w$])`).test(readme);

test('every export of every package is named in its README (or a topic page of it) or given a sentence on its reference page', async () => {
  const missing = [],
    unlisted = [];
  for (const dir of referencePackages()) {
    // (a package's README, and the topic pages in its docs/ folder that the README links to: issue #439)
    const docs = path.join(ROOT, 'packages', dir, 'docs');
    const readme = [
        fs.readFileSync(path.join(ROOT, 'packages', dir, 'README.md'), 'utf8'),
        ...(fs.existsSync(docs)
          ? fs
              .readdirSync(docs)
              .filter((f) => f.endsWith('.md'))
              .map((f) => fs.readFileSync(path.join(docs, f), 'utf8'))
          : []),
      ].join('\n'),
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

test('the reference reads the modules themselves, and takes a sentence whole and only from its own name', (t) => {
  // npm run types leaves packages/<name>/*.d.mts beside the modules; the compiler then reads those for './a.mjs',
  // and they keep no JSDoc on an untyped function, so a described export lost its sentence (the test failed after
  // npm run types). A @typedef block just above `export { a, b } from` gave a and b the type's sentence. And a
  // package named in the prose (@rulecad/cad) read as a tag, cutting the sentence before it.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-reference-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (f, text) => fs.writeFileSync(path.join(dir, f), text);
  put('package.json', JSON.stringify({ name: 'small', type: 'module', exports: { '.': './index.mjs' } }));
  put(
    'a.mjs',
    '/** Twice a number. */\nexport const twice = (n) => 2 * n;\nexport const LIMIT = 3;\n' +
      "/**\n * The codes @rulecad/small's findings carry. More.\n * @type {object}\n */\nexport const codes = {};\n",
  );
  put('a.d.mts', 'export function twice(n: any): number;\nexport const LIMIT: 3;\nexport const codes: object;\n');
  put(
    'index.mjs',
    "/**\n * A level, as findings give it.\n * @typedef {'pass' | 'fail'} Level\n */\nexport { twice, LIMIT, codes } from './a.mjs';\n",
  );
  const got = Object.fromEntries(reference(dir).entries[0].exports.map((e) => [e.name, e.summary]));
  assert.deepEqual(got, { codes: "The codes @rulecad/small's findings carry.", LIMIT: '', twice: 'Twice a number.' });
});
