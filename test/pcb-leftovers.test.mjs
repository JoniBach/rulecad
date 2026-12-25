// pcb carries no leftovers of a dependency it no longer installs (issue #885). pcb stopped installing
// jscad-electronics, but its Node 24 floor still gave it as a reason in a code comment, pcb's README, CONTRIBUTING.md
// and the engines test, and the licence test kept exceptions for six packages that had come only through libraries pcb
// no longer installs. A reason that outlives its cause is not seen by anyone: these tests see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCEPTIONS } from './licence-exceptions.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const lock = JSON.parse(read('package-lock.json')).packages;
const GONE = 'jscad-electronics';

// Every file of the repository that people or programs read as it is now: not what is installed or made, and not the
// records of what was (CHANGELOGs, change notes, docs/internal), which may name a library that has gone
function current(dir = '') {
  const out = [];
  for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = dir ? `${dir}/${d.name}` : d.name;
    if (d.isDirectory()) {
      if (/^(node_modules|\.git|\.cache|\.claude|changes|exports)$/.test(d.name) || p === 'docs/internal') continue;
      out.push(...current(p));
    } else if (
      /\.(mjs|cjs|js|ts|json|md|yml|yaml|sh|html)$/.test(d.name) &&
      d.name !== 'CHANGELOG.md' &&
      d.name !== 'package-lock.json'
    )
      out.push(p);
  }
  return out;
}

test('no file names jscad-electronics, which pcb no longer installs, as a reason for anything', () => {
  assert.ok(
    !Object.keys(lock).some((k) => k.endsWith(`node_modules/${GONE}`)),
    `${GONE} is not installed: if it comes back, this test goes`,
  );
  const files = current();
  assert.ok(files.includes('CONTRIBUTING.md') && files.includes('packages/pcb/router.mjs'), 'the files were found');
  const naming = files.filter((f) => f !== 'test/pcb-leftovers.test.mjs' && read(f).includes(GONE));
  assert.deepEqual(naming, [], `these still name ${GONE}: say what is true today`);
});

test("pcb's higher Node floor has the reason its documents give: circuit-to-svg, which pcb installs, asks for Node 24", () => {
  const pcb = JSON.parse(read('packages/pcb/package.json'));
  assert.equal(pcb.engines.node, '>=24');
  assert.ok(pcb.dependencies['circuit-to-svg'], 'pcb installs circuit-to-svg');
  const asks = lock['node_modules/circuit-to-svg']?.engines?.node;
  assert.match(
    String(asks),
    /^\D*24\b/,
    `circuit-to-svg now asks for Node ${asks}: if nothing else pcb installs needs 24 (test/engines.test.mjs fails if something does), lower pcb's floor to the kit's; else name what does, where this names circuit-to-svg`,
  );
  for (const doc of ['packages/pcb/README.md', 'CONTRIBUTING.md', 'test/engines.test.mjs'])
    assert.match(read(doc), /circuit-to-svg/, `${doc} gives circuit-to-svg as the reason`);
});

test('the licence test holds no exception for a package that is no longer installed', () => {
  const names = new Set(
    Object.keys(lock)
      .filter((k) => k.includes('node_modules/'))
      .map((k) => k.slice(k.lastIndexOf('node_modules/') + 'node_modules/'.length)),
  );
  const stale = EXCEPTIONS.filter(
    (e) => ![...names].some((n) => (e.name instanceof RegExp ? e.name.test(n) : e.name === n)),
  ).map((e) => String(e.name));
  assert.deepEqual(stale, [], 'package-lock.json holds none of these: take their entries out of EXCEPTIONS');
  for (const e of EXCEPTIONS) assert.ok(e.why?.length > 20, `${e.name} says why it is accepted`);
});
