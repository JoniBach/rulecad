// A rods guide, its drive, its endstop and a bought fitting read every rule set they take from given.sets before the
// kit's (issue #753): a user's own copy of a rod, a lead nut, a screw's bearing, a coupler, a motor or a switch, measured
// and corrected, is the one used, and the findings say whose figure was taken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rodsLayout, motorPlateModel, endstopMountModel, boughtFittingModel, rodSag } from '../frames.mjs';
import { SETS } from '../catalogue.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

// a copy of a kit set with some of its figures changed, as a workspace's rules/<name>.json would hold it
const copy = (name, figures, rename) => {
  const s = structuredClone(SETS[name]);
  for (const [k, v] of Object.entries(figures)) s.rules[k].value = v;
  if (rename) s.name = rename;
  return s;
};
const drive = { screw: 't8-screw', motor: '28byj48' };

test("a rods layout reads its rod, nut, screw's bearing, coupler and motor from given.sets, and names the ones it took", () => {
  const kit = rodsLayout('2020-misumi-hfs5', { face: 'top', ...drive });
  assert.deepEqual(kit.own, []);
  const sets = {
    'rod-8': copy('rod-8', { diameter: 10 }),
    'lm10-mine': copy('lm8uu', { bore: 10, outer_diameter: 19 }, 'lm10-mine'),
    't8-nut': copy('t8-nut', { flange_diameter: 24 }),
    'bearing-608': copy('bearing-608', { outer_diameter: 23 }),
    'coupler-5-8': copy('coupler-5-8', { length: 30 }),
    '28byj48': copy('28byj48', { shaft_length: 12 }),
  };
  const L = rodsLayout('2020-misumi-hfs5', { face: 'top', bearing: 'lm10-mine', ...drive, given: { sets } });
  assert.equal(L.rod.d, 10);
  assert.equal(L.bearing.D, 19);
  assert.equal(L.nut.flange, 24);
  assert.equal(L.support.D, 23);
  assert.equal(L.coupler.length, 30);
  assert.equal(L.motor.shaft.length, 12);
  assert.deepEqual(L.own.sort(), ['28byj48', 'bearing-608', 'coupler-5-8', 'lm10-mine', 'rod-8', 't8-nut']);
  // the rod's own diameter is the one its sag is worked from, and the finding says it is the user's set
  const sag = rodSag(L, { force: [0, 0, -10], moment: [0, 0, 0] }, { span: 200 });
  assert.equal(sag.findings[0].values.diameter, 10);
  assert.match(sag.findings[0].text, /each rod-8 \(your own set\) rod sags/);
  // given.load is read too, where a set is not in given.sets
  const loaded = rodsLayout('2020-misumi-hfs5', {
    face: 'top',
    given: { load: (n) => (n === 'rod-8' ? copy('rod-8', { straightness: 'measured' }) : undefined) },
  });
  assert.equal(loaded.rod.straightness, 'measured');
  assert.deepEqual(loaded.own, ['rod-8']);
  // the kit's lm8uu does not run on a 10 mm rod of one's own: said by name
  assert.throws(
    () => rodsLayout('2020-misumi-hfs5', { face: 'top', given: { sets: { 'rod-8': sets['rod-8'] } } }),
    /lm8uu's 8 mm bore does not run on rod-8's 10 mm rod/,
  );
});

test("a motor plate reads its motor and its default coupler from given.sets; an endstop's mount its switch", () => {
  const kit = motorPlateModel('2020-misumi-hfs5', { motor: '28byj48', face: 'top' }),
    mine = motorPlateModel('2020-misumi-hfs5', {
      motor: '28byj48',
      face: 'top',
      given: { sets: { 'coupler-5-8': copy('coupler-5-8', { outer_diameter: 24 }) } },
    });
  assert.deepEqual(kit.own, []);
  assert.deepEqual(mine.own, ['coupler-5-8']);
  assert.equal(kit.recess?.d, 20, "the kit's 18 mm coupler in a recess 1 mm clear of it all round");
  assert.equal(mine.recess?.d, 26, "the copy's 24 mm coupler in a recess 1 mm clear of it all round");
  const shaft = motorPlateModel('2020-misumi-hfs5', {
    motor: '28byj48',
    face: 'top',
    given: { sets: { '28byj48': copy('28byj48', { shaft_length: 14 }) } },
  });
  assert.equal(shaft.mount.shaft.length, 14);
  assert.match(
    shaft.findings.find((x) => x.code === 'fitting.motor').text,
    /^28byj48 \(your own set\) on its mounting/,
  );
  const sw = endstopMountModel('2020-misumi-hfs5', {
    face: 'front',
    given: { sets: { 'endstop-10t85': copy('endstop-10t85', { mount_hole_spacing: 10 }) } },
  });
  assert.deepEqual(sw.own, ['endstop-10t85']);
  assert.match(sw.findings.find((x) => x.code === 'fitting.device').text, /10 mm apart/);
  assert.match(sw.findings.find((x) => x.code === 'fitting.device').text, /^endstop-10t85 \(your own set\) by/);
});

test("a bought fitting of one's own is judged on a profile, its findings naming it as the user's set", () => {
  const cap = copy('fitting-motedis-end-cap-20-b6', {}, 'my-end-cap'),
    m = boughtFittingModel('my-end-cap', { profile: '2020-motedis-b6', given: { sets: { 'my-end-cap': cap } } });
  assert.equal(m.own, true);
  assert.match(
    m.findings.find((x) => x.code === 'fitting.fit').text,
    /^my-end-cap \(your own set\) fits 2020-motedis-b6/,
  );
  const kit = boughtFittingModel('fitting-motedis-end-cap-20-b6', { profile: '2020-motedis-b6' });
  assert.equal(kit.own, false);
  assert.match(kit.findings.find((x) => x.code === 'fitting.fit').text, /^fitting-motedis-end-cap-20-b6 fits/);
});
