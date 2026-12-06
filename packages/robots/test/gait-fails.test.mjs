// gait() fails what it should: a body whose centre of mass is never over its feet, a frame on three or four feet that
// tips although other frames rest on two, a leg whose shin goes below the ground in its swing. Foot loads are never
// below zero, and options that would mislead (no steps, a phase outside the cycle, a force of two numbers, friction,
// which nothing checks) are refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leg, gait, footLoads, legTorques } from '../robots.mjs';

const quad = () =>
  [
    ['fl', 100, 60],
    ['fr', 100, -60],
    ['bl', -100, 60],
    ['br', -100, -60],
  ].map(([n, x, y]) => leg(n, { at: [x, y, 0], upper: 90, lower: 90 }));
const base = { stride: 40, lift: 15, height: 120, period: 1.2, mass: 1.5 };
const stable = (r) => r.findings.find((x) => x.code === 'gait.stable');

test('a trot with its centre of mass half a metre ahead of its feet is not ok', () => {
  const r = gait({ legs: quad(), pattern: 'trot', ...base, com: [500, 0, 0] });
  assert.equal(r.ok, false);
  assert.equal(r.summary.stable, false);
  assert.equal(stable(r).level, 'fail');
  assert.match(stable(r).text, /never over its feet/);
  assert.ok(r.summary.best < -380, `at best ${r.summary.best} mm`);
});

test('a trot with its centre of mass between its feet is quasi-static and ok, crossing each diagonal', () => {
  for (const com of [
    [0, 0, 0],
    [0, 5, 0],
  ]) {
    const r = gait({ legs: quad(), pattern: 'trot', ...base, com });
    assert.equal(r.ok, true, JSON.stringify(r.findings));
    assert.equal(stable(r).level, 'info');
    assert.match(stable(r).text, /quasi-static/);
    assert.equal(r.summary.best, 0);
  }
});

test('a walk is judged on its three- and four-foot frames although others rest on two', () => {
  const ok = gait({ legs: quad(), pattern: 'walk', ...base });
  assert.equal(ok.ok, true, JSON.stringify(ok.findings));
  // 80 mm to the side: outside the feet in the frames that stand on three
  const r = gait({ legs: quad(), pattern: 'walk', ...base, com: [0, 80, 0] });
  assert.equal(r.summary.standing, false);
  assert.equal(r.ok, false);
  assert.equal(stable(r).level, 'fail');
  assert.match(stable(r).text, /the body tips: at \d+% of the cycle, on \d feet/);
});

test("a leg whose knee goes below the ground in its swing fails clearance; summary.clearance is the lowest link's height", () => {
  const drag = gait({
    legs: [leg('d', { at: [0, 0, 0], upper: 150, lower: 60 })],
    pattern: { duty: 0.6, phase: [0] },
    stride: 40,
    lift: 15,
    height: 120,
    period: 2,
    mass: 1,
  });
  assert.equal(drag.ok, false);
  const c = drag.findings.find((x) => x.code === 'gait.clearance');
  assert.equal(c?.level, 'fail', JSON.stringify(drag.findings));
  assert.match(c.text, /d\.knee/);
  assert.equal(drag.summary.clearance.lift, 15);
  assert.equal(drag.summary.clearance.point, 'd.knee');
  assert.ok(drag.summary.clearance.least < -20, `least ${drag.summary.clearance.least}`);

  // A leg that lifts as it should: over the middle third of the swing its foot is at least sin 60° of the lift up
  const crawl = gait({ legs: quad(), pattern: 'crawl', ...base, period: 4 });
  assert.equal(crawl.findings.find((x) => x.code === 'gait.clearance').level, 'pass');
  assert.equal(crawl.summary.clearance.point, 'foot');
  assert.ok(Math.abs(crawl.summary.clearance.least - 15 * Math.sin(Math.PI / 3)) < 0.05, crawl.summary.clearance.least);
});

