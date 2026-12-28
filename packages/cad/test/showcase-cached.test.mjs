// The examples' showcase checks from its shipped results (issue #520): its parts are solids that take from half an
// hour to hours to optimise, so the project carries what cad optimise found (projects/showcase/results/), and a fresh
// copy of the examples, with no .cache/ of its own, builds the part from those instead of optimising. The test counts
// the work, not the clock (CONTRIBUTING.md): the check must never say it is optimising (before the results shipped it did, and ran
// until the process limit stopped it). Its time, about 15 s on a laptop, is held in scripts/bench.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, runCad } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../../examples/bench/', import.meta.url));

test('cad check showcase/twist, in a fresh copy of the examples, builds from the shipped results with no optimisation', () => {
  const { ws, done } = workspace();
  try {
    fs.copyFileSync(path.join(BENCH, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    fs.cpSync(path.join(BENCH, 'projects', 'showcase'), path.join(ws, 'projects', 'showcase'), { recursive: true });
    assert.ok(!fs.existsSync(path.join(ws, '.cache')), 'nothing kept yet');
    const r = runCad(ws, ['check', 'showcase/twist'], { env: { CAD_TRUSTED: path.join(ws, '.trusted.json') } });
    assert.ok(!/optimising/.test(r.out), `it optimised rather than reading the shipped result:\n${r.out}`);
    assert.equal(r.signal, null, `the check was stopped:\n${r.out}`);
    // its findings are warnings only (examples/expected-findings.json): it built, and checked the shape
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /Twisted|twist/i);
    assert.match(r.out, /closed solid/);
  } finally {
    done();
  }
});
