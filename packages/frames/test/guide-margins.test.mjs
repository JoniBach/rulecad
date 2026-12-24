// A guide's margins refuse a load that is no load, and report a rated life (#403). rodMargin used to pass a NaN, a
// string, a missing or an empty load (a NaN ratio failed `ratio > 0`, so the margin came out as Infinity), and read its
// bearing from the kit's sets only; carriageMargin and wheelMargin refused such loads, through a guard of their own
// each. No guide used its dynamic rating C: carriageMargin and rodMargin now give life_km = (C / (fw × P))³ × 50 km and
// a guide.life finding, held to a duty in km where one is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  railModel,
  carriageMargin,
  rodCarriageModel,
  rodMargin,
  wheelsModel,
  wheelMargin,
  GUIDE_DEFAULTS,
} from '../frames.mjs';
import { SETS } from '../catalogue.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const P = '2020-misumi-hfs5';
const rod = rodCarriageModel(P, {}),
  rail = railModel('rail-mgn12', { length: 300, variant: 'MGN12H' });
const still = [0, 0, 0];
const bad = [
  ['a NaN force', { force: [0, NaN, 0], moment: still }],
  ['a missing mass times g', { force: [0, 0, undefined * 9.81], moment: still }],
  ['a string', { force: ['1', 0, 0], moment: still }],
  ['empty lists', { force: [], moment: [] }],
  ['no moment', { force: [0, 0, -10] }],
  ['an infinite moment', { force: still, moment: [0, Infinity, 0] }],
  ['nothing', undefined],
];
const refused = /load is \{ force: \[along, across, out\], moment: \[roll, pitch, yaw\] \}, in N and N m/;
const within = (got, want, tol, what) =>
  assert.ok(Math.abs(got - want) <= tol * Math.abs(want), `${what}: ${got} is not within ${tol * 100}% of ${want}`);

