// Parts from KiCad (the README's "Parts from KiCad": fromKicad, then footprint): through-hole pads that aren't round
// (oval copper, a slotted hole, a hole set off its pad's centre) render as KiCad draws them, and a pad turned by
// anything but a quarter turn keeps its turn, or is refused by name. And a footprint read on its own gives the pads and
// holes it gives on a whole board (fromKicadPcb, then clone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clone, fromKicad, fromKicadPcb, footprint, render } from '@rulecad/pcb';

const mod = (pads) =>
  `(footprint "Test" (layer "F.Cu")\n${pads}\n  (fp_line (start -4 -4) (end 4 4) (layer "F.CrtYd"))\n)`;
const board = (data) => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 30,
  thickness: 1.6,
  track: 0.25,
  parts: [footprint('U1', data, 0, 0)],
});
const holeOf = (json, pin) =>
  json.find((e) => e.type === 'pcb_plated_hole' && e.port_hints?.[1] === `pin${pin}`) ??
  assert.fail(`no plated hole for pin ${pin}`);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a}, not ${b}`);

test('an oval 1.2 x 2 mm through-hole pad imports with its oval copper and renders', async () => {
  const data = fromKicad(
    mod('  (pad "1" thru_hole oval (at 2.5 0) (size 1.2 2) (drill 0.8) (layers "*.Cu" "*.Mask"))'),
  );
  assert.deepEqual(data.pads[0].rect, { w: 1.2, h: 2, offset: [0, 0] });
  const h = holeOf(await render(board(data)), 1);
  assert.equal(h.shape, 'circular_hole_with_rect_pad');
  near(h.rect_pad_width, 1.2, 'copper width');
  near(h.rect_pad_height, 2, 'copper height');
  near(h.hole_diameter, 0.8, 'hole');
  near(h.x, 2.5, 'x');
});

test('a slotted pad keeps its slot through footprint() and render, turned with the pad', async () => {
  const data = fromKicad(
    mod(
      [
        '  (pad "1" thru_hole oval (at 2.5 0) (size 1.2 2.4) (drill oval 0.8 1.8) (layers "*.Cu" "*.Mask"))',
        '  (pad "2" thru_hole oval (at -2.5 0 90) (size 1.2 2.4) (drill oval 0.8 1.8) (layers "*.Cu" "*.Mask"))',
      ].join('\n'),
    ),
  );
  assert.deepEqual(data.pads[0].rect.slot, [0.8, 1.8]);
  assert.deepEqual(data.pads[1].rect.slot, [1.8, 0.8], 'a quarter turn swaps the slot');
  const fp = footprint('U1', data, 0, 0);
  assert.deepEqual(fp.pads[0].rect.slot, [0.8, 1.8], 'footprint() keeps the slot');
  const json = await render(board(data));
  for (const [pin, w, h] of [
    [1, 0.8, 1.8],
    [2, 1.8, 0.8],
  ]) {
    const e = holeOf(json, pin);
    assert.equal(e.hole_shape, 'pill', `pin ${pin} is drilled as a slot`);
    near(e.hole_width, w, `pin ${pin} slot width`);
    near(e.hole_height, h, `pin ${pin} slot height`);
  }
});

test("a hole set off its pad's centre: the hole where KiCad drills it, the copper moved by the offset", async () => {
  const data = fromKicad(
    mod('  (pad "1" thru_hole rect (at 1 2) (size 2 1.5) (drill 0.8 (offset 0.5 0)) (layers "*.Cu" "*.Mask"))'),
  );
  const h = holeOf(await render(board(data)), 1);
  near(h.x + h.hole_offset_x, 1, 'hole x');
  near(h.y + h.hole_offset_y, -2, 'hole y (KiCad y down, ours up)');
  near(h.x, 1.5, 'copper x');
  near(h.y, -2, 'copper y');
});

test('older footprint data (a slot beside rect, no offset) still renders, slot kept', async () => {
  const data = {
    pads: [{ pin: '1', x: 0, y: 0, hole: 0.8, outer: 2.4, rect: { w: 1.2, h: 2.4 }, slot: [0.8, 1.8] }],
    courtyard: null,
  };
  const h = holeOf(await render(board(data)), 1);
  assert.equal(h.hole_shape, 'pill');
});

test('an SMD pad turned 45 degrees imports turned, as a polygon', async () => {
  const data = fromKicad(mod('  (pad "1" smd rect (at 1 0 45) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask"))'));
  const p = data.pads[0];
  assert.ok(p.points, `a turned pad is a polygon, not ${JSON.stringify(p)}`);
  const c = Math.SQRT1_2;
  // its long side (2 mm) runs up and to the right: a corner at (1 + c - 0.5c, c + 0.5c)
  assert.ok(
    p.points.some(([x, y]) => Math.abs(x - (1 + c - 0.5 * c)) < 1e-3 && Math.abs(y - (c + 0.5 * c)) < 1e-3),
    `a corner where the turned pad's is: ${JSON.stringify(p.points)}`,
  );
  const json = await render(board(data));
  const pad = json.find((e) => e.type === 'pcb_smtpad');
  assert.equal(pad.shape, 'polygon');
  const ys = pad.points.map((q) => q.y);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 3 * c) < 1e-3, 'the turned pad spans 3/sqrt(2) mm in y');
  // beside it, a pad turned a quarter, and round ones turned any way, keep their plain form
  const { pads } = fromKicad(
    mod(
      [
        '  (pad "1" smd rect (at 0 0 90) (size 2 1) (layers "F.Cu"))',
        '  (pad "2" smd circle (at 3 0 45) (size 1 1) (layers "F.Cu"))',
        '  (pad "3" thru_hole circle (at -3 0 45) (size 1.6 1.6) (drill 0.9) (layers "*.Cu"))',
      ].join('\n'),
    ),
  );
  assert.deepEqual(pads[0], { pin: '1', smd: true, x: 0, y: 0, w: 1, h: 2 });
  assert.deepEqual(pads[1], { pin: '2', smd: true, x: 3, y: 0, w: 1, h: 1, circle: true });
  assert.deepEqual(pads[2], { pin: '3', x: -3, y: 0, hole: 0.9, outer: 1.6 });
});

