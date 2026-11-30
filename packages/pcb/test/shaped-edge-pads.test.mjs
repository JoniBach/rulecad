// On a shaped board, a rectangular pad and a slotted hole are checked against the edge by their whole outline: a square
// pad whose corner hangs past a round board's rim, or a slot whose end runs out through it, fails. (They used to be
// tested by their centre, and a slot as a circle as wide as the slot, so both passed and the fab cut through copper.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, checks, shape } from '@rulecad/pcb';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
// A 30 mm round board: shape.circle's 32 points put one at 0° and one at 45°, both 15 mm out
const round = (parts) => render({ outline: shape.circle(30), thickness: 1.6, track: 0.25, parts, nets: {} });
const fails = (f) => f.filter((x) => x.level === 'fail' || x.level === 'warn').map((x) => x.text);
const said = (f) => f.map((x) => `${x.level}: ${x.text}`).join(' | ');
const outlineFail = (f) => f.find((x) => x.level === 'fail' && /outside the board's outline/.test(x.text));
const madeFail = (f) => f.find((x) => x.level === 'fail' && /can't be made as drawn/.test(x.text));

// A 4 mm square surface pad on the 45° line. Centred at 12.67 mm out (8.96, 8.96) its outer corner is 15.5 mm out, past
// the rim by 0.5 mm, while its centre is well inside
const squarePad = (at) => ({
  name: 'P1',
  x: at,
  y: at,
  layer: 'top',
  courtyard: null,
  pads: [{ pin: '1', smd: true, hint: '1', x: 0, y: 0, w: 4, h: 4 }],
});
const corner = 15.5 / Math.SQRT2 - 2,
  inward = 1 / Math.SQRT2; // 1 mm in along the 45° line

test("a square pad whose corner hangs past a round board's rim fails", async () => {
  const f = await checks(await round([squarePad(corner)]), { jlcpcb });
  assert.ok(outlineFail(f), `a fail about the outline (the check said: ${said(f)})`);
  assert.ok(!f.some((x) => x.level === 'pass' && /pads and holes inside/.test(x.text)), 'no pass for the outline');
});

test('the same pad 1 mm further in passes', async () => {
  const f = await checks(await round([squarePad(corner - inward)]), { jlcpcb });
  assert.deepEqual(fails(f), [], 'no fail or warning');
  assert.ok(
    f.some((x) => x.level === 'pass' && /all 1 pads and holes inside/.test(x.text)),
    said(f),
  );
});

// A plated pad with a 1 × 4 mm slot along y in a 1.6 × 4.6 mm rounded copper pad, on the 90° line. Centred at 13.3 mm,
// the slot's end is at 15.3 mm, 0.3 mm past the rim, though a circle as wide as the slot (1 mm) there would be inside
const slotted = (y, h = 4.6) => ({
  name: 'J1',
  x: 0,
  y,
  layer: 'top',
  courtyard: null,
  pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 1.6, rect: { w: 1.6, h, slot: [1, 4] } }],
});

test("a slot whose end runs out through a round board's rim fails, named, with how far it breaks out", async () => {
  const f = await checks(await round([slotted(13.3)]), { jlcpcb });
  const made = madeFail(f);
  assert.ok(made, `a fail that the board can't be made (the check said: ${said(f)})`);
  assert.match(
    made.text,
    /J1\.1's hole \(a 1 × 4 mm slot\) breaks through the board's edge by 0\.3\d* mm at \(0, 13\.3\)/,
  );
  assert.ok(outlineFail(f), `its copper is outside the outline too (the check said: ${said(f)})`);
});

test('the same slot 1 mm further in passes', async () => {
  const f = await checks(await round([slotted(12.3)]), { jlcpcb });
  assert.deepEqual(fails(f), [], 'no fail or warning');
  assert.ok(
    f.some((x) => x.level === 'pass' && /all 1 pads and holes inside/.test(x.text)),
    said(f),
  );
});

