// The split-tooth gear is drawn to the print tolerance, as every gear of @rulecad/gears is (issue #881): its solid took
// the fine outline its stiffness is read off, 60 points a tooth, where a print needs about two thirds of them. The solid is
// drawn with fewer; the stiffness still reads the fine one, so no figure moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { splitToothGear, splitToothGearModel } from '@rulecad/flexures';
import { spurProfile } from '@rulecad/gears';

const P = { module: 2, teeth: 18, width: 4 };
const GROW = 0.05 + (0.15 / 4) * Math.cos(Math.PI / 9);
const polys = (g) => jscad.geometries.geom3.toPolygons(g);

test("a split-tooth gear's flanks take fewer points, each within 0.01 mm of the fine outline", () => {
  const gear = splitToothGear({ ...P, preload: 0.05 }),
    // (grown as the gear is: by the preload, and by what half the mate's backlash of 0.15 mm leaves on each flank)
    fine = spurProfile({ module: 2, teeth: 18, backlash: 0 }, GROW).loops[0],
    seen = new Set();
  // the flat walls standing round the teeth: how far each one's middle lies from the fine outline
  const off = ([x, y]) => {
    let best = Infinity;
    for (let i = 0; i < fine.length; i++) {
      const a = fine[i],
        b = fine[(i + 1) % fine.length],
        d = [b[0] - a[0], b[1] - a[1]],
        t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
      best = Math.min(best, Math.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]));
    }
    return best;
  };
  let worst = 0;
  for (const { vertices: v } of polys(gear)) {
    if (v.every((q) => q[2] === v[0][2])) continue; // the faces on the bed and on top
    const xy = [...new Map(v.map((q) => [`${q[0].toFixed(5)},${q[1].toFixed(5)}`, q])).values()];
    if (xy.length !== 2 || !xy.every((q) => off(q) < 0.011)) continue; // the slits
    xy.forEach((q) => seen.add(`${q[0].toFixed(4)},${q[1].toFixed(4)}`));
    const [a, b] = xy;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.9) continue; // (across a slit's mouth)
    for (let k = 1; k < 8; k++) worst = Math.max(worst, off([0, 1].map((i) => a[i] + ((b[i] - a[i]) * k) / 8)));
  }
  assert.ok(seen.size > 18 * 8, `only ${seen.size} points of the teeth measured`);
  assert.ok(
    seen.size < 0.75 * fine.length,
    `${seen.size} points round the teeth, against the fine outline's ${fine.length}`,
  );
  assert.ok(worst <= 0.0105, `the drawn teeth stray ${worst.toFixed(4)} mm from the fine outline`);
});

test('what a split-tooth gear does is still read off the fine outline: its figures are those it had', () => {
  const m = splitToothGearModel({ module: 2, teeth: 24, width: 6 }, { E: 3500, strainLimit: 0.01 });
  const was = {
    stiffness: 22.174677542311567,
    bending: 22.571881185774245,
    hold: 100.01942810312248,
    strain: 0.0033445267676174076,
  };
  for (const [k, v] of Object.entries(was))
    assert.ok(Math.abs(m[k] - v) < 1e-9 * Math.abs(v), `${k}: ${m[k]}, was ${v}`);
});