test('a rounded SMD pad turned 30 degrees keeps its round ends, inside its rectangle', () => {
  const p = fromKicad(mod('  (pad "1" smd oval (at 0 0 30) (size 2 1) (layers "F.Cu"))')).pads[0];
  assert.ok(p.points.length > 4, 'an oval is more than four corners');
  // every point is within the oval: within 0.5 mm of its 1 mm spine, turned 30 degrees
  const a = Math.PI / 6;
  for (const [x, y] of p.points) {
    const u = x * Math.cos(a) + y * Math.sin(a),
      v = -x * Math.sin(a) + y * Math.cos(a),
      d = Math.hypot(Math.max(Math.abs(u) - 0.5, 0), v);
    assert.ok(d < 0.5 + 1e-3, `(${x}, ${y}) is outside the oval`);
  }
});

test('a through-hole pad that is not round, turned 45 degrees, keeps its sizes and its turn (#1151; it was refused)', () => {
  assert.deepEqual(
    fromKicad(mod('  (pad "7" thru_hole oval (at 0 0 45) (size 1.2 2) (drill 0.8) (layers "*.Cu" "*.Mask"))')).pads,
    [{ pin: '7', x: 0, y: 0, hole: 0.8, outer: 2, rect: { w: 1.2, h: 2, offset: [0, 0], turn: 45 } }],
  );
  // but one of KiCad's custom shapes, as wide as it is long, is read by its size as a ring, as a board's is
  const custom =
    '(pad "8" thru_hole custom (at 0 0 45) (size 1.5 1.5) (drill 0.8) (layers "*.Cu") (options (clearance outline) (anchor circle)))';
  assert.deepEqual(fromKicad(mod(custom)).pads, [{ pin: '8', x: 0, y: 0, hole: 0.8, outer: 1.5 }]);
});

