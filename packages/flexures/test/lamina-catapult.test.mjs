// The catapult (lamina-catapult-fixture.mjs) whole, and held by hand where its catch takes it. Moved here from
// ../test.mjs, where the catapult's tests took about ten of its minutes; the broken catapults are in
// lamina-catapult-broken.test.mjs, so that the test runner can put the two files in different parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { catapult, fails } from './lamina-catapult-fixture.mjs';

const { measureBoundingBox } = jscad.measurements;

test('a lamina mechanism: prints free, every step clear, the latch rides its ramp and holds, the springs stopped before they break', async () => {
  const m = await catapult();
  assert.deepEqual(
    fails(m),
    [],
    fails(m)
      .map((f) => f.text)
      .join('; '),
  );
  const holds = m.findings.find((f) => f.code === 'lamina.holds');
  assert.ok(
    holds.level === 'pass' && holds.release > 1.5 && holds.release < 3,
    `the hook lets go once lowered past its catch: ${holds.text}`,
  );
  assert.ok(
    m.findings.filter((f) => f.code === 'lamina.stop').every((f) => f.level === 'pass') &&
      m.findings.filter((f) => f.code === 'lamina.stop').length === 2,
  );
  assert.ok(m.energy.cocked > 0.002 && m.energy.rest === 0, 'the spring stores energy cocked, none at rest');
  assert.ok(
    m.frames.length > 40 &&
      m.frames[0].parts.pusher.length &&
      m.frames.some((fr) => fr.from === 'rest' && fr.to === 'drawn' && fr.t > 0),
  );
  const box = measureBoundingBox(m.parts.body);
  assert.ok(Math.abs(box[0][2]) < 1e-9 && Math.abs(box[1][2] - 6) < 1e-9, 'one height, standing on the bed');
});

test("a hand holding a part where a catch takes it lets go: the catch carries the spring's load, not the hand, though the part doesn't move", async () => {
  const m = await catapult({ set: true });
  const last = m.frames.filter((fr) => fr.forces && fr.from === 'set' && fr.to === 'cocked').at(-1);
  assert.ok(last, 'physics frames from set to cocked');
  const F = (kind, on, by) =>
    last.forces
      .filter((x) => x.kind === kind && x.on === on && x.by === by)
      .reduce((a, x) => a + Math.hypot(...x.force), 0);
  const hook = F('contact', 'pusher', 'hook'),
    spring = F('spring', 'ground', 'spring');
  assert.ok(
    spring > 0.5 && Math.abs(hook / spring - 1) < 0.1,
    `the hook takes ${hook.toFixed(2)} N, the spring pulls ${spring.toFixed(2)} N: nothing else holds it`,
  );
  assert.deepEqual(fails(m, 'lamina.force'), []);
});
