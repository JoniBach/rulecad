// Pads brought in from KiCad (fromKicad, or a whole board by clone) come out at the fab as the footprint drew them. A
// surface pad turned by other than a quarter turn used to be laid with no solder paste, so an assembler would not
// paste it and the part would not be soldered; and a square through-hole pad (KiCad's rect with equal sides, which
// often marks pin 1) was made round. Every pad's paste has the shape of the pad and lies on it (#1150): it was a
// rectangle, 90% of the pad's size, whatever the pad's shape, so on a round, oval or rounded pad its corners were laid on
// the board beside the copper. And bare copper (KiCad's connect pads: an edge connector's contacts, the land round a
// mounting hole) is copper with no paste, on its own side of the board (#1149): a board with one was read and cloned,
// and then could not be drawn. The autorouter's tracks find a contact by its side and its net (#1157): one with another
// behind it, as most edge connectors have, was often taken for that other, and the board refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fromKicad, fromKicadPcb, clone, footprint, learnPlacement, part, render, fabFiles } from '@rulecad/pcb';
import { checks, holes as holesOf, kicadFiles, outputs, routeStore, sameCircuit, solids } from '@rulecad/pcb';
import jscad from '@jscad/modeling';
import { kicadCli, kicadFab } from '../kicad.mjs';
import { byCode, firstByCode } from '../../../test/assert.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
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