test("a mounting hole's bare lands, KiCad's connect pads, are read with its plated hole, each on its side", () => {
  const land = (side) => `  (pad "1" connect circle (at 0 0) (size 6.4 6.4) (layers "${side}.Cu" "${side}.Mask"))`,
    hole = '  (pad "1" thru_hole circle (at 0 0) (size 3.6 3.6) (drill 3.2) (layers "*.Cu" "*.Mask"))',
    front = { pin: '1', smd: true, x: 0, y: 0, w: 6.4, h: 6.4, circle: true, paste: false };
  const { pads } = fromKicad(mod([hole, land('F'), land('B')].join('\n')));
  assert.deepEqual(pads, [{ pin: '1', x: 0, y: 0, hole: 3.2, outer: 3.6 }, front, { ...front, other_side: true }]);
  assert.deepEqual(fromKicad(mod(land('F'))).pads, [front]);
  // (one with no name joins nothing, and is left out as any unnamed pad is)
  assert.throws(() => fromKicad(mod(land('F').replace('"1"', '""'))), /the footprint has no pads/);
});

test("a surface pad's copper set off its place, and an unplated slot: where KiCad has them, at 0 and 90 degrees", async () => {
  for (const [turn, x, y] of [
    [0, 0.2, 0],
    [90, 0, 0.2], // (counter-clockwise, y up here)
  ]) {
    const data = fromKicad(
      mod(
        [
          `  (pad "1" smd rect (at 0 0 ${turn}) (size 1 2) (drill (offset 0.2 0)) (layers "F.Cu"))`,
          `  (pad "" np_thru_hole oval (at 6 1 ${turn}) (size 0.6 1.7) (drill oval 0.6 1.7) (layers "*.Cu"))`,
        ].join('\n'),
      ),
    );
    assert.deepEqual([data.pads[0].x, data.pads[0].y], [x, y], `turned ${turn}: the copper is moved`);
    // the slot's own sizes and its turn, and its longer side
    assert.deepEqual(data.holes, [{ x: 6, y: -1, d: 1.7, slot: [0.6, 1.7], turn }], `turned ${turn}`);
    const json = await render(board(data)),
      pad = json.find((e) => e.type === 'pcb_smtpad'),
      peg = json.find((e) => e.type === 'pcb_hole');
    near(pad.x, x, 'the pad on the board, x');
    near(pad.y, y, 'the pad on the board, y');
    assert.deepEqual(
      [peg.hole_shape, peg.hole_width, peg.hole_height, peg.ccw_rotation],
      ['rotated_pill', 0.6, 1.7, turn],
      'drilled as the slot it is',
    );
  }
});

test("a surface pad keeps its round copper and its corners, their share read where KiCad writes it: after the pad's layers", async () => {
  const data = fromKicad(
    mod(
      [
        '  (pad "1" smd circle (at 0 0) (size 1 1) (layers "F.Cu"))',
        '  (pad "2" smd roundrect (at 2 0 90) (size 0.8 1) (layers "F.Cu") (roundrect_rratio 0.1))',
        '  (pad "3" smd oval (at 4 0) (size 0.6 1.5) (layers "F.Cu"))',
        '  (pad "4" thru_hole roundrect (at 6 0) (size 2 3) (drill 1) (layers "*.Cu") (roundrect_rratio 0.1))',
      ].join('\n'),
    ),
  );
  const json = await render(board(data)),
    [round, square, oval] = json.filter((e) => e.type === 'pcb_smtpad');
  assert.deepEqual([round.shape, round.radius], ['circle', 0.5]);
  assert.deepEqual([square.width, square.height, square.corner_radius], [1, 0.8, 0.08]);
  assert.deepEqual([oval.width, oval.height, oval.corner_radius], [0.6, 1.5, 0.3]);
  assert.equal(holeOf(json, 4).rect_border_radius, 0.2);
});

