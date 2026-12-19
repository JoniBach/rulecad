// The method of moving asymptotes, `mma`, on small problems with known answers: Svanberg's two balls, the cantilever of
// his 1987 paper, and problems with no limits at all; and a check that the code is the rewrite from his papers, not
// the translation of his MATLAB code it replaced (issue #348).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mma } from '@rulecad/topopt';

const sum = (v) => v.reduce((s, a) => s + a, 0);

// Runs `steps` steps of a problem: f(x) gives [f0, df0, limits, dlimits], the objective and the limits with their
// gradients
function run(x, step, f, steps) {
  for (let k = 0; k < steps; k++) step(x, ...f(x));
  return x;
}

const balls = [
  [5, 2, 1],
  [3, 4, 3],
];
const twoBalls = (x) => [
  sum(x.map((v) => v * v)),
  x.map((v) => 2 * v),
  balls.map((c) => sum(x.map((v, i) => (v - c[i]) ** 2)) - 9),
  balls.map((c) => x.map((v, i) => 2 * (v - c[i]))),
];

test('two balls: the least x1² + x2² + x3² inside both balls of radius 3 is found, from inside or outside them', () => {
  // min x1² + x2² + x3², inside the balls of radius 3 about (5, 2, 1) and (3, 4, 3), 0 ≤ x ≤ 5: Svanberg's test problem,
  // whose answer is (2.0175, 1.7800, 1.2375)
  for (const start of [
    [4, 3, 2],
    [0, 0, 0],
    [5, 5, 5],
  ]) {
    const x = run(
      Float64Array.from(start),
      mma({ n: 3, m: 2, xmin: new Float64Array(3), xmax: new Float64Array(3).fill(5) }),
      twoBalls,
      40,
    );
    [2.0175, 1.78, 1.2375].forEach((want, i) =>
      assert.ok(Math.abs(x[i] - want) < 1e-3, `from ${start}: x${i + 1} = ${x[i]}, not ${want}`),
    );
    for (const g of twoBalls(x)[2]) assert.ok(g < 1e-4, `from ${start}: a ball's limit is kept (${g})`);
  }
});

test("Svanberg's 1987 cantilever: five lengths under one deflection limit come to the paper's weight", () => {
  // min 0.0624 (x1 + … + x5) with 61/x1³ + 37/x2³ + 19/x3³ + 7/x4³ + 1/x5³ ≤ 1: the answer is a weight of 1.340 at
  // about (6.016, 5.309, 4.494, 3.502, 2.153)
  const c = [61, 37, 19, 7, 1],
    x = run(
      new Float64Array(5).fill(5),
      mma({ n: 5, m: 1, xmin: new Float64Array(5).fill(1), xmax: new Float64Array(5).fill(10) }),
      (y) => [
        0.0624 * sum(y),
        y.map(() => 0.0624),
        [sum(y.map((v, j) => c[j] / v ** 3)) - 1],
        [y.map((v, j) => (-3 * c[j]) / v ** 4)],
      ],
      30,
    );
  assert.ok(Math.abs(0.0624 * sum(x) - 1.34) < 2e-3, `weight ${0.0624 * sum(x)}`);
  [6.016, 5.309, 4.494, 3.502, 2.153].forEach((want, j) =>
    assert.ok(Math.abs(x[j] - want) < 0.02, `x${j + 1} = ${x[j]}, not ${want}`),
  );
  assert.ok(sum(x.map((v, j) => c[j] / v ** 3)) <= 1 + 1e-4, 'the deflection limit is kept');
});

