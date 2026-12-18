// A part's place on the board is the middle of its copper (pick-and-place and the KiCad export read it). A plated pad
// given as a rectangle or an oval (rect: { w, h }) with no round 'outer' size used to make that middle not-a-number:
// the KiCad board said '(at NaN NaN 0)' for the part and its pads, so KiCad could not read it, and the placement file
// said NaN too. Issue #805.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, kicadFiles, fabFiles } from '@rulecad/pcb';

// a 20 mm board with one part, J1, at (2, 1) with the plated pads given
const board = (pads, part = {}) =>
  render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [{ name: 'J1', x: 2, y: 1, layer: 'top', courtyard: null, pads, ...part }],
    nets: {},
  });
const component = (json) => json.find((e) => e.type === 'pcb_component');
const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, expected ${b}`);
const box = (json, [x, y, w, h]) => {
  const c = component(json);
  close(c.center.x, x, 'the centre x');
  close(c.center.y, y, 'the centre y');
  close(c.width, w, 'the width');
  close(c.height, h, 'the height');
};

test('a rectangular plated pad with no outer gives the part a real place, in KiCad and the placement file', async () => {
  const json = await board([{ pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 1.2, h: 2.4 } }]);
  box(json, [2, 1, 1.2, 2.4]);
  const kicad = (await kicadFiles(json, 'b'))['b.kicad_pcb'];
  assert.doesNotMatch(kicad, /NaN/, 'no NaN anywhere in the KiCad board');
  const at = kicad.match(/\(footprint[\s\S]*?\(at (\S+) (\S+)/);
  assert.ok(at, 'the part has a place in the KiCad board');
  assert.ok(Number.isFinite(Number(at[1])) && Number.isFinite(Number(at[2])), `its place is two numbers: ${at[0]}`);
  const cpl = (await fabFiles(json, 'b'))['b-cpl.csv'];
  const row = cpl.split('\n').find((l) => l.startsWith('J1,'));
  assert.ok(row, `J1 has a placement row:\n${cpl}`);
  const [, x, y] = row.split(',').map(Number);
  close(x, 2, 'the placement x');
  close(y, 1, 'the placement y');
});

test('two oval pads: the part is centred on their copper, which sets its size', async () => {
  const json = await board([
    { pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 1.2, h: 2.4 } },
    { pin: '2', x: 2.54, y: 0, hole: 0.6, rect: { w: 1.2, h: 2.4 } },
  ]);
  box(json, [2 + 1.27, 1, 2.54 + 1.2, 2.4]);
});

// Where a pad gives both, outer sets the part's box, as it did: measuring a larger rectangle there would move the
// place of parts the thin module's route was made round (its USB-C socket's slotted legs), and so its copper. The
// issue asked for the larger of the two; that waits for a re-route of the module (see the change note)
test('a pad giving both outer and rect: outer sets the box, as before', async () => {
  box(await board([{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 1, rect: { w: 1.2, h: 2.4 } }]), [2, 1, 1, 1]);
  box(await board([{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 3, rect: { w: 1.2, h: 2.4 } }]), [2, 1, 3, 3]);
});

test('a rectangular pad turned with its part, and one turned on its part, measured as drawn', async () => {
  // a quarter turn of the part swaps the rectangle's sides
  box(await board([{ pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 1.2, h: 2.4 } }], { rotation: 90 }), [2, 1, 2.4, 1.2]);
  // a pad turned 45° on its part: its copper's box square to the board round the turned rectangle
  const s = Math.SQRT1_2 * (1.2 + 2.4);
  const json = await board([{ pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 1.2, h: 2.4, turn: 45 } }]);
  box(json, [2, 1, s, s]);
  assert.doesNotMatch((await kicadFiles(json, 'b'))['b.kicad_pcb'], /NaN/);
});

test('a plated pad with neither outer nor rect is refused by name', async () => {
  await assert.rejects(board([{ pin: '1', x: 0, y: 0, hole: 0.6 }]), (e) => {
    assert.match(e.message, /part J1, pad 1: a plated pad needs the size of its copper/);
    return true;
  });
  await assert.rejects(
    board([{ pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 1.2 } }]),
    /part J1, pad 1: its rect's h is/,
  );
  await assert.rejects(
    board([{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 'big', rect: { w: 1.2, h: 2.4 } }]),
    /part J1, pad 1: its outer is/,
  );
});

// A castellated pad's tracks join it part-way across its round copper (outer): with a rect and no outer, that join
// was not-a-number, so the pad's port had no place
test('a castellated pad with a rect and no outer is refused by name', async () => {
  await assert.rejects(
    board([{ pin: '1', x: 7.5, y: 0, hole: 0.6, castellated: true, rect: { w: 1.2, h: 2.4 } }]),
    /part J1, pad 1: a castellated pad \(a half hole on the board's edge\) needs outer/,
  );
});
