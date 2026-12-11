// cad's "torque" on a fasten is in N m; @rulecad/fixings works in N·mm and refuses a tightening under a hundredth of a
// full one as a figure in the wrong unit (issue #493). cad holds a design's torque to the same floor itself, saying it in
// N m: before, the seat check of such a design was dropped without a word, and a load check stopped on fixings' N·mm.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { workspace, fastened, runCad } from './helpers.mjs';

test('fasten: a torque under a hundredth of a full tightening is refused in N m; one just over it is checked', () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // an M3 of class 8.8 tightened fully (three quarters of its proof load) takes 1.313 N m: a hundredth is 0.0131
    write({ base: { end: 'trap' }, fasten: { torque: 0.005 } });
    const out = runCad(ws, ['check', 'demo/joint', '--json'], { env: { CAD_TRUSTED: path.join(ws, '.trusted.json') } });
    assert.notEqual(out.status, 0);
    const said = JSON.parse(out.stdout).error.message;
    assert.match(
      said,
      /"torque" is the tightening torque in N m, and 0\.005 N m is under a hundredth of the 1\.313 N m/,
    );
    assert.doesNotMatch(said, /newton millimetres/, "cad speaks in N m, not fixings' N·mm");
    write({ base: { end: 'trap' }, fasten: { torque: 0.02 } });
    const r = check();
    const seat = r.of('fasten.seat');
    assert.equal(seat.length, 1, 'the seat is checked');
    assert.equal(seat[0].level, 'pass', seat[0].text);
  } finally {
    done();
  }
});
