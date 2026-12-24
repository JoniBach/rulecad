// The checks of a motor mount's plate and screws work out their numbers, then a verdict, then the sentence (issue
// #479, review finding cq-hardware-3). Their values and codes are held here to hand sums; and every finding of the
// cases in finding-values.cases.mjs, its level, code, values and text, is held to finding-values.fixture.json,
// recorded before the checks were cut up, so that no message moved when they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CASES } from './finding-values.cases.mjs';
import { motorModel, mountModel } from '../motors.mjs';
import { load as loadMotors } from '@rulecad/motors';
import { byCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const FIXTURE = JSON.parse(fs.readFileSync(new URL('./finding-values.fixture.json', import.meta.url), 'utf8'));

test('every case gives the findings recorded before the checks were cut up: level, code, values and text', () => {
  assert.deepEqual(Object.keys(FIXTURE).sort(), CASES.map(([name]) => name).sort(), 'the cases and the fixture');
  for (const [name, run] of CASES)
    assert.deepEqual(
      // (as JSON keeps them: a finding with no values has none)
      JSON.parse(
        JSON.stringify(run().findings.map(({ level, code, values, text }) => ({ level, code, values, text }))),
      ),
      FIXTURE[name],
      name,
    );
});

test("mount.engagement: the thread past the plate, up to the motor's depth, against one diameter, by hand", () => {
  const n17 = motorModel('nema17'); // (M3, tapped 4.5 mm deep)
  // M3x8 through 6 mm: 2 mm into the thread, under the 3 mm one diameter asks
  const short = byCode(mountModel(n17, { plate: 6, screw: 'M3x8' }), 'mount.engagement')[0];
  assert.equal(short.level, 'fail');
  assert.deepEqual(short.values, { engaged: 2, depth: 4.5, least: 3, length: 8, under: 6, count: 4 });
  // M3x12 through 5 mm: 7 mm past the plate, held to the 4.5 mm tapped, and warned that it bottoms out
  const long = mountModel(n17, { plate: 5, screw: 'M3x12' });
  assert.deepEqual(byCode(long, 'mount.engagement')[0].values, {
    engaged: 4.5,
    depth: 4.5,
    least: 3,
    length: 12,
    under: 5,
    count: 4,
  });
  assert.deepEqual(
    byCode(long, 'mount.screw').map((f) => f.level),
    ['warn'],
  );
  // a counterbore sinks the 3 mm head: M3x6 through 6 mm has 3 mm under its head, so 3 mm in, one diameter
  const sunk = byCode(mountModel(n17, { plate: 6, screw: 'M3x6', counterbore: true }), 'mount.engagement')[0];
  assert.equal(sunk.level, 'pass');
  assert.equal(sunk.values.engaged, 3);
  assert.equal(sunk.values.under, 3);
  // not reaching: engaged 0, and the screw's end said short of the face
  const none = byCode(mountModel(n17, { plate: 6, screw: 'M3x4' }), 'mount.engagement')[0];
  assert.equal(none.level, 'fail');
  assert.equal(none.values.engaged, 0);
});

test('mount.plate: a plate under one and a half diameters warns; one no thicker than the pocket fails', () => {
  const n17 = motorModel('nema17');
  assert.deepEqual(
    byCode(mountModel(n17, { plate: 2.6 }), 'mount.plate').map((f) => f.level),
    ['warn'],
  );
  assert.deepEqual(
    byCode(mountModel(n17, { plate: 2 }), 'mount.plate').map((f) => f.level),
    ['fail', 'warn'],
  );
  assert.deepEqual(byCode(mountModel(n17, { plate: 5 }), 'mount.plate'), []);
});
