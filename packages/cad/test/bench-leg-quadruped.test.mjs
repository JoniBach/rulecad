// The bench's walking machine, leg/quadruped (the trot, two feet down at a time), checked whole as the kit ships it in examples/bench:
// nothing fails (issue #712). The check sweeps the gait through every joint and planet and takes about half an hour,
// so it is marked SLOW and runs nightly. bench-leg-crawl.test.mjs checks the other gait, in a file of its own so
// that the two run side by side. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, CAD, SLOW } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../examples/bench/', CAD));

test('the bench quadruped as leg/quadruped: cad check passes it, nothing failing', SLOW, () => {
  const { ws, cad, done } = workspace();
  try {
    for (const f of ['cad.config.json', 'rules', 'projects/leg'])
      fs.cpSync(path.join(BENCH, f), path.join(ws, f), { recursive: true });
    const failing = cad
      .findings('check', 'leg/quadruped', '--json')
      .filter((x) => x.level === 'fail')
      .map((x) => `${x.code}: ${x.text}`);
    assert.deepEqual(failing, [], 'examples/bench leg/quadruped fails cad check');
  } finally {
    done();
  }
});