// One footprint, its pads as KiCad writes them: name, kind and shape, place, turn, the rest
const PADS = [
  ['"1" smd rect', 0, 0, 0, '(size 1 2) (drill (offset 0.2 0.3)) (layers "F.Cu")'],
  ['"2" smd rect', 3, 1, 90, '(size 1 2) (drill (offset 0.2 0.3)) (layers "F.Cu")'],
  ['"3" smd rect', 6, 1, 30, '(size 1 2) (drill (offset 0.2 0.3)) (layers "F.Cu")'],
  ['"4" smd roundrect', 0, 4, 90, '(size 0.8 1) (layers "F.Cu") (roundrect_rratio 0.1)'],
  ['"5" smd roundrect', 3, 4, 30, '(size 0.8 1) (layers "F.Cu") (roundrect_rratio 0.1)'],
  ['"6" smd oval', 6, 4, 0, '(size 0.6 1.5) (layers "F.Cu")'],
  ['"7" smd oval', 9, 4, 30, '(size 0.6 1.5) (layers "F.Cu")'],
  ['"8" smd circle', 0, 7, 30, '(size 1 1) (layers "F.Cu")'],
  ['"9" smd oval', 3, 7, 0, '(size 1 1) (layers "F.Cu")'],
  ['"A1" thru_hole circle', 6, 7, 45, '(size 1.6 1.6) (drill 0.9) (layers "*.Cu")'],
  ['"A2" thru_hole circle', 9, 7, 0, '(size 1.6 1.6) (drill 0.9 (offset 0.2 0.1)) (layers "*.Cu")'],
  ['"A3" thru_hole rect', 0, -3, 0, '(size 1.7 1.7) (drill 1) (layers "*.Cu")'],
  ['"A4" thru_hole roundrect', 3, -3, 90, '(size 1.7 2.4) (drill 1) (layers "*.Cu") (roundrect_rratio 0.1)'],
  ['"A5" thru_hole oval', 6, -3, 90, '(size 1.2 2.4) (drill oval 0.6 1.4 (offset 0.1 0.2)) (layers "*.Cu")'],
  ['"A6" thru_hole rect', 9, 1, 30, '(size 1.2 2.4) (drill oval 0.6 1.4 (offset 0.1 0.2)) (layers "*.Cu")'],
  ['"" np_thru_hole circle', 9, -3, 0, '(size 1.1 1.1) (drill 1.1) (layers "*.Cu")'],
  ['"" np_thru_hole oval', -3, 0, 90, '(size 0.6 1.7) (drill oval 0.6 1.7) (layers "*.Cu")'],
  ['"" thru_hole circle', -3, 4, 0, '(size 1 1) (drill 0.5) (layers "*.Cu")'],
];
const COURT = (side, flip = 1) => `(fp_rect (start -4 ${-5 * flip}) (end 11 ${9 * flip}) (layer "${side}.CrtYd"))`;
const ALONE = `(footprint "T:All" (layer "F.Cu")
${PADS.map(([what, x, y, turn, rest]) => `  (pad ${what} (at ${x} ${y} ${turn}) ${rest})`).join('\n')}
  ${COURT('F')}\n)`;