test('a square through-hole pad turned by other than a quarter turn is read turned (#1151; it was refused)', async () => {
  const data = fromKicad(
    mod('  (pad "1" thru_hole rect (at 0 0 45) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))'),
  );
  assert.deepEqual(data.pads[0].rect, { w: 1.7, h: 1.7, offset: [0, 0], turn: 45, corner: 0 });
  const [hole] = ofType(await render(board([footprint('J1', data, 0, 0)])), 'pcb_plated_hole');
  assert.deepEqual([hole.rect_pad_width, hole.rect_ccw_rotation, hole.rect_border_radius], [1.7, 45, 0]);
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
    // the slot's own sizes, its turn (in its part's frame, or the board's) and its longer side
    assert.deepEqual(j1.holes, [{ x: 6, y: 0, d: 1.7, slot: [0.6, 1.7], turn: 0 }]);
    assert.deepEqual(circuit.holes, [{ x: 10, y: -10, d: 4, slot: [2, 4], turn: 0 }]);
    assert.deepEqual(learnPlacement(circuit), []);
    const k = clone(circuit);
    assert.doesNotMatch(k.notes.join('\n'), /slot/, 'nothing to say: a slot is drilled as a slot');
    const json = await render({ thickness: 1.6, track: 0.25, ...k });
    const [p] = json.filter((e) => e.type === 'pcb_smtpad'),
      [peg, own] = json.filter((e) => e.type === 'pcb_hole');
    near(p.x, pad[0], 'the pad, x');
    near(p.y, pad[1], 'the pad, y');
    near(peg.x, hole[0], 'the peg, x');
    near(peg.y, hole[1], 'the peg, y');
    assert.deepEqual([peg.hole_width, peg.hole_height, peg.ccw_rotation], [0.6, 1.7, turn]);
    assert.deepEqual([own.hole_width, own.hole_height, own.ccw_rotation], [2, 4, 0]);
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

// The slots a drill file cuts, each as its tool and its two ends, the lower end first
const slotsIn = (drl) => {
  const tools = Object.fromEntries([...drl.matchAll(/^T(\d+)C([\d.]+)/gm)].map((m) => [m[1], Number(m[2])]));
  let tool;
  return drl.split(/\r?\n/).flatMap((line) => {
    const pick = line.match(/^T(\d+)$/),
      cut = line.match(/^X(-?[\d.]+)Y(-?[\d.]+)G85X(-?[\d.]+)Y(-?[\d.]+)/);
    if (pick) tool = tools[pick[1]];
    if (!cut) return [];
    const [a, b] = [cut.slice(1, 3).map(Number), cut.slice(3, 5).map(Number)];
    return [[tool, ...(a[1] < b[1] ? [a, b] : [b, a]).flat()]];
  });
};
test("a cloned board's drill file has its USB socket's slot where the source has it, turned or on the back (#1138)", async () => {
  for (const [turn, side] of [
    [0, 'F'],
    [90, 'F'],
    [30, 'F'],
    [30, 'B'],
  ]) {
    // (KiCad gives a pad's place in its footprint's frame, before its turn, and its own turn as it is on the board)
    const source = SOCKET(turn, 'oval 0.6 1.7').replace('(layer "F.Cu") (at 10 10', `(layer "${side}.Cu") (at 10 10`),
      json = await render({ thickness: 1.6, track: 0.25, ...clone(fromKicadPcb(source)) }),
      what = `turned ${turn} on ${side}.Cu`;
    const t = (turn * Math.PI) / 180,
      [x, y] = [-5 + 6 * Math.cos(t), 5 + 6 * Math.sin(t)], // the socket at (-5, 5), its peg 6 mm along it
      [dx, dy] = [-0.55 * Math.sin(t), 0.55 * Math.cos(t)]; // half of 1.7 mm less 0.6 mm
    const wanted = [
      [0.6, ...(turn === 90 ? [x + dx, y + dy, x - dx, y - dy] : [x - dx, y - dy, x + dx, y + dy])],
      [2, 10, -11, 10, -9],
    ];
    const files = await fabFiles(json, 't'),
      npth = Object.entries(files).find(([k]) => /NPTH/i.test(k))[1],
      cut = slotsIn(npth);
    assert.equal(cut.length, 2, `${what}: both slots cut`);
    cut.forEach((c, i) => {
      // (one lying flat may be given from either end)
      const ends = (q) => [q[0], ...(Math.abs(q[2] - q[4]) < 1e-3 && q[1] > q[3] ? [...q.slice(3), ...q.slice(1, 3)] : q.slice(1))]; // prettier-ignore
      ends(c).forEach((v, j) => near(v, ends(wanted[i])[j], `${what}, slot ${i + 1}, its figure ${j + 1}`, 2e-3));
    });
    // KiCad's own file says the same, read back: the slot's place, its sizes and its turn
    const back = fromKicadPcb((await kicadFiles(json, 't'))['t.kicad_pcb']),
      peg = back.parts[0].holes?.[0] ?? assert.fail(`${what}: no hole in KiCad's file`),
      own = back.holes.find((h) => h.slot);
    assert.deepEqual([peg.slot, own.slot, own.turn], [[0.6, 1.7], [2, 4], 0], what);
    const q = back.parts[0],
      face = q.layer === 'bottom' ? -1 : 1;
    near((((face * (peg.turn + q.rotation)) % 180) + 180) % 180, turn, `${what}: its turn in KiCad's file`, 1e-3);
  }
});

test(
  "KiCad drills a cloned board's unplated slots as slots, on a turned part too",
  { skip: !kicadCli() && "KiCad isn't installed" },
  async () => {
    const json = await render({ thickness: 1.6, track: 0.25, ...clone(fromKicadPcb(SOCKET(30, 'oval 0.6 1.7'))) });
    const files = await kicadFab(json, 't', { allow: () => true }); // (it refuses a drill file that isn't the design's)
    assert.deepEqual(
      slotsIn(files['t-NPTH.DRL'])
        .map(([d]) => d)
        .sort(),
      [0.6, 2],
    );
  },
);

test('copper keeps its room from a slot along its whole length, and no more at its sides (#1138)', async () => {
  // a slot 1 x 5 mm, standing: a round hole that takes it all would reach 2.5 mm to each side
  const hole = { x: 0, y: 0, slot: [1, 5] },
    smd = (x, y) => ({ pin: '1', smd: true, x, y, w: 1, h: 1 }),
    failed = async (at, turn = 0) =>
      firstByCode(
        await checks(
          await render({
            ...board([{ name: 'U1', x: 0, y: 0, layer: 'top', courtyard: null, pads: [smd(...at)] }]),
            holes: [{ ...hole, turn }],
          }),
          { jlcpcb },
        ),
        'pcb.drc',
      );
  assert.equal((await failed([1.5, 0])).level, 'pass', 'a pad 0.5 mm from its side has room');
  assert.match((await failed([0, 2.8]))?.text ?? '', /hole/i, 'one over its end has none');
  assert.match((await failed([1.5, 0], 90))?.text ?? '', /hole/i, 'nor has the first with the slot laid flat');
  // turned 45 degrees, its box reaches past the pad and the slot itself does not
  assert.equal((await failed([1.9, 1.9], 45)).level, 'pass', 'one in the corner of its box has room');
  assert.match((await failed([-1.9, 1.9], 45))?.text ?? '', /hole/i, 'one over its end, turned, has none');
  // the solid is cut by the slot: 1 x 4 mm and a 1 mm circle, through 1.6 mm
  const json = await render({ ...board([]), holes: [hole] });
  const taken = 30 * 30 * 1.6 - jscad.measurements.measureVolume(solids(json, { thickness: 1.6 }).board);
  near(taken, (4 + Math.PI / 4) * 1.6, 'what the solid loses', 0.05);
  assert.deepEqual(outputs(json).board_w, 30);
  assert.deepEqual(holesOf(json), [{ x: 0, y: 0, d: 1, slot: [1, 5], turn: 0 }], 'what a case reads of it');
});

test("a plane, and a plane's via, keep the board's gap from a slot's whole length, and no more at its sides (#1138)", async () => {
  // U1.1 gets its via 1 mm to the right, 0.8 mm across, where there is room; the slot is 1 x 5 mm
  const planed = (x, rotation) =>
    render({
      ...board([
        {
          name: 'U1',
          x: 0,
          y: 0,
          layer: 'top',
          courtyard: null,
          pads: [{ pin: '1', smd: true, x: 0, y: 0, w: 1, h: 1 }],
        },
        {
          name: 'J1',
          x,
          y: 0,
          layer: 'top',
          rotation,
          courtyard: null,
          pads: [{ pin: '1', smd: true, x: 0, y: 6, w: 1, h: 1 }],
          holes: [{ x: 0, y: 0, slot: [1, 5] }],
        },
      ]),
      layers: 4,
      planes: { GND: { layer: 'inner1', pins: ['U1.1'] } },
    });
  const reach = (json, p) => {
    const t = (ofType(json, 'pcb_hole')[0].ccw_rotation * Math.PI) / 180,
      h = ofType(json, 'pcb_hole')[0],
      end = (k) => ({ x: h.x - 2 * k * Math.sin(t), y: h.y + 2 * k * Math.cos(t) });
    return toSide(p, end(-1), end(1)) - 0.5;
  };
  for (const [what, x, rotation, stays] of [
    ["the slot's side 0.25 mm from the via", 2.15, 0, true],
    ["the slot's end 0.1 mm from it", 4, 90, false],
  ]) {
    const json = await planed(x, rotation),
      [via] = ofType(json, 'pcb_via');
    assert.equal(Math.hypot(via.x - 1, via.y) < 1e-6, stays, `${what}: the via at ${via.x}, ${via.y}`);
    assert.ok(reach(json, via) - 0.4 >= 0.2 - 1e-6, `${what}: ${reach(json, via) - 0.4} mm`);
    const [pour] = ofType(json, 'pcb_copper_pour'),
      ring = pour.brep_shape.inner_rings.map((r) => r.vertices.map((p) => reach(json, p))).find((r) => Math.max(...r) < 1); // prettier-ignore
    assert.ok(ring, `${what}: the plane is cut round the slot, close to it all the way`);
    assert.ok(Math.min(...ring) > -0.01, `${what}: and not over it: ${Math.min(...ring)} mm`);
    const fails = (await checks(json, { jlcpcb })).filter((f) => f.level === 'fail');
    assert.deepEqual(fails, [], what);
  }
});

test('a rule set cloned before slots had their turn is drilled round as it was, and its clone says so', async () => {
  const circuit = JSON.parse(
    JSON.stringify(fromKicadPcb(SOCKET(0, 'oval 0.6 1.7')), (k, v) => (k === 'turn' ? undefined : v)),
  );
  const k = clone(circuit);
  assert.match(k.notes.join('\n'), /as wide as the slot is long: J1's 0\.6 x 1\.7 mm as 1\.7 mm, the board's 2 x 4 mm/);
  const drilled = ofType(await render({ thickness: 1.6, track: 0.25, ...k }), 'pcb_hole');
  assert.deepEqual(
    drilled.map((e) => [e.hole_shape, e.hole_diameter]),
    [
      ['circle', 1.7],
      ['circle', 4],
    ],
  );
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

const ofType = (json, type) => json.filter((e) => e.type === type);

// ---------- shapes, worked out here from the elements alone ----------

// How far a point is from a line's piece
const toSide = (p, a, b) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y],
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
// A rectangle's or a pill's corner radius: half its shorter side at most
const cornerOf = (e) => Math.min(e.radius ?? e.corner_radius ?? 0, e.width / 2, e.height / 2);
// How far a point is inside a shape's edge (below 0: outside it)
function depth(e, p) {
  if (e.shape === 'circle') return e.radius - Math.hypot(p.x - e.x, p.y - e.y);
  if (e.shape === 'polygon') {
    let inside = false,
      d = Infinity;
    e.points.forEach((a, i) => {
      const b = e.points[(i + 1) % e.points.length];
      d = Math.min(d, toSide(p, a, b));
      if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside;
    });
    return inside ? d : -d;
  }
  // a rectangle, its corners rounded to r
  const r = cornerOf(e),
    x = Math.abs(p.x - e.x) - (e.width / 2 - r),
    y = Math.abs(p.y - e.y) - (e.height / 2 - r);
  return r - Math.hypot(Math.max(x, 0), Math.max(y, 0)) - Math.min(Math.max(x, y), 0);
}
// Points all round a shape's edge: along an outline's sides, or out from the middle in every direction, a rectangle's
// corners among them, as far as the shape goes
function edgeOf(e) {
  if (e.shape === 'polygon')
    return e.points.flatMap((a, i) => {
      const b = e.points[(i + 1) % e.points.length];
      return Array.from({ length: 20 }, (_, k) => ({
        x: a.x + ((b.x - a.x) * k) / 20,
        y: a.y + ((b.y - a.y) * k) / 20,
      }));
    });
  const [w, h] = e.shape === 'circle' ? [2 * e.radius, 2 * e.radius] : [e.width, e.height],
    around = Array.from({ length: 360 }, (_, k) => (k * Math.PI) / 180),
    corners = [1, -1].flatMap((i) => [1, -1].map((k) => Math.atan2(i * h, k * w)));
  return [...around, ...corners].map((a) => {
    const at = (l) => ({ x: e.x + l * Math.cos(a), y: e.y + l * Math.sin(a) });
    let [lo, hi] = [0, Math.hypot(w, h)];
    for (let i = 0; i < 50; i++) {
      const m = (lo + hi) / 2;
      if (depth(e, at(m)) >= 0) lo = m;
      else hi = m;
    }
    return at(lo);
  });
}
const areaOf = (e) => {
  if (e.shape === 'circle') return Math.PI * e.radius ** 2;
  if (e.shape === 'polygon')
    return Math.abs(
      e.points.reduce((sum, a, i) => {
        const b = e.points[(i + 1) % e.points.length];
        return sum + a.x * b.y - b.x * a.y;
      }, 0) / 2,
    );
  return e.width * e.height - (4 - Math.PI) * cornerOf(e) ** 2;
};
// Every opening for paste lies on its own pad's copper, on its side of the board, clear of the edge: the least distance
// left to the edge, over the pads
function onItsPad(json, what) {
  const pads = new Map(ofType(json, 'pcb_smtpad').map((e) => [e.pcb_smtpad_id, e]));
  let least = Infinity;
  for (const paste of ofType(json, 'pcb_solder_paste')) {
    const pad = pads.get(paste.pcb_smtpad_id);
    assert.equal(paste.layer, pad.layer, what);
    const d = Math.min(...edgeOf(paste).map((p) => depth(pad, p)));
    assert.ok(
      d > 1e-6,
      `${what}: paste (${paste.shape}) ${d < 0 ? `${-d} mm past` : 'at'} the edge of its ${pad.shape}`,
    );
    least = Math.min(least, d);
  }
  return least;
}

// ---------- paste of the pad's own shape ----------

const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]]; // prettier-ignore
const FREE = {
  L,
  'an L the other way round': [...L].reverse(),
  U: [[0, 0], [3, 0], [3, 3], [2.4, 3], [2.4, 0.6], [0.6, 0.6], [0.6, 3], [0, 3]], // prettier-ignore
  'a corner cut off, its middle on the cut': [[0, 0], [2, 0], [0, 2]], // prettier-ignore
  'a point given twice': [[0, 0], [3, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]], // prettier-ignore
  T: [[-1, -1], [1, -1], [1, 0], [0.3, 0], [0.3, 1], [-0.3, 1], [-0.3, 0], [-1, 0]], // prettier-ignore
};
const PLAIN = {
  round: { w: 2, h: 2, circle: true },
  rectangular: { w: 2, h: 1 },
  rounded: { w: 2, h: 1, corner: 0.25 },
  'an oval lying down': { w: 2, h: 1, corner: 0.5 },
  'an oval standing up': { w: 0.6, h: 1.5, corner: 0.3 },
  'a square rounded all the way': { w: 1, h: 1, corner: 0.5 },
  'corners rounded past the half': { w: 2, h: 1, corner: 3 },
};
const single = (pad, o = {}) =>
  board([{ name: 'U1', ftype: 'simple_chip', x: 2, y: 1, layer: 'top', courtyard: null, ...o,
    pads: [{ pin: 'pin1', smd: true, hint: '1', x: 1, y: 0.5, ...pad }] }]); // prettier-ignore

test("no point of a pad's paste lies off its copper, whatever its shape, and it covers the same share of it", async () => {
  const pads = [
    ...Object.entries(PLAIN),
    ...Object.entries(FREE).map(([name, points]) => [name, { points: points.map(([x, y]) => [x + 1, y + 0.5]) }]),
  ];
  for (const [name, pad] of pads)
    for (const o of [{}, { rotation: 90 }, { layer: 'bottom', rotation: 270 }]) {
      const json = await render(single(pad, o)),
        what = `${name}, ${o.layer ?? 'top'}, turned ${o.rotation ?? 0}`;
      onItsPad(json, what);
      const [copper] = ofType(json, 'pcb_smtpad'),
        [paste, ...more] = ofType(json, 'pcb_solder_paste');
      assert.equal(more.length, 0, what);
      // (each side 90% of the pad's: 81% of its area. An outline of points cuts across the corners' arcs)
      near(areaOf(paste) / areaOf(copper), 0.81, `${what}: the share it covers`, 0.002);
    }
});

test('copper with an arm too narrow for the usual share gets the most paste that arm has room for', async () => {
  // (a block 3 x 3 mm, and an arm 0.1 mm wide round its corner: paste moved in by half that would close it)
  const points = [[0, 0], [3, 0], [3, 3], [0.1, 3], [0.1, 4], [4, 4], [4, 4.1], [0, 4.1]]; // prettier-ignore
  const json = await render(single({ points }));
  onItsPad(json, 'a narrow arm');
  const [copper] = ofType(json, 'pcb_smtpad'),
    [paste] = ofType(json, 'pcb_solder_paste'),
    share = areaOf(paste) / areaOf(copper);
  assert.ok(share > 0.81 && share < 1, `${share} of the copper`);
});

test('paste is round on a round pad, an oval on an oval, and rounded on a rounded one, in the fab files too', async () => {
  const pasteOf = async (pad) => {
    const json = await render(single(pad)),
      [paste] = ofType(json, 'pcb_solder_paste');
    const gerber = (await fabFiles(json, 't'))['t.GTP'].split('G04 aperture START LIST*')[1];
    return { paste, gerber };
  };
  const round = await pasteOf(PLAIN.round);
  assert.deepEqual([round.paste.shape, round.paste.radius], ['circle', 0.9]);
  assert.match(round.gerber, /C,1\.80*\*%[\s\S]*D03\*/, 'a round aperture, 1.8 mm');
  const oval = await pasteOf(PLAIN['an oval lying down']);
  assert.deepEqual(
    [oval.paste.shape, oval.paste.width, oval.paste.height, oval.paste.radius],
    ['pill', 1.8, 0.9, 0.45],
  );
  assert.match(oval.gerber, /HORZPILL,1\.80*X0\.90*X0\.90*X0\.450*\*%[\s\S]*D03\*/, 'a pill 1.8 x 0.9 mm');
  const upright = await pasteOf(PLAIN['an oval standing up']);
  assert.match(upright.gerber, /VERTPILL,0\.540*X1\.350*X0\.540*X0\.4050*\*%/);
  const rounded = await pasteOf(PLAIN.rounded);
  assert.equal(rounded.paste.shape, 'polygon');
  assert.match(rounded.gerber, /G36\*[\s\S]*G37\*/, 'its outline, filled');
  // (a rectangle's paste is what it was)
  const { paste } = await pasteOf(PLAIN.rectangular);
  assert.deepEqual([paste.shape, paste.width, paste.height], ['rect', 1.8, 0.9]);
});

test('paste is turned with its pad: ovals and rounded pads at 30 degrees, alone and on a part on the back', async () => {
  const data = fromKicad(
    mod(`  (pad "1" smd oval (at 0 0 30) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask"))
  (pad "2" smd roundrect (at 4 0 30) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.2))
  (pad "3" smd oval (at 8 0 90) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask"))
  (pad "4" smd circle (at 12 0 30) (size 1 1) (layers "F.Cu" "F.Paste" "F.Mask"))`),
  );
  for (const layer of ['top', 'bottom']) {
    const json = await render(board([footprint('U1', data, 0, 0, { layer })])),
      paste = ofType(json, 'pcb_solder_paste');
    onItsPad(json, layer);
    assert.deepEqual(
      paste.map((e) => e.shape),
      ['polygon', 'polygon', 'pill', 'circle'],
    );
    assert.deepEqual([paste[2].width, paste[2].height], [0.9, 1.8], 'a quarter turn swaps its sides');
  }
});

test("the paste of tscircuit's standard footprints lies on their pads", async () => {
  // (ball grids are round, sot89's tab is a T, and the rest rectangles)
  for (const name of ['0603', 'soic8', 'sot23', 'sot89', 'bga64', 'jst4_sh', 'qfn16', 'melf', 'sod123'])
    assert.ok(onItsPad(await render(board([{ ...part('U1', name, 0, 0), ftype: 'simple_chip' }])), name) > 0.005, name);
});

// ---------- bare copper: KiCad's connect pads ----------

const PCB = (parts) => `(kicad_pcb (version 20221018) (generator pcbnew) (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "") (net 1 "A") (net 2 "B")
${parts}
  (gr_rect (start 0 0) (end 40 20) (layer "Edge.Cuts")))`;
// An edge connector: a contact on the front and one on the back; and a resistor, pasted as ever
const EDGE = (side = 'F', other = 'B') => `(footprint "C:Edge" (layer "${side}.Cu") (at 10 10)
    (property "Reference" "J1")
    (pad "1" connect rect (at 0 0) (size 1.5 4) (layers "${side}.Cu" "${side}.Mask") (net 1 "A"))
    (pad "2" connect roundrect (at 3 0) (size 1.5 4) (layers "${other}.Cu" "${other}.Mask") (roundrect_rratio 0.2)))`;
const RESISTOR = `(footprint "R:R" (layer "F.Cu") (at 25 10) (property "Reference" "R1")
    (pad "1" smd rect (at -0.8 0) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask"))
    (pad "2" smd rect (at 0.8 0) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 2 "B")))`;
const cloned = async (parts) => {
  const { nets, ...k } = clone(fromKicadPcb(PCB(parts)));
  return render({ thickness: 1.6, track: 0.25, ...k });
};
// Where a Gerber flashes its apertures: [x, y, aperture]
const flashes = (gerber) => {
  const tools = new Map([...gerber.matchAll(/%ADD(\d+)([^*]*)\*%/g)].map((m) => [m[1], m[2]]));
  let tool = null;
  return [...gerber.matchAll(/^(?:D(\d+)|X(-?\d+)Y(-?\d+)D03)\*/gm)].flatMap(([, d, x, y]) =>
    d ? ((tool = d), []) : [[Number(x) / 1e6, Number(y) / 1e6, tools.get(tool).split(',')[0]]],
  );
};
const places = (gerber) => flashes(gerber).map(([x, y]) => [x, y]);

test('a KiCad board with an edge connector goes to the fab: copper and mask opening on its own side, no paste', async () => {
  const json = await cloned(EDGE() + RESISTOR),
    fab = await fabFiles(json, 't'),
    [front, back] = [[-10, 0], [-7, 0]], // prettier-ignore
    resistor = [[4.2, 0], [5.8, 0]]; // prettier-ignore
  assert.deepEqual(places(fab['t.GTL']), [front, ...resistor], 'front copper');
  assert.deepEqual(places(fab['t.GTS']), [front, ...resistor], 'front mask');
  assert.deepEqual(places(fab['t.GTP']), resistor, "the resistor's paste, and none on the contact");
  assert.deepEqual(places(fab['t.GBL']), [back], 'back copper');
  assert.deepEqual(places(fab['t.GBS']), [back], 'back mask');
  assert.deepEqual(places(fab['t.GBP']), [], 'no paste on the back');
  assert.equal(flashes(fab['t.GBL'])[0][2], 'ROUNDRECT', 'its corners rounded');
  const found = await checks(json, { jlcpcb });
  assert.deepEqual(byCode(found, 'pcb.drc').map((f) => f.level), ['pass']); // prettier-ignore
});

test("KiCad's files have the contact as KiCad's own bare pad, off its paste layer, and are read back the same", async () => {
  const json = await cloned(EDGE() + RESISTOR),
    { 't.kicad_pcb': text } = await kicadFiles(json, 't');
  const pads = [...text.matchAll(/\(pad "(\d)" (\w+) \w+[\s\S]*?\(layers ([^)]*)\)/g)].map((m) => m.slice(1));
  assert.deepEqual(pads, [
    ['1', 'connect', 'F.Cu F.Mask'],
    ['2', 'connect', 'B.Cu B.Mask'],
    ['1', 'smd', 'F.Cu F.Paste F.Mask'],
    ['2', 'smd', 'F.Cu F.Paste F.Mask'],
  ]);
  const bare = fromKicadPcb(text).parts[0].pads.map((q) => [q.pin, q.smd, q.paste, !!q.other_side]);
  assert.deepEqual(bare, [['1', true, false, false], ['2', true, false, true]]); // prettier-ignore
});

test('a contact is on its own side read alone too, and on a part on the back', async () => {
  const contacts = (json) => ofType(json, 'pcb_smtpad').map((e) => [e.port_hints[0], e.layer, e.x, e.y]),
    data = fromKicad(EDGE());
  assert.deepEqual(data.pads, [
    { pin: '1', smd: true, x: 0, y: 0, w: 1.5, h: 4, paste: false },
    { pin: '2', smd: true, x: 3, y: 0, w: 1.5, h: 4, corner: 0.3, paste: false, other_side: true },
  ]);
  const placed = (o) => render(board([footprint('J1', data, 0, 0, o)]));
  assert.deepEqual(contacts(await placed({})), [['1', 'top', 0, 0], ['2', 'bottom', 3, 0]]); // prettier-ignore
  assert.deepEqual(contacts(await placed({ layer: 'bottom' })), [['1', 'bottom', 0, 0], ['2', 'top', -3, 0]]); // prettier-ignore
  assert.equal(ofType(await placed({}), 'pcb_solder_paste').length, 0);
  // the connector on the back of a KiCad board: its own contact on the back, and its second on the front
  assert.deepEqual(contacts(await cloned(EDGE('B', 'F'))), [['1', 'bottom', -10, 0], ['2', 'top', -7, 0]]); // prettier-ignore
  // turned by other than a quarter turn, and copper on both sides at once
  const both = '  (pad "1" connect rect (at 0 0 30) (size 1 2) (layers "*.Cu" "*.Mask"))';
  const json = await render(board([footprint('J1', fromKicad(mod(both)), 0, 0)]));
  assert.deepEqual(ofType(json, 'pcb_smtpad').map((e) => [e.shape, e.layer]), [['polygon', 'top'], ['polygon', 'bottom']]); // prettier-ignore
  assert.equal(ofType(json, 'pcb_solder_paste').length, 0);
});

test('a pad whose paste or other_side is neither true nor false is refused by name, from a footprint and from a clone', async () => {
  const words = /pad pin1: board\.parts\[0\]\.pads\[0\]\.(\w+) is true or false \(got /;
  // (a rule set is edited by hand: "false" in quotes laid paste on a bare contact, or put it on the other side)
  for (const [field, value] of [
    ['paste', 'false'],
    ['paste', 0],
    ['other_side', 'false'],
    ['other_side', 0],
  ])
    for (const deg of [0, 30]) {
      const data = fromKicad(EDGE().replace('(at 0 0)', `(at 0 0 ${deg})`)),
        circuit = fromKicadPcb(PCB(EDGE().replace('(at 0 0)', `(at 0 0 ${deg})`)));
      data.pads[0][field] = value;
      circuit.parts[0].pads[0][field] = value;
      for (const [from, design] of [
        ['footprint', board([footprint('J1', data, 0, 0)])],
        ['clone', { thickness: 1.6, track: 0.25, ...clone(circuit) }],
      ])
        await assert.rejects(
          () => render(design),
          (e) => e.code === 'pcb.input' && words.exec(e.message)?.[1] === field,
          `${from}, ${field}: ${JSON.stringify(value)}, turned ${deg}`,
        );
    }
});

// ---------- a contact with another behind it, on the other side of the board: found by its side and its net (#1157) ----------

// The two contacts at the board's left edge, one behind the other, and two resistors
const FRONT_AND_BACK = ([w, h], [bw, bh], more = {}) => ({
  ...board([
    footprint('J1', { pads: [{ pin: 'F', smd: true, x: 0, y: 0, w, h, paste: false }, { pin: 'B', smd: true, x: 0, y: 0, w: bw, h: bh, paste: false, other_side: true }] }, -8, 0), // prettier-ignore
    ...['R1', 'R2'].map(
      (name, i) =>
      footprint(name, { pads: [-0.8, 0.8].map((x, k) => ({ pin: `${k + 1}`, smd: true, x, y: 0, w: 0.8, h: 0.9 })) }, 6, 4 - 8 * i), // prettier-ignore
    ),
  ]),
  autoroute: true,
  ...more,
});
const SIZES = [
  ['the same size', [1, 4], [1, 4]],
  ['a larger one behind', [1, 4], [2, 5]],
  ['a smaller one behind', [1, 4], [0.7, 3]],
];
// The pins each track runs between, each end on its own pad's copper, on that pad's side of the board
const trackEnds = (json) => {
  const by = (type) => new Map(ofType(json, type).map((e) => [e[`${type}_id`], e]));
  const [ports, pins, parts] = ['pcb_port', 'source_port', 'source_component'].map(by);
  return ofType(json, 'pcb_trace').map(
    ({ route }) =>
    [[route[0], 'start'], [route.at(-1), 'end']].map(([p, which]) => { // prettier-ignore
      const id = p[`${which}_pcb_port_id`],
        pad = ofType(json, 'pcb_smtpad').find((e) => e.pcb_port_id === id),
        pin = pins.get(ports.get(id).source_port_id);
      assert.equal(p.layer, pad.layer, `${pin.name}: the track ends on the pad's side`);
      assert.ok(Math.abs(p.x - pad.x) <= pad.width / 2 && Math.abs(p.y - pad.y) <= pad.height / 2, `${pin.name}: on it`);
      return `${parts.get(pin.source_component_id).name}.${pin.name}`;
    }).sort(), // prettier-ignore
  );
};
const noneFail = async (json, what) =>
  assert.deepEqual((await checks(json, { jlcpcb })).filter((f) => f.level === 'fail'), [], what); // prettier-ignore

test('the autorouter joins a contact on either side of the board, whatever the size of the one behind it', async () => {
  for (const [what, front, back] of SIZES) {
    const A = ['J1.pinF', 'R1.pin1'],
      B = ['J1.pinB', 'R2.pin1'];
    for (const nets of [{ A }, { B }, { A, B }]) {
      const json = await render(FRONT_AND_BACK(front, back, { nets }));
      assert.deepEqual(trackEnds(json).map(String).sort(), Object.values(nets).map(String).sort(), what); // prettier-ignore
      await noneFail(json, `${what}: ${Object.keys(nets)}`);
    }
  }
});

test('a net on a contact and the one behind it joins the two through a via clear of both', async () => {
  for (const [what, front, back] of SIZES) {
    const nets = { A: ['J1.pinF', 'J1.pinB', 'R1.pin1'] },
      json = await render(FRONT_AND_BACK(front, back, { nets })),
      ends = trackEnds(json);
    assert.deepEqual(ends.filter((e) => !e.includes('R1.pin1')), [['J1.pinB', 'J1.pinF']], what); // prettier-ignore
    assert.equal(ends.length, 2, what);
    const [join] = ofType(json, 'pcb_trace'),
      vias = ofType(json, 'pcb_via');
    assert.equal(vias.filter((v) => v.pcb_trace_id === join.pcb_trace_id).length, 1);
    for (const v of vias)
      for (const { x, y, width, height } of ofType(json, 'pcb_smtpad')) {
        const past = Math.hypot(Math.max(Math.abs(v.x - x) - width / 2, 0), Math.max(Math.abs(v.y - y) - height / 2, 0)); // prettier-ignore
        assert.ok(past >= v.outer_diameter / 2 + 0.1 - 1e-9, `${what}: a via ${past} mm from a pad's edge`);
      }
    await noneFail(json, what);
  }
});

test("an edge connector's contacts, 1 mm apart, are joined each to the one behind it, in from the board's edge", async () => {
  // (BUS_PCIexpress_x1's contacts, 0.7 by 4.3 mm, six of its places, at the bottom edge of the board; then the same with
  // each in two pieces, as BUS_PCI has them: a narrower one on its end by the board's edge)
  const spots = [0, 1, 2, 3, 4, 5],
    contact = (pin, x, y, w, h, back) => ({ pin, smd: true, x, y, w, h, paste: false, other_side: back }),
    whole = spots.flatMap((i) => ['A', 'B'].map((s) => contact(`${s}${i}`, i, 0, 0.7, 4.3, s === 'A'))),
    tips = whole.map((p) => contact(p.pin, p.x, -2.5, 0.5, 0.76, p.other_side)),
    pair = (i) => [`J1.pinA${i}`, `J1.pinB${i}`];
  for (const pads of [whole, [...whole, ...tips]])
    for (const nets of [Object.fromEntries(spots.map((i) => [`N${i}`, pair(i)])), { GND: spots.flatMap(pair) }]) {
      const design = { ...board([footprint('J1', { pads }, -2.5, -11.5)]), autoroute: true },
        json = await render({ ...design, nets }),
        what = `${pads.length} pads, ${Object.keys(nets)}`;
      await noneFail(json, what);
      const ends = trackEnds(json).map(String);
      for (const i of spots) assert.ok(ends.includes(String(pair(i))), `${what}: ${pair(i)} joined`);
      // the join's via is past the contact's inner end, off the stretch the socket touches
      for (const v of ofType(json, 'pcb_via')) assert.ok(v.y > -11.5 + 4.3 / 2, `${what}: a via at ${v.x}, ${v.y}`);
    }
});

test('a contact and the one behind it with no room near them for a via are refused, by name, with what to do', async () => {
  const wall = (name, x, y, w, h) => footprint(name, { pads: [{ pin: '1', smd: true, x: 0, y: 0, w, h }] }, x, y);
  const walls = [wall('W1', -6, 0, 2.4, 12), wall('W2', -10, 0, 2.4, 12), wall('W3', -8, 5, 1.2, 5), wall('W4', -8, -5, 1.2, 5)]; // prettier-ignore
  const design = FRONT_AND_BACK([1, 4], [1, 4], { nets: { A: ['J1.pinF', 'J1.pinB'] } });
  await assert.rejects(render({ ...design, parts: [...design.parts, ...walls] }), (e) => {
    assert.deepEqual([e.code, e.field, e.got], ['pcb.unrouted', 'board.nets', ['J1.pinF', 'J1.pinB']]);
    assert.match(e.message, /^J1\.pinF and J1\.pinB: these pads are one behind the other on the two sides/);
    assert.match(e.message, /no room within 3 mm of them for a via .* give the board smaller vias \(route_via\)$/);
    return true;
  });
  // one wall fewer, and there is
  await noneFail(await render({ ...design, parts: [...design.parts, ...walls.slice(1)] }), 'one wall fewer');
});

test('contacts turned by other than a quarter turn are joined each to the one behind it: room is measured to their own edges', async () => {
  // (six places 1 mm apart, as above, turned as a part is: the boxes round two neighbours cover each other)
  for (const deg of [5, 10, 30]) {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)],
      corners = [[-0.35, -2.15], [0.35, -2.15], [0.35, 2.15], [-0.35, 2.15]], // prettier-ignore
      spots = [0, 1, 2, 3, 4, 5],
      pads = spots.flatMap((i) =>
        ['A', 'B'].map((side) => ({
          ...{ pin: `${side}${i}`, smd: true, x: i * c, y: i * s, paste: false, other_side: side === 'A' },
          points: corners.map(([x, y]) => [(x + i) * c - y * s, (x + i) * s + y * c]),
        })),
      ),
      nets = Object.fromEntries(spots.map((i) => [`N${i}`, [`J1.pinA${i}`, `J1.pinB${i}`]]));
    const json = await render({ ...board([footprint('J1', { pads }, -2.5, -8)]), autoroute: true, nets });
    assert.equal(ofType(json, 'pcb_via').length, spots.length, `turned ${deg} degrees`);
    await noneFail(json, `turned ${deg} degrees`);
  }
});