test("a slotted pad's copper end past the rim fails, though its slot is inside", async () => {
  // centred at 12.8 mm: the slot reaches 14.8 mm (inside), 5.6 mm of copper 15.6 mm (past the rim's 15 mm point at 90°)
  const f = await checks(await round([slotted(12.8, 5.6)]), { jlcpcb });
  assert.ok(!madeFail(f), `the slot itself is inside (the check said: ${said(f)})`);
  assert.ok(outlineFail(f), `a fail about the copper (the check said: ${said(f)})`);
});

test('a slot lying along the rim is tested as a slot, not as a circle as long as it', async () => {
  // a 4 × 1 mm slot along x, centred 13.3 mm out on the 90° line: its ends reach 13.9 mm, inside; a 4 mm circle there
  // would reach 15.3 mm
  const along = {
    ...slotted(13.3),
    pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 1.6, rect: { w: 4.6, h: 1.6, slot: [4, 1] } }],
  };
  const f = await checks(await round([along]), { jlcpcb });
  assert.deepEqual(fails(f), [], 'no fail or warning');
});

// Circuit JSON from elsewhere carries turned pads as rotated_rect and turned slots with a rotation: they're turned
// before they're tested
test('a pad or a slot turned 45 degrees is tested turned', async () => {
  // a 4 mm square at 12.5 mm on the 0° line reaches 14.5 mm square on; turned 45° its corner reaches 15.33 mm
  const json = await round([{ ...squarePad(0), x: 12.5, y: 0 }]);
  assert.deepEqual(fails(await checks(json, { jlcpcb })), [], 'square on, inside');
  const pad = json.find((e) => e.type === 'pcb_smtpad');
  Object.assign(pad, { shape: 'rotated_rect', ccw_rotation: 45 });
  assert.ok(outlineFail(await checks(json, { jlcpcb })), 'turned 45°, its corner is past the rim');

  // a 4 × 1 mm slot centred 13.3 mm out on the 90° line, along x: it reaches 13.9 mm out, inside; turned to run along
  // y, its end reaches 15.3 mm out
  const slot = await round([{ ...slotted(0), x: 0, y: 13.3, pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 1 }] }]);
  const h = slot.find((e) => e.type === 'pcb_plated_hole');
  Object.assign(h, {
    shape: 'pill',
    hole_shape: 'pill',
    hole_width: 4,
    hole_height: 1,
    outer_width: 4.4,
    outer_height: 1.4,
  });
  delete h.hole_diameter;
  delete h.outer_diameter;
  assert.ok(!madeFail(await checks(slot, { jlcpcb })), 'along x, inside');
  h.ccw_rotation = 90;
  assert.match(madeFail(await checks(slot, { jlcpcb }))?.text ?? '', /slot\) breaks through the board's edge/);
});

// A board with a notch: a square-cornered pad whose corners are all on the board, but whose middle lies across the
// notch, has copper over the gap the fab mills out
test('a square pad lying across a notch in the board fails, though its corners are all on the board', async () => {
  const notched = shape.polygon([
    [0, 0],
    [30, 0],
    [30, 20],
    [20, 20],
    [20, 10],
    [10, 10],
    [10, 20],
    [0, 20],
  ]);
  const at = (y) => ({
    ...squarePad(0),
    x: 15,
    y,
    pads: [{ pin: '1', smd: true, hint: '1', x: 0, y: 0, w: 14, h: 2 }],
  });
  const board = (y) => render({ outline: notched, thickness: 1.6, track: 0.25, parts: [at(y)], nets: {} });
  const across = await checks(await board(12), { jlcpcb });
  assert.ok(outlineFail(across), `a fail about the outline (the check said: ${said(across)})`);
  const below = await checks(await board(8), { jlcpcb });
  assert.ok(!outlineFail(below), `1 mm below the notch it is on the board (the check said: ${said(below)})`);
});
