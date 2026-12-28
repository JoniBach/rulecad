// A drawing's strokes on an arm the numeric solver works (issue #548): the arm goes to a stroke's first point from where
// the last one ended, and where it stuck against a joint's stop on the way the stroke was called out of reach, though the
// arm draws it when it is the only one. The pen is up between strokes, so the arm may turn round to get there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chain, fk, planToolpath } from '../robots.mjs';

const turns = (name, origin, axis, limits) => ({ name, type: 'revolute', origin, axis, limits });
const arm = chain({
  joints: [
    turns('base', [0, 0, 0], [0, 0, 1], [-170, 170]),
    turns('shoulder', [0, 0, 60], [0, 1, 0], [-120, 100]),
    turns('elbow', [150, 0, 0], [0, 1, 0], [-150, 150]),
  ],
  tool: [120, 0, 0],
});
// Two short strokes on opposite sides of the base
const strokes = [
  [-184.79, -125.17, 190],
  [-94.59, 201.95, 190],
].map((p) => ({ points: [p, p.map((x) => x * 0.999)] }));

test('a stroke the arm draws alone is drawn after another too', () => {
  for (const s of strokes) assert.equal(planToolpath(arm, [s]).ok, true, 'alone');
  for (const opts of [{}, { zUp: 5 }, { home: [0, 0, 90] }]) {
    const plan = planToolpath(arm, strokes, opts);
    assert.deepEqual(
      plan.findings.filter((f) => f.level === 'fail').map((f) => f.text),
      [],
      JSON.stringify(opts),
    );
    const draws = plan.moves.filter((m) => m.kind === 'draw');
    assert.equal(draws.length, 2);
    draws.forEach((m, i) => {
      const at = fk(arm, m.q[0]).position;
      assert.ok(Math.hypot(...at.map((x, k) => x - strokes[i].points[0][k])) < 1e-3, 'the pen is where it says');
    });
  }
});
