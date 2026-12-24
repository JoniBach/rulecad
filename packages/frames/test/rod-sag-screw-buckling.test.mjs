// Guide rods checked for how far they bend under the carriage, and lead screws for buckling and whip (issue #404): no
// check in @rulecad/frames or cad looked at either, so a 500 mm rods axis whose carriage drops 1.5 mm, a lead-2 T8 of
// 400 mm that buckles under the stall thrust, and a 1 m screw that whips all passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rodsLayout, rodSag, screwBuckling, screwWhip, SPAN_DEFAULTS } from '@rulecad/frames';
import { SETS } from '../catalogue.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const E = 210000, // N/mm², steel
  I8 = (Math.PI * 8 ** 4) / 64, // an 8 mm rod, mm⁴
  I55 = (Math.PI * 5.5 ** 4) / 64; // a T8's 5.5 mm root
const near = (a, b, share, what) => assert.ok(Math.abs(a - b) <= share * Math.abs(b), `${what}: ${a} against ${b}`);
// a T8 of lead 2, as a set of one's own: the kit's set with its variant's lead
const lead2 = {
  ...SETS['t8-screw'],
  name: 't8-lead-2',
  rules: { ...SETS['t8-screw'].rules, lead: { ...SETS['t8-screw'].rules.lead, value: 2 } },
};

test('rodSag: a 500 mm pair of 8 mm rods under 50 N sags as PL³/48EI pinned and PL³/192EI clamped, and fails rods.span past 0.1 mm', () => {
  const L = rodsLayout('2020-misumi-hfs5');
  const pinned = rodSag(L, 50, { span: 500, fixity: 'pinned' }),
    clamped = rodSag(L, 50, { span: 500, fixity: 'clamped' });
  near(pinned.sag, (25 * 500 ** 3) / (48 * E * I8), 0.02, 'pinned');
  near(clamped.sag, (25 * 500 ** 3) / (192 * E * I8), 0.02, 'clamped');
  assert.equal(pinned.load, 25);
  for (const r of [pinned, clamped]) {
    assert.equal(r.limit, 0.1);
    assert.equal(r.level, 'fail');
    const [x] = r.findings;
    assert.equal(x.code, 'rods.span');
    assert.equal(x.level, 'fail');
    assert.match(x.text, /0\.1 mm/);
  }
  assert.equal(SPAN_DEFAULTS.sag.value, 0.1);
  assert.ok(SPAN_DEFAULTS.sag.kind && SPAN_DEFAULTS.sag.source, 'the sag limit says what it rests on');
  // a carriage's load as rodMargin takes it: across the rods, and a roll that loads one rod more
  const r = rodSag(L, { force: [0, 0, -50], moment: [0, 0, 0] }, { span: 500 });
  near(r.sag, pinned.sag, 1e-6, 'the same load as a force');
  assert.equal(r.fixity, SPAN_DEFAULTS.fixity.value);
  const rolled = rodSag(L, { force: [0, 0, -50], moment: [1, 0, 0] }, { span: 500 });
  assert.ok(rolled.load > 25, 'a roll loads one rod more');
  // a short span under a light load passes
  assert.equal(rodSag(L, 5, { span: 200 }).level, 'pass');
  // refused by name: no span, a fixity it does not know, a load that is no load
  assert.throws(() => rodSag(L, 50, {}), /span/);
  assert.throws(() => rodSag(L, 50, { span: 500, fixity: 'glued' }), /fixity/);
  assert.throws(() => rodSag(L, NaN, { span: 500 }), /load/);
  assert.throws(() => rodSag({}, 50, { span: 500 }), /rodsLayout/);
});

test("screwBuckling: a 400 mm lead-2 T8 under 600 N fails screw.buckling, from Euler's load on its 5.5 mm root", () => {
  const r = screwBuckling('t8-screw', { length: 400, thrust: 600 });
  near(r.critical, (Math.PI ** 2 * E * I55) / 400 ** 2, 0.01, 'Euler pinned-pinned');
  assert.equal(r.level, 'fail');
  assert.equal(r.findings[0].code, 'screw.buckling');
  assert.equal(r.findings[0].level, 'fail');
  // the same screw at 300 mm under 300 N passes; held fixed at one end and free at the other it buckles at a quarter
  assert.equal(screwBuckling('t8-screw', { length: 300, thrust: 300 }).level, 'pass');
  const free = screwBuckling('t8-screw', { length: 400, thrust: 100, fixity: 'fixed-free' });
  near(free.critical, r.critical / 4, 1e-4, 'fixed-free');
  // a screw of one's own, given
  assert.equal(
    screwBuckling('t8-lead-2', { length: 400, thrust: 600, given: { sets: { 't8-lead-2': lead2 } } }).level,
    'fail',
  );
  assert.throws(() => screwBuckling('t8-screw', { length: 400 }), /thrust/);
  assert.throws(() => screwBuckling('t8-screw', { length: 400, thrust: 1, fixity: 'nailed' }), /fixity/);
  assert.throws(() => screwBuckling('rod-8', { length: 400, thrust: 1 }), /lead screw/);
});

test('screwWhip: a 1000 mm T8 at 700 rpm fails screw.whip; at 300 mm it is far under', () => {
  const r = screwWhip('t8-screw', { length: 1000, rpm: 700 });
  const hz = (((Math.PI ** 2 / (2 * Math.PI * 1 ** 2)) * 0.0055) / 4) * Math.sqrt(210e9 / 7850);
  near(r.critical, hz * 60, 0.01, 'critical speed');
  assert.equal(r.level, 'fail');
  assert.equal(r.findings[0].code, 'screw.whip');
  assert.equal(screwWhip('t8-screw', { length: 300, rpm: 700 }).level, 'pass');
  assert.throws(() => screwWhip('t8-screw', { length: 1000 }), /rpm/);
});
