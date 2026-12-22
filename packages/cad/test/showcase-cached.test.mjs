// The examples' showcase checks in seconds from its shipped results (issue #520): its parts are solids that take from
// minutes to an hour to optimise, so the project carries what cad optimise found (projects/showcase/results/), and a
// fresh copy of the examples, with no .cache/ of its own, draws the part from those instead of optimising.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../../examples/bench/', import.meta.url));

test('cad check showcase/twist, in a fresh copy of the examples, finishes in under 30 s from the shipped results', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.copyFileSync(path.join(BENCH, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    fs.cpSync(path.join(BENCH, 'projects', 'showcase'), path.join(ws, 'projects', 'showcase'), { recursive: true });
    assert.ok(!fs.existsSync(path.join(ws, '.cache')), 'nothing kept yet');
    const started = Date.now(),
      r = cad.with({ timeout: 120_000 }).run('check', 'showcase/twist'),
      seconds = (Date.now() - started) / 1000;
    assert.notEqual(r.status, null, `the check ran for over two minutes:\n${r.out}`);
    assert.doesNotMatch(r.out, /optimising/, 'it read the shipped result rather than optimising');
    assert.ok(seconds < 30, `the check took ${seconds.toFixed(1)} s:\n${r.out}`);
  } finally {
    done();
  }
});
