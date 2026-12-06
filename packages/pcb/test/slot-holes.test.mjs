// A slotted hole (a long, narrow drilled hole, as a USB-C socket's legs need) is judged by its narrow side and drawn
// as a slot. The board check used to take a slot's width along x as its drill, so a 4 x 0.1 mm slot lying along x
// passed the fab's least drill as a 4 mm hole; and the 3D board cut every slot as a round hole as wide as its size
// along x.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import jscad from '@jscad/modeling';
import { render, checks, solids } from '@rulecad/pcb';
import { kicadProject } from '../kicad.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
// a 20 mm board, one part at its centre with a plated pad whose hole is a slot (w along x, h along y)
const board = (slot) =>
  render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'J1',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 1.2, rect: { w: 4.6, h: 1.2, slot } }],
      },
    ],
    nets: {},
  });

for (const slot of [
  [4, 0.1],
  [0.1, 4],
]) {
  test(`a ${slot[0]} x ${slot[1]} mm slot fails the least drill, by its 0.1 mm side`, async () => {
    const json = await board(slot),
      f = await checks(json, { jlcpcb });
    assert.ok(
      f.some((x) => x.level === 'fail' && x.text.includes("a hole 0.1 mm across, under JLCPCB's 0.15 mm")),
      `a fail for the 0.1 mm drill (the check said: ${f.map((x) => `${x.level}: ${x.text}`).join(' | ')})`,
    );
    assert.ok(!f.some((x) => x.level === 'pass' && /holes, smallest/.test(x.text)), 'no pass for the drill');
    // KiCad's project takes the board's smallest hole the same way
    const { pro } = kicadProject(json);
    assert.equal(JSON.parse(pro).board.design_settings.rules.min_through_hole_diameter, 0.1);
  });
}

// Is the point (x, y) drilled through? A tiny cube there, met with the board: none of it left where the board is cut
const drilled = (solid, x, y) => {
  const { cuboid } = jscad.primitives,
    { intersect } = jscad.booleans,
    { measureVolume } = jscad.measurements;
  return measureVolume(intersect(solid, cuboid({ center: [x, y, 0.8], size: [0.02, 0.02, 0.2] }))) < 1e-9;
};

test("a slotted hole's 3D cut is a stadium of the slot's length and width", async () => {
  const { measureVolume } = jscad.measurements;
  for (const [w, h] of [
    [4, 0.6],
    [0.6, 4],
  ]) {
    const { board: solid } = solids(await board([w, h]), { thickness: 1.6, smooth: 64 });
    const long = (a) => (w > h ? [a, 0] : [0, a]),
      across = (a) => (w > h ? [0, a] : [a, 0]);
    assert.ok(drilled(solid, 0, 0), 'its middle drilled');
    assert.ok(drilled(solid, ...long(1.9)), 'drilled out near its end, 1.9 mm along');
    assert.ok(!drilled(solid, ...long(2.1)), 'not past its end');
    assert.ok(drilled(solid, ...across(0.25)), 'drilled across its width');
    assert.ok(
      !drilled(solid, ...across(0.4)),
      'board left beside it, past its half width (a round hole 4 mm wide cut it)',
    );
    assert.ok(!drilled(solid, ...long(1.95).map((a, i) => a + across(0.25)[i])), 'its ends rounded, not square');
    // its area: a 3.4 x 0.6 mm band and a 0.6 mm circle (the 64-sided circle a little under)
    const area = 400 - measureVolume(solid) / 1.6,
      stadium = 3.4 * 0.6 + Math.PI * 0.3 ** 2;
    assert.ok(
      Math.abs(area - stadium) < 0.01,
      `the hole's area ${area.toFixed(4)} mm², a stadium's ${stadium.toFixed(4)}`,
    );
  }
});