// The same standing on a board: KiCad adds the part's turn to each pad's, and stores a part on the back flipped over
// top to bottom: each pad's y, its turn and its offset's y the other way, its layers on the other side, and its courtyard's y
const standing = (deg, back) => {
  const pads = PADS.map(([what, x, y, turn, rest]) => {
    const offset = back ? rest.replace(/\(offset (\S+) /, '(offset $1 -').replace('"F.Cu"', '"B.Cu"') : rest;
    return `  (pad ${what} (at ${x} ${back ? -y : y} ${deg + (back ? -turn : turn)}) ${offset})`;
  });
  const side = back ? 'B' : 'F';
  return `(footprint "T:All" (layer "${side}.Cu") (at 15 15 ${deg}) (property "Reference" "U1")
${pads.join('\n')}\n  ${COURT(side, back ? -1 : 1)}\n)`;
};
// The pads, paste and holes of a circuit, as they are made: their own ids and names left out
const copperOf = (json) =>
  json
    .filter((e) => ['pcb_smtpad', 'pcb_solder_paste', 'pcb_plated_hole', 'pcb_hole'].includes(e.type))
    .map((e) =>
      Object.fromEntries(
        Object.entries(e)
          .filter(([k]) => !/_id$|port_hints/.test(k))
          // (half a turn leaves a rectangle, an oval or a slot as it was: a hole's offset is on the board, not in the pad)
          .map(([k, v]) => [k, /ccw_rotation$/.test(k) ? v % 180 : v]),
      ),
    );
// (a turned pad's outline may start at another of its corners: b's is read from the one nearest a's first)
const xy = (q) => (Array.isArray(q) ? q : [q.x, q.y]);
const from = (first, pts) => {
  const off = pts.map((q) => Math.hypot(xy(q)[0] - xy(first)[0], xy(q)[1] - xy(first)[1])),
    i = off.indexOf(Math.min(...off));
  return [...pts.slice(i), ...pts.slice(0, i)];
};
const alike = (a, b, what) => {
  if (typeof a === 'number' && typeof b === 'number') near(a, b, what);
  else if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), what);
    for (const k of Object.keys(a)) alike(a[k], k === 'points' ? from(a[k][0], b[k]) : b[k], `${what}.${k}`);
  } else assert.equal(a, b, what);
};
// A footprint's data turned half a turn: each place, and each hole's offset, the other way
const halfTurned = ({ pads, holes, courtyard, notes }) => ({
  notes,
  pads: pads.map((p) => ({
    ...p,
    x: -p.x,
    y: -p.y,
    ...(p.points ? { points: p.points.map(([x, y]) => [-x, -y]) } : {}),
    ...(p.rect ? { rect: { ...p.rect, offset: p.rect.offset.map((o) => -o) } } : {}),
  })),
  holes: holes.map((h) => ({ ...h, x: -h.x, y: -h.y })),
  courtyard: { ...courtyard, x: -courtyard.x, y: -courtyard.y },
});

test('one footprint read alone and on a board gives the same pads and holes, turned and on the back', async () => {
  const data = fromKicad(ALONE);
  assert.deepEqual([data.pads.length, data.holes.length], [15, 2]);
  assert.deepEqual(data.courtyard, { w: 15, h: 14, x: 3.5, y: -2 });
  for (const [deg, back] of [0, 90, 180, 270].flatMap((d) => [
    [d, false],
    [d, true],
  ])) {
    const what = `turned ${deg}${back ? ', on the back' : ''}`,
      text = standing(deg, back),
      k = clone(
        fromKicadPcb(`(kicad_pcb (version 20221018) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
${text}\n(gr_rect (start 0 0) (end 30 30) (layer "Edge.Cuts")))`),
      ),
      part = footprint('U1', data, 0, 0, { rotation: back ? (540 - deg) % 360 : deg, layer: back ? 'bottom' : 'top' });
    const alone = copperOf(await render({ ...board(data), parts: [part] })),
      whole = copperOf(await render({ ...board(data), parts: k.parts }));
    assert.equal(alone.length, 9 + 9 + 6 + 2, what);
    alike(alone, whole, what);
    // and the footprint cut out of that board is the footprint, without the turn it had there: half a turn round for one
    // on the back, never mirrored
    alike(fromKicad(text), back ? halfTurned(data) : data, `cut out of a board, ${what}`);
  }
});

// ---------- what a footprint has that is read otherwise, or not at all (#1151) ----------

