// A bracket's screw heads bear on the flat face under them, their bearing diameter dw, not on their whole outline
// (issue #392, review finding fixings-5): @rulecad/fixings' seating took the face, and a corner bracket's own
// fitting.bearing kept the head's rim, so it read the pressure under an M4 cap head about a quarter low.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bracketModel } from '../frames.mjs';
import { screwOf } from '../fitting.mjs';
import { load as loadFrames } from '@rulecad/frames';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await Promise.all([loadFrames(), loadFixings()]);

test("a corner bracket's screw heads bear on ISO 4762's dw, not the head's rim", () => {
  const sc = screwOf('test', 'M4', 'cap');
  assert.equal(sc.dk, 7);
  assert.equal(sc.face, 6.53, 'm4.head_face, ISO 4762 dw min');
  // By hand: 200 N on the ring between the 6.53 mm face and the hole as drawn, where the 7 mm rim gave a wider ring
  const want = 200 / ((Math.PI / 4) * (6.53 ** 2 - sc.hd ** 2)),
    rim = 200 / ((Math.PI / 4) * (7 ** 2 - sc.hd ** 2));
  const m = bracketModel('2020-misumi-hfs5', {
    other: '2020-printed',
    face: 'back',
    otherFace: 'top',
    nut: 'drop-in',
    material: 'petg',
    load: 200,
  });
  const found = m.findings.filter((f) => f.code === 'fitting.bearing');
  assert.ok(found.length > 0, 'a fitting.bearing finding');
  for (const f of found) {
    assert.ok(Math.abs(f.values.bearing - want) < 0.001, `${f.values.bearing} MPa, where the hand sum is ${want}`);
    assert.ok(f.values.bearing > rim * 1.1, 'higher than the rim gave');
    assert.match(f.text, /6\.53 mm flat face/);
  }
});
