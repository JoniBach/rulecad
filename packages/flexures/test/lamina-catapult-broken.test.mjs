// The catapult (lamina-catapult-fixture.mjs) broken in each of the ways the checks must find. Apart from the whole
// catapult's tests (lamina-catapult.test.mjs), as it builds the catapult seven times: the test runner can put the two
// files in different parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catapult, fails } from './lamina-catapult-fixture.mjs';

test('a lamina mechanism, broken: a steep ramp jams, a short release jams, a near neighbour fuses, an edge join comes apart, a spring with no stop breaks', async () => {
  assert.ok(
    fails(await catapult({ lead: 80 }), 'lamina.jam').some((f) => f.from === 'rest' && f.to === 'drawn'),
    'cocking jams on a steep face',
  );
  assert.ok(
    fails(await catapult({ release: 0.8 })).some((f) => f.from === 'released' && f.to === 'fired'),
    'a latch lowered less than its catch holds on',
  );
  assert.ok(
    fails(await catapult({ bite: -10 }), 'lamina.holds').length,
    'a catch leaning the wrong way slips under load',
  );
  const out = fails(await catapult({ bite: 0 }), 'lamina.bite');
  assert.ok(
    out.length && out[0].bite < -10,
    "a catch the load pushes towards letting go holds only by friction, which a print can't be trusted for",
  );
  assert.ok(
    fails(await catapult({ fuse: 0.1 }), 'lamina.free').length,
    'a block 0.1 mm from a leaf prints fused to it',
  );
  assert.ok(
    fails(await catapult({ floorTop: 0 }), 'lamina.attached').length,
    'a spring that only touches the floor along an edge',
  );
  assert.ok(
    fails(await catapult({ wall: 20 }), 'lamina.stop').some((f) => f.joint === 'spring'),
    'nothing stops the spring before its strain limit',
  );
});