// A footprint of our own with a pad or two of each kind, read alone and on a board, where it stands turned 30 degrees on
// the front and as it is on the back (KiCad flips it: each y and turn the other way, and F for B)
const PASTED = '(pad "9" smd rect (at 0 8) (size 1 1) (layers "F.Cu" "F.Paste" "F.Mask"))';
const gapsIn = (pads) => {
  const flipped = pads
    .replace(/\(at (\S+) (\S+?)( \S+)?\)/g, (_, x, y, t) => `(at ${x} ${-y}${t ? ` ${-t}` : ''})`)
    .replace(/"([FB])\./g, (_, f) => `"${f === 'F' ? 'B' : 'F'}.`)
    .replace(/\(offset (\S+) /g, '(offset $1 -');
  const part = (side, body) =>
    `(footprint "T:Gap" (layer "${side}.Cu") (at 15 15) (property "Reference" "U1")\n${body}\n)`;
  const read = (text) =>
    fromKicadPcb(`(kicad_pcb (version 20221018) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
${text}\n(gr_rect (start 0 0) (end 30 30) (layer "Edge.Cuts")))`);
  return { alone: () => fromKicad(`(footprint "T:Gap" (layer "F.Cu")\n${pads}\n)`), front: () => read(part('F', pads)), back: () => read(part('B', flipped)) }; // prettier-ignore
};
// The copper of each, drawn: alike on all three, but for the side (and the back's half turn)
const drawnAlike = async (pads) => {
  const { alone, front, back } = gapsIn(`${pads}\n  ${PASTED}`),
    data = alone(),
    made = async (parts) => copperOf(await render({ ...board(data), parts })),
    [a, f, b] = [
      await made([footprint('U1', data, 0, 0)]),
      await made(clone(front()).parts),
      await made(clone(back()).parts),
    ];
  alike(a, f, 'alone and on the front');
  const other = { top: 'bottom', bottom: 'top' },
    sides = (json) => json.map((e) => [e.type, e.layer, e.shape]);
  assert.deepEqual(
    sides(a).map(([t, layer, s]) => [t, layer && other[layer], s]),
    sides(b),
    'and on the back',
  );
  return {
    data,
    json: a,
    notes: [data.notes, clone(front()).notes, clone(back()).notes].map((n) => (n ?? []).join('\n')),
  };
};
const ofKind = (json, type) => json.filter((e) => e.type === type);

test('a named pad with no layers is read, alone as on a board', async () => {
  const { json, data } = await drawnAlike('(pad "1" smd rect (at 0 0) (size 1 2))');
  assert.deepEqual(data.pads.map((p) => p.pin), ['1', '9']); // prettier-ignore
  assert.equal(ofKind(json, 'pcb_smtpad').length, 2);
});

test('a plated pad that is not round, turned by other than a quarter turn, is made turned, alone as on a board', async () => {
  const { json } = await drawnAlike(
    '(pad "1" thru_hole oval (at 0 0 30) (size 1.4 2.6) (drill oval 0.8 1.6 (offset 0.1 0.2)) (layers "*.Cu" "*.Mask"))',
  );
  const [hole] = ofKind(json, 'pcb_plated_hole');
  assert.deepEqual([hole.rect_pad_width, hole.rect_pad_height, hole.rect_ccw_rotation], [1.4, 2.6, 30]);
  // KiCad drills at the pad's own place, and sets its copper off it
  near(hole.x + hole.hole_offset_x, 0, 'the hole, x', 1e-4);
  near(hole.y + hole.hole_offset_y, 0, 'the hole, y', 1e-4);
});

test("a surface pad is laid on the side its layers say, with paste where it has some there, and a chip's own side pasted", async () => {
  const { json, data, notes } = await drawnAlike(
    [
      '(pad "1" smd rect (at 0 0) (size 1 2) (layers "B.Cu" "B.Mask"))',
      '(pad "2" smd rect (at 3 0) (size 1 2) (layers "B.Cu" "B.Paste" "B.Mask"))',
      '(pad "3" smd rect (at 6 0) (size 1 2) (layers "F.Cu" "F.Mask"))',
      '(pad "4" smd rect (at 6 0) (size 0.5 0.5) (layers "F.Paste"))',
      '(pad "" smd rect (at 6 1) (size 0.5 0.5) (layers "F.Paste"))',
    ].join('\n  '),
  );
  assert.deepEqual(
    data.pads.map((p) => [p.pin, p.other_side, p.paste]),
    [
      ['1', true, false],
      ['2', true, undefined],
      ['3', undefined, undefined],
      ['9', undefined, undefined],
    ],
    'and the pads for paste alone get no copper',
  );
  assert.deepEqual(ofKind(json, 'pcb_smtpad').map((e) => e.layer), ['bottom', 'bottom', 'top', 'top']); // prettier-ignore
  assert.deepEqual(ofKind(json, 'pcb_solder_paste').map((e) => e.layer), ['bottom', 'top', 'top']); // prettier-ignore
  notes.forEach((n, i) => {
    const u = i ? 'U1\\.' : '';
    assert.match(n, new RegExp(`no solder paste of their own.*: ${u}3\\. `), 'the pad that gets paste here is said');
    assert.match(n, new RegExp(`no copper.*: ${u}4, .*pad with no name`), 'and the openings left out');
  });
});

test("a pad cut by the board's edge, one of a free shape and one with no name are said, alone and on a board", async () => {
  const { alone, front, back } = gapsIn(
    [
      '(pad "1" thru_hole circle (at 0 0) (size 1.6 1.6) (drill 0.8) (layers "*.Cu" "*.Mask") (property pad_prop_castellated))',
      '(pad "2" smd custom (at 4 0) (size 1 1) (layers "F.Cu" "F.Paste") (options (clearance outline) (anchor rect)))',
      '(pad "3" smd trapezoid (at 8 0) (size 1 2) (rect_delta 0 0.4) (layers "F.Cu" "F.Paste"))',
      '(pad "" thru_hole circle (at 0 4) (size 1.6 1.6) (drill 1.1) (layers "*.Cu"))',
      '(pad "" thru_hole circle (at 4 4) (size 1.6 1.6) (drill 1.1) (layers "*.Cu"))',
    ].join('\n  '),
  );
  const said = [alone().notes, clone(front()).notes, clone(back()).notes].map((n) => (n ?? []).join('\n'));
  said.forEach((n, i) => {
    assert.match(n, i ? /castellated pads on 1 part \(U1\): half holes/ : /castellated\) are read as whole pads: 1$/m);
    assert.match(n, i ? /plain size.*: U1\.2 \(custom\), U1\.3 \(trapezoid\)/ : /plain size.*: 2 \(custom\), 3 \(trap/);
    assert.match(n, i ? /no name.*: 2 × U1's plated hole of 1\.1 mm/ : /no name.*: 2 × a plated hole of 1\.1 mm/);
  });
  // a footprint with nothing of the kind has no notes, and neither has its clone
  const plain = gapsIn(PASTED);
  assert.ok(!('notes' in plain.alone()) && !('notes' in plain.front()));
  assert.deepEqual(clone(plain.front()).notes, []);
});

test('a pad of a kind KiCad has not is refused by its name, alone and on a board', () => {
  const { alone, front, back } = gapsIn('(pad "1" conect rect (at 0 0) (size 1 1) (layers "F.Cu"))');
  for (const [read, whose] of [
    [alone, /^fromKicad: pad "1" is of kind "conect"/],
    [front, /^the KiCad board: footprint "T:Gap"'s pad "1" is of kind "conect"/],
    [back, /^the KiCad board: footprint "T:Gap"'s pad "1" is of kind "conect"/],
  ])
    assert.throws(read, { code: 'pcb.file', field: 'text', got: 'conect', message: whose });
});

const LIB = '/Applications/KiCad/KiCad.app/Contents/SharedSupport/footprints/';
const usbC = `${LIB}Connector_USB.pretty/USB_C_Receptacle_GCT_USB4085.kicad_mod`;
test(
  "KiCad's own USB-C socket (GCT USB4085) imports, renders and keeps its slots",
  { skip: !fs.existsSync(usbC) && "KiCad's footprint library isn't installed" },
  async () => {
    const text = fs.readFileSync(usbC, 'utf8'),
      slots = (text.match(/\(drill oval/g) || []).length;
    const data = fromKicad(text);
    const json = await render(board(data));
    const pills = json.filter((e) => e.type === 'pcb_plated_hole' && e.hole_shape === 'pill');
    assert.ok(slots > 0, 'the socket has slotted pads');
    assert.equal(pills.length, slots, 'every slotted pad is drilled as a slot');
  },
);