test('no limits (m = 0): the objective comes to its least, and a variable whose least is past a bound stops on it', () => {
  // (Plain MMA, without the globally convergent version's inner steps, can end circling an inner least by a step its
  // asymptotes' nearest allow, a hundredth of the range: so it is the objective that is checked there, not x)
  // The least of (x − t)², kept in 0 ≤ x ≤ 1: t where it is inside, the nearer bound where it is not
  const t = [-0.5, 0.3, 0.7, 1.4],
    square = (y) => sum(y.map((v, j) => (v - Math.min(1, Math.max(0, t[j]))) ** 2)),
    x = run(
      new Float64Array(4).fill(0.5),
      mma({ n: 4, m: 0, xmin: new Float64Array(4), xmax: new Float64Array(4).fill(1) }),
      (y) => [sum(y.map((v, j) => (v - t[j]) ** 2)), y.map((v, j) => 2 * (v - t[j])), [], []],
      60,
    );
  // (on their bounds to within the subproblem's barrier, which keeps each variable a hair inside its step)
  assert.ok(x[0] < 1e-6 && x[3] > 1 - 1e-6, `the outer two on their bounds: ${x[0]}, ${x[3]}`);
  assert.ok(square(x) < 2e-4, `within ${Math.sqrt(square(x))} of the least`);
  // Σ (aj / xj + xj), 0.1 ≤ x ≤ 10, as a part's compliance and weight: least at √aj (2 for the 1, 1.5 for the 2.25),
  // and at the bound 10 for the 200 (whose least, √200, is past it)
  const a = [0.25, 1, 2.25, 4, 200],
    cost = (v) => sum(v.map((xj, j) => a[j] / xj + xj)),
    least = cost(a.map((aj) => Math.min(10, Math.sqrt(aj)))),
    y = run(
      new Float64Array(5).fill(5),
      mma({ n: 5, m: 0, xmin: new Float64Array(5).fill(0.1), xmax: new Float64Array(5).fill(10) }),
      (v) => [cost(v), v.map((xj, j) => 1 - a[j] / xj ** 2), [], []],
      60,
    );
  assert.ok(cost(y) - least < 0.005 * least, `the cost ${cost(y)}, its least ${least}`);
  assert.ok(y[4] > 10 - 1e-5, `the last on its bound: ${y[4]}`);
});

test('every step keeps xmin ≤ x ≤ xmax and within the move limit, pushed hard against the bounds', () => {
  const n = 6,
    xmin = Float64Array.from([-2, -1, 0, 0.5, -3, 10]),
    xmax = Float64Array.from([3, 1, 0.1, 4, -1, 1000]),
    pull = [1, -1, 1, -1, 1, -1], // the objective falls towards each one's bound, steeply
    x = Float64Array.from(xmin, (v, j) => (v + xmax[j]) / 2);
  for (const move of [0.5, 0.1]) {
    const step = mma({ n, m: 1, xmin, xmax, move });
    x.set(Float64Array.from(xmin, (v, j) => (v + xmax[j]) / 2));
    for (let k = 0; k < 30; k++) {
      const before = Float64Array.from(x),
        limit = k % 2 ? undefined : move / 2;
      step(
        x,
        sum(x.map((v, j) => -pull[j] * 1e3 * v)),
        x.map((v, j) => -pull[j] * 1e3),
        [sum(x.map((v) => v * v)) - 1e6], // a limit that holds everywhere in the box
        [x.map((v) => 2 * v)],
        limit,
      );
      for (let j = 0; j < n; j++) {
        assert.ok(x[j] >= xmin[j] && x[j] <= xmax[j], `step ${k}: x${j + 1} = ${x[j]} outside ${xmin[j]}…${xmax[j]}`);
        const reach = (limit ?? move) * (xmax[j] - xmin[j]);
        assert.ok(Math.abs(x[j] - before[j]) <= reach * (1 + 1e-9), `step ${k}: x${j + 1} moved past ${reach}`);
      }
    }
    pull.forEach((p, j) =>
      assert.ok(
        Math.abs(x[j] - (p > 0 ? xmax[j] : xmin[j])) < 1e-6 * (xmax[j] - xmin[j]),
        `x${j + 1} reaches its bound`,
      ),
    );
  }
});