test('rodMargin refuses a load that is no load, by name', () => {
  for (const [what, load] of bad) assert.throws(() => rodMargin(rod, load), refused, what);
  // a real load still gives its margin; -5000 N across fails as before
  assert.equal(rodMargin(rod, { force: [0, 0, -10], moment: still }).level, 'pass');
  assert.equal(rodMargin(rod, { force: [0, 0, -5000], moment: still }).level, 'fail');
  assert.throws(() => rodMargin({ kind: 'fitting' }, { force: still, moment: still }), /give a rod carriage's model/);
});

test('carriageMargin and wheelMargin refuse the same loads', () => {
  const wheels = wheelsModel('2040-openbuilds', { wheel: 'v-wheel-solid' });
  for (const [what, load] of bad) {
    assert.throws(() => carriageMargin(rail, load), refused, `carriageMargin, ${what}`);
    assert.throws(() => wheelMargin(wheels, load), refused, `wheelMargin, ${what}`);
  }
});

test('a rating missing or zero is refused, not passed', () => {
  const none = structuredClone(rail);
  none.carriage.ratings.MP = 0;
  assert.throws(
    () => carriageMargin(none, { force: still, moment: still }),
    /the pitch load over its rating came out as NaN: rail-mgn12's ratings are missing or zero/,
  );
  // a wheel with no axial rating, and a bush of one's own rated 0 N, are refused the same way
  const wheels = structuredClone(wheelsModel('2040-openbuilds', { wheel: 'v-wheel-solid' }));
  wheels.ratings.axial = 0;
  assert.throws(
    () => wheelMargin(wheels, { force: [0, 0, -10], moment: still }),
    /load over its rating came out as (NaN|Infinity): v-wheel-solid.s ratings are missing or zero/,
  );
  const lm = SETS.lm8uu,
    zero = {
      ...lm,
      name: 'lm8uu-zero',
      rules: { ...lm.rules, static_rating: { ...lm.rules.static_rating, value: 0 } },
    };
  const c = rodCarriageModel(P, { bearing: 'lm8uu-zero', given: { sets: { 'lm8uu-zero': zero } } });
  assert.throws(
    () => rodMargin(c, { force: [0, 0, -10], moment: still }),
    /load over its rating came out as Infinity: lm8uu-zero's ratings are missing or zero/,
  );
});

test('a bush of its own with no dynamic rating gives no life, and says so', () => {
  const lm = SETS.lm8uu,
    { dynamic_rating, ...rules } = lm.rules,
    plain = { ...lm, name: 'lm8uu-plain', rules };
  assert.ok(dynamic_rating, "the kit's lm8uu has one");
  const c = rodCarriageModel(P, { bearing: 'lm8uu-plain', given: { sets: { 'lm8uu-plain': plain } } }),
    r = rodMargin(c, { force: [0, 0, -10], moment: still }, { duty: 1000 });
  assert.equal(r.life_km, null);
  assert.equal(r.level, 'pass', 'its static margin still stands');
  const f = r.findings.find((x) => x.code === 'guide.life');
  assert.equal(f.level, 'info');
  assert.match(f.text, /has no dynamic rating \(C\) in its rule set/);
});

test("rodMargin reads its bearing from the model's own set, or from the sets given", () => {
  const lm = SETS.lm8uu,
    mine = {
      ...lm,
      name: 'lm8uu-mine',
      rules: {
        ...lm.rules,
        static_rating: { ...lm.rules.static_rating, value: 800 },
        dynamic_rating: { ...lm.rules.dynamic_rating, value: 520 },
      },
    };
  const given = { sets: { 'lm8uu-mine': mine } };
  // a carriage on a bearing of the caller's own
  const c = rodCarriageModel(P, { bearing: 'lm8uu-mine', given });
  assert.equal(c.bearing, 'lm8uu-mine');
  const load = { force: [0, 0, -100], moment: still };
  assert.equal(rodMargin(c, load).rating, 800);
  // a copy of its model (as cad keeps one) finds it in the sets given
  const copy = JSON.parse(JSON.stringify(c));
  assert.equal(rodMargin(copy, load, { given }).rating, 800);
  assert.throws(
    () => rodMargin(copy, load),
    /"lm8uu-mine" is no linear bearing's rule set: one of lm8luu, lm8uu, or a set of your own: give it in given\.sets/,
  );
  assert.equal(rodMargin(rod, load).rating, 400, 'the kit lm8uu');
});

test("a rail carriage's rated life is (C / P)³ × 50 km, held to a duty", () => {
  const load = { force: [0, 30, -200], moment: [1, 2, 0.5] },
    r = carriageMargin(rail, load, { factor: 1 }),
    { C, C0 } = rail.carriage.ratings,
    Peq = C0 * r.sum;
  assert.equal(C, 3720, "MGN12H's dynamic rating");
  within(r.life_km, (C / Peq) ** 3 * 50, 0.01, 'life_km');
  const f = r.findings.find((x) => x.code === 'guide.life');
  assert.equal(f.level, 'info', 'no duty given: said, not judged');
  assert.equal(f.kind, 'estimate');
  assert.match(f.source, /HIWIN/);
  // the load factor: 1.5 by default, the life over 1.5³
  const d = carriageMargin(rail, load);
  assert.equal(GUIDE_DEFAULTS.factor.value, 1.5);
  within(d.life_km, r.life_km / 1.5 ** 3, 0.01, 'life_km at fw 1.5');
  // under a duty it warns; over it it passes
  const short = carriageMargin(rail, load, { duty: d.life_km * 2 }).findings.find((x) => x.code === 'guide.life');
  assert.equal(short.level, 'warn');
  assert.match(short.text, /under the .* km it must run/);
  assert.equal(
    carriageMargin(rail, load, { duty: d.life_km / 2 }).findings.find((x) => x.code === 'guide.life').level,
    'pass',
  );
  assert.equal(carriageMargin(rail, { force: still, moment: still }).life_km, Infinity, 'no load, no wear');
  assert.throws(() => carriageMargin(rail, load, { duty: -1 }), /duty is the travel the guide must last, in km/);
  assert.throws(() => carriageMargin(rail, load, { factor: 0.5 }), /factor is the load factor/);
  assert.throws(() => carriageMargin(rail, load, { dutty: 1 }), /no option "dutty"/);
});

test("a rod carriage's rated life is its most loaded bearing's, (C / P)³ × 50 km", () => {
  const load = { force: [0, 10, -40], moment: [0.2, 0.1, 0] },
    r = rodMargin(rod, load, { factor: 1 }),
    worst = r.bearings.find((b) => b.name === r.worst);
  within(r.life_km, (260 / worst.radial) ** 3 * 50, 0.01, 'life_km');
  assert.equal(r.findings.find((x) => x.code === 'guide.life').level, 'info');
  const w = rodMargin(rod, load, { duty: r.life_km * 10 }).findings.find((x) => x.code === 'guide.life');
  assert.equal(w.level, 'warn');
  assert.match(w.text, /^lm8uu lm\d: rated life/);
});
