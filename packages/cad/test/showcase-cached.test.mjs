// The examples' showcase checks from its shipped results (issue #520): its parts are solids that take from half an
// hour to hours to optimise, so the project carries what cad optimise found (projects/showcase/results/), and a fresh
// copy of the examples, with no .cache/ of its own, builds the part from those instead of optimising. The test counts
// the work, not the clock (CONTRIBUTING.md): the check is stopped the moment it says it is optimising, which it did
// before the results shipped. Its time, about 15 s on a laptop, is held in scripts/bench.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { workspace, BIN, PROCESS_LIMIT } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../../examples/bench/', import.meta.url));

// cad check run in a workspace, stopped as soon as it prints "optimising": its exit, and what it printed
const checkUntilOptimising = (ws, ref) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, 'check', ref], {
      cwd: ws,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    });
    let out = '',
      optimising = false;
    const limit = setTimeout(() => child.kill('SIGKILL'), PROCESS_LIMIT);
    const read = (chunk) => {
      out += chunk;
      if (!optimising && /optimising/.test(out)) {
        optimising = true;
        child.kill('SIGKILL');
      }
    };
    child.stdout.setEncoding('utf8').on('data', read);
    child.stderr.setEncoding('utf8').on('data', read);
    child.on('error', reject);
    child.on('close', (status, signal) => {
      clearTimeout(limit);
      resolve({ status, signal, out, optimising });
    });
  });

test('cad check showcase/twist, in a fresh copy of the examples, builds from the shipped results with no optimisation', async () => {
  const { ws, done } = workspace();
  try {
    fs.copyFileSync(path.join(BENCH, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    fs.cpSync(path.join(BENCH, 'projects', 'showcase'), path.join(ws, 'projects', 'showcase'), { recursive: true });
    assert.ok(!fs.existsSync(path.join(ws, '.cache')), 'nothing kept yet');
    const r = await checkUntilOptimising(ws, 'showcase/twist');
    assert.equal(r.optimising, false, `it optimised rather than reading the shipped result:\n${r.out}`);
    assert.equal(r.signal, null, `the check was stopped:\n${r.out}`);
    // its findings are warnings only (examples/expected-findings.json): it built, and checked the shape
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /Twisted|twist/i);
    assert.match(r.out, /closed solid/);
  } finally {
    done();
  }
});