// A step's subproblem with one limit, solved here on its own from the notes' formulas (3.3 to 3.7, its first or second
// step: asymptotes half the range either side) by halving on its one multiplier: what the step should come to
function subproblem(x, df0, f, df) {
  const lower = x.map((v) => v - 0.5),
    upper = x.map((v) => v + 0.5),
    from = x.map((v, j) => Math.max(0, lower[j] + 0.1 * (v - lower[j]))),
    to = x.map((v, j) => Math.min(1, upper[j] - 0.1 * (upper[j] - v))),
    pq = (g) =>
      x.map((v, j) => [
        (upper[j] - v) ** 2 * (1.001 * Math.max(g[j], 0) + 0.001 * Math.max(-g[j], 0) + 1e-5),
        (v - lower[j]) ** 2 * (0.001 * Math.max(g[j], 0) + 1.001 * Math.max(-g[j], 0) + 1e-5),
      ]),
    [o, c] = [pq(df0), pq(df)],
    at = (y) => sum(y.map((v, j) => c[j][0] / (upper[j] - v) + c[j][1] / (v - lower[j]))),
    b = at(x) - f;
  const place = (l) =>
    x.map((_, j) => {
      const sp = Math.sqrt(o[j][0] + l * c[j][0]),
        sq = Math.sqrt(o[j][1] + l * c[j][1]);
      return Math.min(to[j], Math.max(from[j], (lower[j] * sp + upper[j] * sq) / (sp + sq)));
    });
  let lo = 0,
    hi = 1e5;
  if (at(place(0)) - b <= 0) return place(0);
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (at(place(mid)) - b - Math.max(0, mid - 1000) > 0) lo = mid;
    else hi = mid;
  }
  return place(lo);
}

test('the step after a limit was let go: its multiplier comes down from past the cost to where the limit just holds', () => {
  // A limit far out of reach on the first step is let go, its multiplier past the cost of that (1000). The next step
  // starts from there, where every variable sits at the edge of its step and the dual is flat; its limit can be met,
  // with a multiplier near 1, and the step must find it
  const box = { n: 3, m: 1, xmin: new Float64Array(3), xmax: new Float64Array(3).fill(1) },
    df0 = [1, -1, 0.5],
    dg = [-0.2, 0.2, -0.1],
    step = mma(box),
    x = new Float64Array(3).fill(0.5);
  step(x, 0, df0, [100], [dg]);
  x.fill(0.5);
  step(x, 0, df0, [-0.02], [dg]);
  const want = subproblem([0.5, 0.5, 0.5], df0, -0.02, dg);
  x.forEach((v, j) => assert.ok(Math.abs(v - want[j]) < 1e-6, `x${j + 1} = ${v}, not ${want[j]}`));
  assert.ok(Math.abs(x[0] - 0.05) > 1e-3 || Math.abs(x[1] - 0.95) > 1e-3, 'the limit holds the step back');
});

test("topopt's modules carry none of the working names of Svanberg's MATLAB subproblem solver", () => {
  // The names below are those of subsolv.m, which the old code followed line for line; the rewrite, from the papers,
  // has its own. (Every module of the package: mma.mjs holds the method since topopt.mjs was split, issue #494)
  const dir = new URL('../', import.meta.url),
    modules = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'test.mjs');
  assert.ok(modules.includes('mma.mjs'), 'the method of moving asymptotes is in mma.mjs');
  for (const file of modules) {
    const code = fs.readFileSync(new URL(file, dir), 'utf8');
    const names = ['zzz', 'plam', 'qlam', 'gvec', 'GG', 'delx', 'dellam', 'diagx', 'diaglamyi', 'steg', 'resinew'];
    const found = names.filter((w) => new RegExp(`\\b${w}\\b`).test(code));
    assert.deepEqual(found, [], `${file} still holds ${found.join(', ')}`);
    assert.doesNotMatch(code, /mmasub|subsolv/, `${file} names the MATLAB code it no longer follows`);
  }
});
