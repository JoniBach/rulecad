// No test writes a scratch file into a package's folder. The fixings, gears and motors tests used to write their
// README's examples there as .readme-example*.mjs while they ran: another package's tests listing the folder at the
// same moment read a file already deleted (an ENOENT on Windows, issue #333), and a run stopped halfway left the file
// behind, where npm would pack it into the package (it matches the package's "*.mjs"). They now run the examples from a
// folder of their own in the system's temporary folder (issue #461).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shippedMatcher } from '../scripts/shipped.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACKAGES = path.join(ROOT, 'packages');
const packages = fs.readdirSync(PACKAGES).filter((d) => fs.existsSync(path.join(PACKAGES, d, 'package.json')));
const SCRATCH = /(^|\/)\.readme-example[^/]*$/;

/** Every file under a folder, as paths from it with / between folders; node_modules and caches left out. A folder
 * another test removes while this one walks (cad's sandbox test makes and removes one in fixings) is passed over. */
function files(dir, from = '') {
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(path.join(dir, from), { withFileTypes: true });
  } catch (e) {
    if (e.code === 'ENOENT' && from) return out;
    throw e;
  }
  for (const e of entries) {
    const rel = from ? `${from}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && e.name !== '.cache') out.push(...files(dir, rel));
    } else out.push(rel);
  }
  return out;
}

test("no package's tests name a scratch file beside their own sources", () => {
  // a dot-file named from the test file's own folder, `new URL('./.something', import.meta.url)`, is a file written into
  // the package; a test's scratch goes in fs.mkdtempSync(path.join(os.tmpdir(), ...)) instead
  const beside = /new URL\(\s*['"`]\.\/\./;
  const found = [];
  for (const p of packages)
    for (const f of files(path.join(PACKAGES, p)).filter((name) => /(^|\/)test(\/.*)?\.m?js$/.test(name))) {
      const text = fs.readFileSync(path.join(PACKAGES, p, f), 'utf8');
      if (beside.test(text)) found.push(`packages/${p}/${f}`);
    }
  assert.deepEqual(found, []);
});

test('no package folder holds a README example left by a test, and no package would pack one', () => {
  for (const p of packages) {
    const dir = path.join(PACKAGES, p),
      all = files(dir),
      packs = shippedMatcher(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')));
    assert.deepEqual(
      all.filter((f) => packs(f) && SCRATCH.test(f)),
      [],
      `packages/${p}: npm would pack a test's scratch file (delete it)`,
    );
    assert.deepEqual(
      all.filter((f) => SCRATCH.test(f)),
      [],
      `packages/${p}: a test's scratch file left behind`,
    );
  }
  // why it matters: a scratch module left beside fixings' sources is one of its "*.mjs", and npm packs it
  // (test/shipped.test.mjs holds the matcher to npm pack itself)
  const fixings = JSON.parse(fs.readFileSync(path.join(PACKAGES, 'fixings', 'package.json'), 'utf8'));
  assert.equal(shippedMatcher(fixings)('.readme-example-13.mjs'), true);
});
