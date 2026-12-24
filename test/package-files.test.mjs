// What every published package holds besides its code (issue #763): its CHANGELOG.md, its README.md and its LICENSE.
// npm packs only what a package's "files" list names, besides package.json, the README and the licence, and six
// packages (flexures, versions, fit, keyboard-layout, model-link and printcheck) left CHANGELOG.md off the list: each
// release wrote to a file nobody who installed the package could read, which matters most when a check changes its
// verdict. The "files" list is read as npm reads it by scripts/shipped.mjs, which test/shipped.test.mjs holds to
// `npm pack` itself for every package, so this test packs nothing and takes no time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shippedMatcher } from '../scripts/shipped.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The files every published package holds, whatever else it ships. */
const EVERY = ['CHANGELOG.md', 'README.md', 'LICENSE'];

const packages = fs
  .readdirSync(path.join(ROOT, 'packages'))
  .sort()
  .filter((dir) => fs.existsSync(path.join(ROOT, 'packages', dir, 'package.json')))
  .map((dir) => ({ dir, json: JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', dir, 'package.json'), 'utf8')) }))
  .filter((p) => !p.json.private);

test('every published package has a CHANGELOG.md, a README.md and a LICENSE, and ships each of them', () => {
  assert.ok(packages.length >= 21, `the published packages are read (${packages.length})`);
  const missing = [];
  for (const { dir, json } of packages) {
    const ships = shippedMatcher(json);
    for (const file of EVERY) {
      if (!fs.existsSync(path.join(ROOT, 'packages', dir, file))) missing.push(`packages/${dir} has no ${file}`);
      else if (!ships(file))
        missing.push(`packages/${dir}/package.json: "files" leaves out ${file}, so npm would not pack it: add it`);
    }
  }
  assert.deepEqual(missing, []);
});

test('a "files" list that names no CHANGELOG.md, or leaves it out with "!", is found', () => {
  // npm always takes the README and the licence; the CHANGELOG only when the list names it
  const without = shippedMatcher({ files: ['*.mjs', 'README.md', 'LICENSE', '!test.mjs'] });
  assert.deepEqual(
    EVERY.filter((file) => !without(file)),
    ['CHANGELOG.md'],
  );
  const dropped = shippedMatcher({ files: ['*.mjs', '*.md', '!CHANGELOG.md'] });
  assert.equal(dropped('CHANGELOG.md'), false);
  const named = shippedMatcher({ files: ['versions.mjs', 'README.md', 'LICENSE', 'CHANGELOG.md'] });
  assert.deepEqual(
    EVERY.filter((file) => !named(file)),
    [],
  );
});
