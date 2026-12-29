// Pads brought in from KiCad (fromKicad, or a whole board by clone) come out at the fab as the footprint drew them. A
// surface pad turned by other than a quarter turn used to be laid with no solder paste, so an assembler would not
// paste it and the part would not be soldered; and a square through-hole pad (KiCad's rect with equal sides, which
// often marks pin 1) was made round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKicad, fromKicadPcb, clone, footprint, learnPlacement, part, render, fabFiles } from '@rulecad/pcb';
import { outputs, sameCircuit, solids } from '@rulecad/pcb';

const mod = (pads) =>
  `(footprint "Test" (layer "F.Cu")\n${pads}\n  (fp_line (start -4 -4) (end 4 4) (layer "F.CrtYd"))\n)`;
const board = (parts) => ({ center: { x: 0, y: 0 }, width: 30, height: 30, thickness: 1.6, track: 0.25, parts });
const near = (a, b, what, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a}, not ${b}`);

test('an SMD pad turned 30 degrees gets a paste opening, in the circuit and in the paste Gerber', async () => {
  const data = fromKicad(mod('  (pad "1" smd rect (at 1 0.5 30) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask"))'));
  assert.ok(data.pads[0].points, 'kept as its outline');
  const json = await render(board([footprint('U1', data, 0, 0)]));
  const pad = json.find((e) => e.type === 'pcb_smtpad');
  assert.equal(pad.shape, 'polygon');
  const paste = json.filter((e) => e.type === 'pcb_solder_paste');
  assert.equal(paste.length, 1, 'one paste opening');
  const [p] = paste;
  assert.equal(p.shape, 'polygon');
  assert.equal(p.layer, 'top');
  assert.equal(p.pcb_smtpad_id, pad.pcb_smtpad_id);
  assert.equal(p.points.length, pad.points.length, 'the pad outline, corner for corner');
  // each corner pulled in towards the pad's centre, to 90% of its distance (as a plain pad's opening)
  const cx = pad.points.reduce((s, q) => s + q.x, 0) / pad.points.length,
    cy = pad.points.reduce((s, q) => s + q.y, 0) / pad.points.length;
  near(cx, 1, 'pad centre x');
  near(cy, -0.5, 'pad centre y');
  pad.points.forEach((q, i) => {
    near(p.points[i].x, cx + (q.x - cx) * 0.9, `corner ${i} x`);
    near(p.points[i].y, cy + (q.y - cy) * 0.9, `corner ${i} y`);
  });
  const fab = await fabFiles(json, 't');
  // the paste Gerber has a region (G36 ... G37) for the opening
  assert.match(fab['t.GTP'] ?? '', /G36\*[\s\S]*G37\*/, 'the paste Gerber draws the opening');
});

test('a square through-hole pad stays square, and a rect pad keeps its square corners', async () => {
  const data = fromKicad(
    mod(
      [
        '  (pad "1" thru_hole rect (at 0 0) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))',
        '  (pad "2" thru_hole oval (at 2.54 0) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))',
        '  (pad "3" thru_hole roundrect (at 5.08 0) (size 1.7 1.7) (drill 1) (roundrect_rratio 0.2) (layers "*.Cu" "*.Mask"))',
        '  (pad "4" thru_hole rect (at -2.54 0) (size 1.7 2.4) (drill 1) (layers "*.Cu" "*.Mask"))',
        '  (pad "5" thru_hole oval (at -5.08 0) (size 1.7 2.4) (drill 1) (layers "*.Cu" "*.Mask"))',
      ].join('\n'),
    ),
  );
  const json = await render(board([footprint('U1', data, 0, 0)]));
  const hole = (pin) =>
    json.find((e) => e.type === 'pcb_plated_hole' && e.port_hints?.[1] === `pin${pin}`) ?? assert.fail(`pin ${pin}`);
  const sq = hole(1);
  assert.equal(sq.shape, 'circular_hole_with_rect_pad', 'square copper, not a ring');
  near(sq.rect_pad_width, 1.7, 'width');
  near(sq.rect_pad_height, 1.7, 'height');
  assert.equal(sq.rect_border_radius, 0, 'square corners');
  assert.equal(hole(2).shape, 'circle', 'a round (oval, equal sides) pad stays round');
  near(hole(3).rect_border_radius, 0.34, 'a rounded square keeps its corners');
  assert.equal(hole(4).rect_border_radius, 0, 'a rect pad keeps square corners');
  near(hole(5).rect_border_radius, 0.85, 'an oval pad keeps its round ends');
  // the Gerber writer draws square copper for it (it draws rect pads with corners at the pad's size)
  const fab = await fabFiles(json, 't');
  assert.match(fab['t.GTL'], /%ADD\d+R,1\.7\d*X1\.7\d*/, 'a 1.7 mm square aperture on the copper');
});

test('a square through-hole pad turned by other than a quarter turn is refused, by name', () => {
  assert.throws(
    () => fromKicad(mod('  (pad "1" thru_hole rect (at 0 0 45) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))')),
    /pad "1" is turned 45°/,
  );
});

// A board whose header has a square pin 1 and a resistor turned 30 degrees, for clone
const KICAD = `(kicad_pcb (version 20211014) (generator pcbnew)
  (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (net 0 "") (net 1 "A") (net 2 "B")
  (footprint "R:R_0603" (layer "F.Cu") (at 10 5 30) (property "Reference" "R1")
    (pad "1" smd rect (at -0.8 0 30) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 1 "A"))
    (pad "2" smd rect (at 0.8 0 30) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 2 "B")))
  (footprint "J:Pins" (layer "F.Cu") (at 4 5) (property "Reference" "J1")
    (pad "1" thru_hole rect (at 0 0) (size 1.7 1.7) (drill 1) (layers *.Cu *.Mask) (net 1 "A"))
    (pad "2" thru_hole oval (at 0 2.54) (size 1.7 1.7) (drill 1) (layers *.Cu *.Mask) (net 2 "B")))
  (gr_line (start 0 0) (end 20 0) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 20 0) (end 20 10) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 10) (end 20 10) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 10) (end 0 0) (layer "Edge.Cuts") (width 0.1))
)`;

test('clone: a turned SMD pad gets paste, a square header pad stays square', async () => {
  const k = clone(fromKicadPcb(KICAD));
  const json = await render({ outline: k.outline, thickness: 1.6, track: 0.2, parts: k.parts, nets: {} });
  const pads = json.filter((e) => e.type === 'pcb_smtpad');
  assert.equal(pads.length, 2);
  assert.ok(pads.every((p) => p.shape === 'polygon'));
  const paste = json.filter((e) => e.type === 'pcb_solder_paste');
  assert.deepEqual(
    paste.map((p) => p.pcb_smtpad_id).sort(),
    pads.map((p) => p.pcb_smtpad_id).sort(),
    'each turned pad has its paste opening',
  );
  const holes = json.filter((e) => e.type === 'pcb_plated_hole');
  const sq = holes.find((e) => e.port_hints?.[1] === 'pin1') ?? assert.fail('no pin 1');
  assert.equal(sq.shape, 'circular_hole_with_rect_pad');
  assert.equal(sq.rect_border_radius, 0);
  assert.equal(holes.find((e) => e.port_hints?.[1] === 'pin2')?.shape, 'circle', 'the round pad stays round');
});

test('clone: a surface pad on a part at 45 degrees keeps its round copper and its corners', async () => {
  // (they were squares and rectangles with square corners, turned, their corners out past the copper of the source)
  const text = KICAD.replace(/\(footprint "R:R_0603"[\s\S]*?\n {2}\(footprint/, (r) =>
    r
      .replaceAll(' 30)', ' 45)')
      .replace('smd rect (at -0.8 0 45) (size 0.8 0.9)', 'smd circle (at -0.8 0 45) (size 0.8 0.8)')
      .replace('smd rect (at 0.8 0 45) (size 0.8 0.9)', 'smd oval (at 0.8 0 45) (size 0.6 1.4)'),
  );
  const k = clone(fromKicadPcb(text)),
    json = await render({ outline: k.outline, thickness: 1.6, track: 0.2, parts: k.parts, nets: {} });
  const [round, oval] = json.filter((e) => e.type === 'pcb_smtpad');
  assert.deepEqual([round.shape, round.radius], ['circle', 0.4]);
  // the oval's ends are round: no point of it is past half its length, 0.7 mm, from its centre
  const far = oval.points.map((p) => Math.hypot(p.x - 0.8 * Math.SQRT1_2, p.y - 0.8 * Math.SQRT1_2));
  near(Math.max(...far), 0.7, "the oval's half length", 1e-3);
});

// A USB socket as KiCad's library draws some: a surface pad whose copper is set off its place (KiCad writes that as a
// drill with an offset and no size), and an unplated slot for a locating peg
const SOCKET = (turn, peg) => `(kicad_pcb (version 20221018) (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 1 "V") (net 2 "G")
  (footprint "C:USB" (layer "F.Cu") (at 10 10 ${turn}) (property "Reference" "J1")
    (pad "1" smd rect (at 0 0 ${turn}) (size 1 2) (drill (offset 0.2 0)) (layers "F.Cu") (net 1 "V"))
    (pad "2" smd rect (at 3 0 ${turn}) (size 1 2) (layers "F.Cu") (net 2 "G"))
    (pad "" np_thru_hole oval (at 6 0 ${turn}) (size 0.6 1.7) (drill ${peg}) (layers "*.Cu")))
  (footprint "H:Slot" (layer "F.Cu") (at 25 25) (pad "" np_thru_hole oval (at 0 0) (size 2 4) (drill oval 2 4) (layers "*.Cu")))
  (gr_rect (start 0 0) (end 30 30) (layer "Edge.Cuts")))`;

test('a KiCad board with a surface pad off its place and an unplated slot is read, cloned and drawn', async () => {
  for (const [turn, pad, hole] of [
    [0, [-4.8, 5], [1, 5]],
    [90, [-5, 5.2], [-5, 11]],
  ]) {
    const circuit = fromKicadPcb(SOCKET(turn, 'oval 0.6 1.7')),
      [j1] = circuit.parts;
    assert.deepEqual([j1.pads[0].x, j1.pads[0].y], [0.2, 0], 'the copper is moved');
    assert.ok(!('hole' in j1.pads[0]) && !('hole_offset' in j1.pads[0]), 'and no hole is made of it');
    // a round hole that takes all of the slot, and the slot's own sizes
    assert.deepEqual(j1.holes, [{ x: 6, y: 0, d: 1.7, slot: [0.6, 1.7] }]);
    assert.deepEqual(circuit.holes, [{ x: 10, y: -10, d: 4, slot: [2, 4] }]);
    assert.deepEqual(learnPlacement(circuit), []);
    const k = clone(circuit);
    assert.match(
      k.notes.join('\n'),
      /as wide as the slot is long: J1's 0\.6 x 1\.7 mm as 1\.7 mm, the board's 2 x 4 mm/,
    );
    const json = await render({ thickness: 1.6, track: 0.25, ...k });
    const [p] = json.filter((e) => e.type === 'pcb_smtpad'),
      [peg, own] = json.filter((e) => e.type === 'pcb_hole');
    near(p.x, pad[0], 'the pad, x');
    near(p.y, pad[1], 'the pad, y');
    near(peg.x, hole[0], 'the peg, x');
    near(peg.y, hole[1], 'the peg, y');
    assert.deepEqual([peg.hole_diameter, own.hole_diameter], [1.7, 4]);
    assert.ok(solids(json, { thickness: 1.6 }).board);
    assert.deepEqual(
      sameCircuit(json, circuit).map((f) => f.level),
      ['pass'],
    );
  }
  assert.throws(() => fromKicadPcb(SOCKET(0, '(offset 1 0)')), {
    code: 'pcb.file',
    message: /"C:USB"'s pad "" has no/,
  });
});

test('a rule set cloned before slots were read, its hole with no size, is still cloned; render names the hole', async () => {
  const circuit = JSON.parse(JSON.stringify(fromKicadPcb(SOCKET(0, 'oval 0.6 1.7')), (k, v) => (k === 'd' ? null : v)));
  assert.deepEqual(learnPlacement(circuit), []);
  const k = clone(circuit);
  assert.equal(k.parts.length, 1);
  await assert.rejects(render({ thickness: 1.6, track: 0.25, ...k, holes: [] }), {
    code: 'pcb.input',
    field: 'board.parts[0].holes[0].d',
    message: 'part J1, hole 1: d is null, and it must be a number, in mm',
  });
});

test("a standard footprint's round pads and its pad of any shape have their size, and the board is made", async () => {
  // (they had no width: the check and the fab files stopped at them)
  const made = async (name, layer) => {
    const json = await render(board([{ ...part('U1', name, 2, 1, { rotation: 90, layer }), ftype: 'simple_chip' }]));
    const { center, width, height } = json.find((e) => e.type === 'pcb_component');
    for (const n of [center.x, center.y, width, height]) assert.ok(Number.isFinite(n), `${name}: ${n}`);
    assert.equal(outputs(json).board_w, 30);
    assert.ok(Object.keys(await fabFiles(json, 't')).length > 5);
    return json.filter((e) => e.type === 'pcb_smtpad');
  };
  for (const layer of ['top', 'bottom']) {
    const [ball, ...rest] = await made('bga64', layer);
    assert.deepEqual([ball.shape, ball.radius, rest.length], ['circle', 0.2, 63]);
    const tab = (await made('sot89', layer)).find((e) => e.shape === 'polygon');
    assert.equal(tab.points.length, 8);
  }
});