test('a contact is joined to the one behind it clear of the corners of a square or a long plated pad', async () => {
  // (the way in from the edge passes the pad's corner, which is further from its middle than its sides are)
  for (const [what, x, y, pad] of [
    ['square', 1.6, -3.6, { hole: 1, outer: 3, rect: { w: 3, h: 3 } }],
    ['turned 45 degrees', 1, -3.3, { hole: 1, rect: { w: 4, h: 2, turn: 45 } }],
    ['long', 1.4, -4, { hole: 0.8, outer: 4, rect: { w: 1.4, h: 4, slot: [0.8, 3.4] } }],
  ]) {
    const J1 = footprint('J1', { pads: ['F', 'B'].map((pin) => ({ pin, smd: true, x: 0, y: 0, w: 1, h: 4, paste: false, other_side: pin === 'B' })) }, 0, -7.6), // prettier-ignore
      H1 = footprint('H1', { pads: [{ pin: '1', x: 0, y: 0, ...pad }] }, x, y),
      design = { ...board([J1, H1]), height: 20, autoroute: true, nets: { A: ['J1.pinF', 'J1.pinB'] } };
    const json = await render(design);
    await noneFail(json, what);
    // (beside a long pad there is room straight in: it is not in the way by its length all round)
    if (what === 'long') near(ofType(json, 'pcb_via')[0].x, 0, 'the via straight in from the contact');
  }
});

