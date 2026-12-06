// stepBlocks' own checks: a step too coarse for the drawing's tolerance is warned of, a maxRate that is not a rate is
// refused, and with no maxRate given no block steps faster than the example streamers take (8000 steps/s).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planar2R, svgToStrokes, orderStrokes, planToolpath, stepBlocks, replay } from '../robots.mjs';

const arm = planar2R(150, 120),
  sheet = { size: 'a5', at: [0, 150, 0] };
const circle = `<svg width="148mm" height="210mm" viewBox="0 0 148 210"><circle cx="74" cy="105" r="35"/></svg>`;
const plan = planToolpath(arm, orderStrokes(svgToStrokes(circle)).strokes, { sheet, tolerance: 0.1 });
const both = (stepsPerUnit, extra = {}) => [
  { name: 'shoulder', stepsPerUnit, ...extra },
  { name: 'elbow', stepsPerUnit, maxRate: 8000 },
];
const moves = (b) => b.blocks.filter((x) => x.type === 'move');

test('a 35 mm circle at 0.5 steps per degree warns steps.resolution, naming the axis and its error in mm', () => {
  const b = stepBlocks(plan, { speed: 40, accel: 300, axes: both(0.5) });
  const f = b.findings.find((x) => x.code === 'steps.resolution');
  assert.ok(f, JSON.stringify(b.findings));
  assert.equal(f.level, 'warn');
  assert.match(f.text, /shoulder/);
  assert.match(f.text, /\d+(\.\d+)? mm/);
  // a step is 2°, so each joint is up to 1° off: about 3.2 mm at the shoulder with the tool up to 185 mm out, 2.1 mm at
  // the 120 mm elbow, 5.3 mm together, far past half the 0.1 mm tolerance
  assert.ok(f.values.error > 4 && f.values.error < 6, String(f.values.error));
  assert.equal(f.values.axis, 'shoulder');
  assert.deepEqual(
    f.values.axes.map((x) => x.axis),
    ['shoulder', 'elbow'],
  );
  // the replay agrees: the drawn circle is out by more than the tolerance, and by no more than the warning says
  let worst = 0;
  for (const s of replay(b, arm).strokes)
    for (const p of s.points) worst = Math.max(worst, Math.abs(Math.hypot(p[0], p[1] - 150) - 35));
  assert.ok(worst > plan.tolerance && worst <= f.values.error, String(worst));
});

test('the same circle at 71.1 steps per degree (1.8°, 1/16 step, 8:1) has no steps.resolution warning', () => {
  const b = stepBlocks(plan, { speed: 40, accel: 300, axes: both(71.11, { maxRate: 8000 }) });
  assert.deepEqual(
    b.findings.filter((x) => x.code === 'steps.resolution'),
    [],
  );
});

test('a maxRate of 0, "fast" or -5 is refused with steps.axes, naming the axis', () => {
  for (const maxRate of [0, 'fast', -5, Infinity, NaN])
    assert.throws(
      () => stepBlocks(plan, { speed: 40, accel: 300, axes: both(71.11, { maxRate }) }),
      (e) => e.code === 'steps.axes' && /axis "shoulder" maxRate is above 0/.test(e.message),
      String(maxRate),
    );
});

test('with no maxRate, a travel near the shoulder stays under the default 8000 steps/s, and the default is named', () => {
  // equal links, a stroke close to the shoulder: a joint move that barely moves the tool
  const eq = planar2R(100, 100);
  const p = planToolpath(
    eq,
    [
      {
        points: [
          [1, 0],
          [2, 0],
        ],
      },
      {
        points: [
          [0, 2],
          [0, 1],
        ],
      },
    ],
    { tolerance: 0.1 },
  );
  assert.ok(p.ok);
  const b = stepBlocks(p, {
    speed: 40,
    accel: 300,
    axes: [
      { name: 'shoulder', stepsPerUnit: 20 },
      { name: 'elbow', stepsPerUnit: 20 },
    ],
  });
  const peak = Math.max(...moves(b).map((m) => m.rate.peak));
  assert.ok(peak <= 8000 + 1e-6, `peak ${peak} steps/s`);
  const f = b.findings.find((x) => x.code === 'steps.maxRate');
  assert.ok(f, JSON.stringify(b.findings));
  assert.equal(f.level, 'info');
  assert.match(f.text, /shoulder, elbow/);
  assert.match(f.text, /8000 steps\/s/);
  assert.deepEqual(f.values.axes, ['shoulder', 'elbow']);
});

test('an axis with its own maxRate takes no default and is not named', () => {
  const b = stepBlocks(plan, {
    speed: 40,
    accel: 300,
    axes: [
      { name: 'shoulder', stepsPerUnit: 71.11, maxRate: 5000 },
      { name: 'elbow', stepsPerUnit: 71.11 },
    ],
  });
  const f = b.findings.find((x) => x.code === 'steps.maxRate');
  assert.deepEqual(f?.values.axes, ['elbow']);
  for (const m of moves(b)) assert.ok((m.rate.peak * Math.abs(m.steps[0])) / m.major <= 5000 + 1e-6);
});
