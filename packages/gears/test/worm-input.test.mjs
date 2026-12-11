// A worm refuses what isn't a worm by name, and says its lock rests on an estimated friction (issue #533, from the
// November 2026 review's finding gears-motors-9). Before: a friction of -1 gave an efficiency of -0.115, NaN gave NaN
// and "doesn't lock", a pressure angle of 60° was refused as rackModel's 59.99999999999999, a negative bore drew,
// and wormMesh with no wheel threw "Cannot read properties of undefined".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wormModel, worm, wormMesh, wormWheel } from '@rulecad/gears';

test('wormModel refuses a friction, pressure angle, backlash or hand it cannot use, by name', () => {
  for (const friction of [-1, NaN, '0.2', 2])
    assert.throws(() => wormModel({ module: 1, friction }), /wormModel: friction is a number from 0 to 1/);
  assert.throws(() => wormModel({ module: 1, friction: NaN }), /got NaN/);
  assert.throws(
    () => wormModel({ module: 1, pressureAngle: 60 }),
    /wormModel: pressureAngle is a number from 10 to 35/,
  );
  assert.throws(() => wormModel({ module: 1, backlash: -1 }), /wormModel: backlash is 0 or more \(got -1\)/);
  assert.throws(() => wormModel({ module: 1, hand: 'up' }), /wormModel: hand is "right" or "left"/);
  assert.throws(() => wormModel({ module: NaN }), /wormModel: module is a size above 0 \(got NaN\)/);
  const w = wormModel({ module: 1, friction: 0 });
  assert.ok(w.efficiency > 0.9 && w.efficiency <= 1, `no friction, ${w.efficiency}`);
});

test('worm refuses a bore that is not a size', () => {
  for (const bore of [-3, '3', NaN])
    assert.throws(() => worm({ module: 1, length: 10, bore }), /worm: bore is a size above 0/);
  assert.throws(() => worm({ module: 1, length: 10, bore: 8 }), /worm: a bore of 8 mm/);
});

test('wormMesh and wormWheel refuse a missing wheel by name', () => {
  assert.throws(() => wormMesh({ module: 1 }), /wormMesh: give the wheel as \{ teeth/);
  assert.throws(() => wormWheel({ module: 1 }), /wormWheel: give the wheel as \{ teeth/);
  assert.throws(() => wormMesh({ module: 1 }, {}), /wormMesh: the wheel's teeth is a whole number \(got nothing\)/);
  assert.throws(
    () => wormWheel({ module: 1 }, { teeth: 2.5, width: 5 }),
    /wormWheel: the wheel's teeth is a whole number/,
  );
});

test('the lock rests on an estimated friction, and says to test the print holding', () => {
  const r = wormMesh({ module: 1 }, { teeth: 30 }),
    f = r.findings.find((x) => x.code === 'worm.locks');
  assert.equal(r.locks, true);
  assert.match(f.text, /estimate/);
  assert.match(f.text, /0\.25/);
  assert.match(f.text, /hold/);
  assert.equal(f.values.estimated, true);
  const given = wormMesh({ module: 1, friction: 0.3 }, { teeth: 30 }).findings.find((x) => x.code === 'worm.locks');
  assert.match(given.text, /the friction given/);
  assert.equal(given.values.estimated, false);
});
