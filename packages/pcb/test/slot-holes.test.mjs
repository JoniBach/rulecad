// A slotted hole (a long, narrow drilled hole, as a USB-C socket's legs need) is judged by its narrow side and drawn
// as a slot. The board check used to take a slot's width along x as its drill, so a 4 x 0.1 mm slot lying along x
// passed the fab's least drill as a 4 mm hole; and the 3D board cut every slot as a round hole as wide as its size
// along x. KiCad is told a least width of copper round a hole, and holds plated pads to it as well as vias: it was taken
// from the vias alone, so a pad the kit's own check passes could fail KiCad's (issue #1175).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import jscad from '@jscad/modeling';
import { render, checks, solids } from '@rulecad/pcb';
import { boardContext } from '../check-context.mjs';
import { kicadCli, kicadDrc, kicadProject } from '../kicad.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
// a 20 mm board, one part at its centre with a plated pad whose hole is a slot (w along x, h along y)
const board = (slot, more = {}) =>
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
    ...more,
  });

for (const slot of [
  [4, 0.1],
  [0.1, 4],
]) {
  test(`a ${slot[0]} x ${slot[1]} mm slot fails the least drill, by its 0.1 mm side`, async () => {
    const json = await board(slot),
      f = await checks(json, { jlcpcb });
    const drill = f.find((x) => x.code === 'pcb.drill');
    assert.deepEqual(
      [drill?.level, drill?.values.drill, drill?.values.least],
      ['fail', 0.1, 0.15],
      `a fail for the 0.1 mm drill (the check said: ${f.map((x) => `${x.level} ${x.code}: ${x.text}`).join(' | ')})`,
    );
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

// the least copper round a hole that KiCad is told of, and the kit's own verdict on the board's rings
const leastRing = (json, o) => JSON.parse(kicadProject(json, o).pro).board.design_settings.rules.min_via_annular_width;
const ringLevel = async (json, rules = jlcpcb) =>
  (await checks(json, { jlcpcb: rules })).find((f) => f.code === 'pcb.ring')?.level;

test("KiCad's least copper round a hole is no more than a pad that passes the kit's check has (#1175)", async () => {
  // a 4 x 0.8 mm slot with 0.2 mm of copper round it, on a board whose vias have 0.25 mm
  const json = await board([4.2, 0.8]);
  assert.equal(await ringLevel(json), 'warn', "over the fab's least, 0.18 mm");
  const least = leastRing(json);
  assert.ok(least <= 0.2 && least >= 0.19, `${least} mm, for a ring of 0.2 mm (KiCad draws its ends a little inside)`);
  // the vias' own where the pads have more, as before
  assert.equal(leastRing(await board([4, 0.6])), 0.25);
  // a pad under the fab's least fails both: KiCad is told the fab's least, not the pad's ring
  const thin = await board([4.3, 0.9]);
  assert.equal(await ringLevel(thin), 'fail');
  assert.equal(leastRing(thin), 0.18);
});

test("the fab's own least ring is what KiCad is told, where the board or its checks name one", async () => {
  const fab = { ...jlcpcb, annular_min: 0.13 },
    json = await board([4.3, 0.9], { fab });
  assert.equal(await ringLevel(json, fab), 'warn');
  assert.ok(leastRing(json) <= 0.15, 'a board that names its fab');
  let told;
  const plain = await board([4.3, 0.9]),
    asked = async (_, rules) => ((told = rules), null);
  await (await boardContext(plain, { jlcpcb: fab }, undefined, undefined, { kicadDrc: asked })).kicad();
  assert.ok(leastRing(plain, told) <= 0.15, "checks with the fab's figures");
});

test(
  "KiCad passes the ring of a plated slot that the kit's own check passes",
  { skip: !kicadCli() && "KiCad isn't installed" },
  async () => {
    const { errors } = (await kicadDrc(await board([4.2, 0.8]))) ?? assert.fail('no check by KiCad');
    assert.deepEqual(errors, []);
  },
);
