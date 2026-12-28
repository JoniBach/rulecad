// Figures as the package says them (issue #548): NaN and Infinity by name in a refusal, where JSON made them null, and a
// tolerance without a sum's last digits (0.3 / 3 printed as 0.09999999999999999).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fk, ik, planar2R, planToolpath, svgToStrokes } from '../robots.mjs';
import { firstByCode } from '../../../test/assert.mjs';

const arm = planar2R(150, 120);

test('a refusal names NaN and Infinity', () => {
  const says = (run, code, words) => assert.throws(run, (e) => e.code === code && words.test(e.message));
  says(() => fk(arm, [NaN, 0]), 'fk.q', /got NaN\)/);
  says(() => ik(arm, [NaN, -Infinity]), 'ik.target', /got \[NaN,-Infinity\]\)/);
  says(() => svgToStrokes('<svg/>', { tolerance: Infinity }), 'svg.tolerance', /got Infinity\)/);
  says(() => fk(arm, ['NaN', 0]), 'fk.q', /got "NaN"\)/); // a string is still shown as one
  says(() => fk(arm, [null, 0]), 'fk.q', /got null\)/);
});

test('the tolerance is said to three figures, and kept as it was given', () => {
  const line = [
    {
      points: [
        [150, 100],
        [160, 100],
      ],
    },
  ];
  const planned = (tolerance) => {
    const plan = planToolpath(arm, line, { tolerance });
    assert.equal(plan.tolerance, tolerance);
    return firstByCode(plan.findings, 'toolpath.ok').text;
  };
  assert.match(planned(0.3 / 3), /within 0\.1 mm of straight/);
  assert.match(planned(0.0002), /within 0\.0002 mm of straight/);
});