test('where the track is too wide to join a contact to the one behind it, the refusal says so, and a narrower one is joined', async () => {
  // (six places 1 mm apart, 0.7 mm wide: between two neighbours there are 1.3 mm)
  const pads = [0, 1, 2, 3, 4, 5].flatMap((i) => ['A', 'B'].map((s) => ({ pin: `${s}${i}`, smd: true, x: i, y: 0, w: 0.7, h: 4.3, paste: false, other_side: s === 'A' }))), // prettier-ignore
    design = (width) => ({
      ...board([footprint('J1', { pads }, -2.5, -11.5)]),
      ...{ autoroute: true, nets: { GND: { pins: ['J1.pinA2', 'J1.pinB2'], width } } },
    });
  await assert.rejects(render(design(1)), (e) => {
    assert.equal(e.code, 'pcb.unrouted');
    assert.match(e.message, /for a via to join them \(0\.8 mm across, on a track 1 mm wide, each 0\.2 mm from/);
    assert.match(e.message, /: move what is near them, give the net a narrower track, or give the board smaller vias/);
    return true;
  });
  await noneFail(await render(design(0.8)), 'a track 0.8 mm wide');
});

test("with no room in from the board's edge or beside two contacts, the via that joins them stands between them and the edge", async () => {
  const wall = (name, x, y, w, h) => footprint(name, { pads: [{ pin: '1', smd: true, x: 0, y: 0, w, h }] }, x, y),
    design = FRONT_AND_BACK([4, 1], [4, 1], { nets: { A: ['J1.pinF', 'J1.pinB'] } }),
    J1 = { ...design.parts[0], x: -11 },
    walls = [wall('W1', -8, 0, 1.2, 9), wall('W2', -10.6, 1.6, 3.6, 1.2), wall('W3', -10.6, -1.6, 3.6, 1.2)];
  for (const n of [1, 3]) {
    const json = await render({ ...design, parts: [J1, ...walls.slice(0, n)] });
    assert.equal(ofType(json, 'pcb_via')[0].x < -13, n === 3, `${n} in the way`);
    await noneFail(json, `${n} in the way`);
  }
});

test('one pin with bare copper on each side of the board, and no hole, is not one pad: its two sides are joined', async () => {
  const data = fromKicad(mod('  (pad "1" connect rect (at 0 0) (size 2 2) (layers "*.Cu" "*.Mask"))'));
  const parts = [footprint('J1', data, -6, 0), footprint('R1', data, 6, 0)];
  const json = await render({ ...board(parts), autoroute: true, nets: { A: ['J1.pin1', 'R1.pin1'] } });
  assert.equal(ofType(json, 'source_trace').length, 3, 'one part to the other, and the two sides of each');
  assert.deepEqual(trackEnds(json).sort(), [['J1.pin1', 'J1.pin1'], ['J1.pin1', 'R1.pin1'], ['R1.pin1', 'R1.pin1']]); // prettier-ignore
  await noneFail(json, 'each side of each pin joined');
});

// What the router might hand back, in its place: kept routes (routeStore) are read before it is asked
const handedBack = async (design, ...tracks) => {
  const wire = ([x, y, layer, to]) =>
    to
      ? [{ route_type: 'via', x, y, from_layer: layer, to_layer: to }]
      : [{ route_type: 'wire', x, y, layer, width: 0.25 }];
  const kept = tracks.map((route) => ({
    type: 'pcb_trace',
    connection_name: 'source_trace_0',
    route: route.flatMap((p) => (Array.isArray(p) ? wire(p) : [p])),
  }));
  let asked = 0; // (a route handed back that leaves a pad out is not taken: the router is asked, and its route kept)
  routeStore({ get: () => JSON.stringify(kept), put: () => asked++ });
  try {
    const json = await render(design);
    assert.equal(asked, 0, 'the route handed back is taken');
    return json;
  } finally {
    routeStore(null);
  }
};

test("a track that comes in on the other side changes side clear of the contact behind it, another net's", async () => {
  // (from R1, over the back, to the front contact's middle: the contact there on the back is longer, and on no net)
  const design = FRONT_AND_BACK([1, 2], [1.2, 5], { nets: { A: ['J1.pinF', 'R1.pin1'] } });
  const json = await handedBack(design, [
    [5.2, 4, 'top'],
    [-8, 7, 'top'],
    [-8, 7, 'top', 'bottom'],
    [-8, 7, 'bottom'],
    [-8, 0, 'bottom'],
  ]);
  assert.deepEqual(trackEnds(json), [['J1.pinF', 'R1.pin1']]);
  await noneFail(json, 'the via is clear of the contact behind');
});

test("a track that changes side in a hole does it in its own net's, not in the one beside it", async () => {
  // (two slotted pads side by side, 1.2 mm wide and 3 mm long, H2's another net's and on the board first: a hole is
  // looked for in a square as wide as it is long, so the place, in H1's copper, is in both their squares)
  const slot = { hole: 0.6, outer: 3, rect: { w: 1.2, h: 3, slot: [0.6, 2.4] } },
    leg = (name, x) => footprint(name, { pads: [{ pin: '1', x: 0, y: 0, ...slot }] }, x, 0),
    { parts, ...rest } = FRONT_AND_BACK([1, 4], [0.7, 3], { nets: { A: ['J1.pinB', 'H1.pin1', 'R1.pin1'] } });
  const json = await handedBack({ ...rest, parts: [leg('H2', 2), leg('H1', 0), ...parts] }, [
    [-8, 0, 'bottom'],
    [-1, 0, 'bottom'],
    { route_type: 'through_obstacle', start: { x: 0.55, y: 0 }, end: { x: 0.55, y: 0 }, from_layer: 'bottom', to_layer: 'top', width: 0.25 }, // prettier-ignore
    [0.55, 4, 'top'],
    [5.2, 4, 'top'],
  ]);
  const ends = ofType(json, 'pcb_trace').flatMap(({ route }) => [route[0], route.at(-1)]);
  assert.equal(ends.filter((p) => p.x === 0 && p.y === 0).length, 2, 'both halves of it end at the middle of H1');
  await noneFail(json, 'and touch nothing of H2');
});

// KiCad's MountingHole_3.2mm_M3_ISO14580_Pad_TopBottom: a plated hole with a thin ring, and a wide bare land each side
const HOLE = '(pad "1" thru_hole circle (at 0 0) (size 3.6 3.6) (drill 3.2) (layers "*.Cu" "*.Mask") (net 1 "A"))',
  LAND = (side) => `(pad "1" connect circle (at 0 0) (size 5.5 5.5) (layers "${side}.Cu" "${side}.Mask") (net 1 "A"))`,
  MOUNT = (...pads) =>
    `(footprint "M:H" (layer "F.Cu") (at 20 10) (property "Reference" "H1")\n    ${pads.join('\n    ')})`;

test("a mounting hole's bare lands are copper on its one pad, not pads of their own", async () => {
  for (const [what, pads, sides] of [
    ['a land each side', [HOLE, LAND('F'), LAND('B')], ['top', 'bottom']],
    ['one on the front, written before its hole', [LAND('F'), HOLE], ['top']],
  ]) {
    const data = fromKicad(MOUNT(...pads));
    assert.equal(data.pads.length, pads.length, what);
    for (const json of [await render(board([footprint('H1', data, 0, 0)])), await cloned(MOUNT(...pads))]) {
      const [hole, ...more] = ofType(json, 'pcb_plated_hole'),
        lands = ofType(json, 'pcb_smtpad');
      assert.deepEqual([hole.outer_diameter, hole.hole_diameter, more.length], [3.6, 3.2, 0], what);
      assert.deepEqual(lands.map((e) => [e.shape, e.radius, e.layer]), sides.map((s) => ['circle', 2.75, s]), what); // prettier-ignore
      assert.equal(ofType(json, 'source_port').length, 1, `${what}: one pin, once`);
      assert.ok(lands.every((e) => e.pcb_port_id === hole.pcb_port_id));
      const found = await checks(json, { jlcpcb });
      assert.deepEqual(found.filter((f) => f.level === 'fail'), [], what); // prettier-ignore
      assert.deepEqual(byCode(found, 'pcb.ring').map((f) => f.values.vias), [0], `${what}: a plated hole, not a via`); // prettier-ignore
      const fab = await fabFiles(json, 't');
      assert.match(fab['t.GTL'], /%ADD\d+C,5\.50*\*%/, `${what}: the land is on the front`);
      assert.equal(/%ADD\d+C,5\.50*\*%/.test(fab['t.GBL']), sides.includes('bottom'), what);
      assert.match(fab['t-PTH.DRL'], /C3\.20*/);
      assert.deepEqual([places(fab['t.GTP']), places(fab['t.GBP'])], [[], []], `${what}: no paste`);
      // the two lands, at one place, each have an id of their own in KiCad's file
      const ids = [...(await kicadFiles(json, 't'))['t.kicad_pcb'].matchAll(/\(uuid ([\da-f-]+)\)/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, what);
    }
  }
});

test('a mounting hole with bare lands joins a net and a plane once, at its hole', async () => {
  const data = fromKicad(MOUNT(HOLE, LAND('F'), LAND('B'))),
    far = { ...board([footprint('H1', data, -15, 0), footprint('H2', data, 15, 0)]), width: 60, layers: 4, traces: [] };
  const plane = await render({ ...far, planes: { GND: { layer: 'inner1', pins: ['H1.pin1', 'H2.pin1'] } } });
  assert.equal(ofType(plane, 'source_trace').length, 2, 'each hole joined to the plane once');
  assert.equal(ofType(plane, 'pcb_via').length, 0, 'and with no via: the hole reaches it');
  const joined = await render({
    ...far,
    autoroute: true,
    traces: [{ from: ['H1', 'pin1'], to: ['H2', 'pin1'], width: 0.25 }],
  });
  for (const json of [plane, joined]) {
    assert.equal(ofType(json, 'pcb_smtpad').length, 4, 'two lands on each');
    const found = await checks(json, { jlcpcb });
    assert.deepEqual(found.filter((f) => f.level === 'fail'), []); // prettier-ignore
  }
});

test('a land beside its hole, or on another pin, is a pad of its own, and too close to one it is not joined to', async () => {
  const other = LAND('F').replace('"1"', '"2"').replace('(net 1 "A")', '(net 2 "B")');
  const json = await cloned(MOUNT(HOLE, other));
  assert.equal(ofType(json, 'source_port').length, 2);
  assert.deepEqual(byCode(await checks(json, { jlcpcb }), 'pcb.drc').map((f) => f.level), ['fail']); // prettier-ignore
  const beside = await cloned(MOUNT(HOLE, LAND('F').replace('at 0 0', 'at 8 0')));
  assert.equal(ofType(beside, 'source_port').length, 2);
});