test('foot loads are never below zero, and still carry the weight and its moments', () => {
  const feet = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const f = footLoads(feet, [0.9, 0.9], 10);
  assert.ok(
    f.every((x) => x >= 0),
    `loads ${f}`,
  );
  const sum = (g) => f.reduce((t, x, k) => t + x * g(feet[k]), 0);
  assert.ok(Math.abs(sum(() => 1) - 10) < 1e-6);
  assert.ok(Math.abs(sum((p) => p[0]) - 9) < 1e-6);
  assert.ok(Math.abs(sum((p) => p[1]) - 9) < 1e-6);
  assert.deepEqual(
    f.map((x) => +x.toFixed(6)),
    [0, 1, 8, 1],
  );
  // centred: the even share is still the answer
  assert.deepEqual(
    footLoads(feet, [0.5, 0.5], 8).map((x) => +x.toFixed(6)),
    [2, 2, 2, 2],
  );
  // outside the feet the moment can't be held: the weight goes on the nearest edge, none of it below zero
  const out = footLoads(feet, [2, 0.5], 10);
  assert.deepEqual(
    out.map((x) => +x.toFixed(6)),
    [0, 5, 5, 0],
  );
  // two feet with the centre of mass past one end: all on that foot
  assert.deepEqual(
    footLoads(
      [
        [0, 0],
        [1, 0],
      ],
      [3, 0],
      10,
    ),
    [0, 10],
  );
  // and through a crawl, every foot of every frame
  const crawl = gait({ legs: quad(), pattern: 'crawl', ...base, com: [25, 40, 0] });
  assert.ok(crawl.frames.every((fr) => fr.feet.every((e) => !e.stance || e.load >= 0)));
});

test('options that would mislead are refused: steps under 1, a phase outside [0, 1), friction, a force of two numbers', () => {
  const legs = quad();
  const throwsCode = (fn, code, re) => assert.throws(fn, (e) => e.code === code && re.test(e.message));
  for (const steps of [0, -3, 2.5, 'many'])
    throwsCode(() => gait({ legs, pattern: 'crawl', ...base, steps }), 'gait.steps', /steps is a whole number/);
  for (const bad of [-1, 1, 1.5, NaN, '0'])
    throwsCode(
      () => gait({ legs, pattern: { duty: 0.75, phase: [0, 0.25, 0.5, bad] }, ...base }),
      'gait.phase',
      /phase/,
    );
  throwsCode(() => gait({ legs, pattern: { duty: 0.75 }, ...base }), 'gait.pattern', /phase/);
  throwsCode(() => gait({ legs, pattern: 'crawl', ...base, friction: -1 }), 'gait.friction', /friction/);
  throwsCode(() => gait({ legs, pattern: 'crawl', ...base, friction: 0.6 }), 'gait.friction', /friction/);
  throwsCode(() => legTorques(legs[0].chain, [90, -30], [0, 0]), 'leg.force', /three numbers/);
  throwsCode(() => legTorques(legs[0].chain, [90, -30], [0, 0, NaN]), 'leg.force', /three numbers/);
  assert.ok(!('friction' in gait({ legs, pattern: 'crawl', ...base })));
});

test('a gait that never has two feet down together fails in words, with no figure of Infinity', () => {
  const r = gait({ legs: quad(), pattern: { duty: 0.2, phase: [0, 0.25, 0.5, 0.75] }, ...base });
  assert.equal(r.ok, false);
  assert.equal(stable(r).level, 'fail');
  assert.match(stable(r).text, /at no time of the cycle are two feet or more on the ground together/);
  const biped = [
    leg('l', { at: [0, 50, 0], upper: 90, lower: 90 }),
    leg('r', { at: [0, -50, 0], upper: 90, lower: 90 }),
  ];
  const b = gait({ legs: biped, pattern: { duty: 0.6, phase: [0, 0.5] }, ...base });
  for (const x of [...r.findings, ...b.findings]) assert.doesNotMatch(x.text, /Infinity/, x.text);
});
