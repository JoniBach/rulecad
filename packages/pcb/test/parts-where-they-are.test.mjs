// A part's courtyard and its 3D model lie where its pads are: on either side of the board, at every turn, for a part
// placed here and for one cloned from KiCad, at any angle (#1168, #1169). What KiCad has is worked out here from the
// file's own numbers, by KiCad's rules: a footprint on the back is stored flipped top to bottom (each y the other way)
// with its model as its library has it, and its 3D viewer turns that model over about the footprint's x axis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  arrange,
  boardContext,
  clone,
  footprint,
  fromKicad,
  fromKicadPcb,
  kicadFiles,
  moveGroup,
  partModels,
  render,
  withFootprint,
} from '@rulecad/pcb';
import { kicadCli, kicadDrc } from '../kicad.mjs';

const rules = createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules,
  jlcpcb = Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, r.value]));
const TURNS = [0, 90, 180, 270],
  SIDES = ['top', 'bottom'];
const SQUARE = { center: { x: 0, y: 0 }, width: 60, height: 60 };
const board = (parts, more = {}) =>
  render({ ...(more.outline ? {} : SQUARE), thickness: 1.6, track: 0.25, parts, nets: {}, ...more });
const errorsOf = async (json, source, kicad = async () => null) => {
  const ctx = await boardContext(json, { jlcpcb }, undefined, source, { kicadDrc: kicad });
  const said = (list) => list.filter((e) => !/_warning$/.test(e.type ?? '')).map((e) => e.message);
  return { found: said(ctx.drc.found), inherited: said(ctx.drc.inherited), unjudged: ctx.drc.unjudged, ctx };
};
const near = (a, b, what) =>
  assert.ok(
    a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 0.01),
    `${what}: ${a.map((n) => n.toFixed(3))}, not ${b.map((n) => n.toFixed(3))}`,
  );
const smd = (pin, x, y, w = 1, h = 1) => ({ pin, smd: true, x, y, w, h });
const two = (name, x, y, o) => footprint(name, { pads: [smd('1', -0.8, 0, 0.8), smd('2', 0.8, 0, 0.8)] }, x, y, o);
const firstPad = (json) => json.find((e) => e.type === 'pcb_smtpad' && /^(pin)?1$/.test(e.port_hints[0]));
// The box round some points, [left, bottom, right, top]
const boxOf = (points) => [
  ...[0, 1].map((i) => Math.min(...points.map((p) => p[i]))),
  ...[0, 1].map((i) => Math.max(...points.map((p) => p[i]))),
];
// A drawn courtyard's corners, in order of place
const byPlace = (points) => points.sort((a, b) => (Math.abs(a[0] - b[0]) > 0.01 ? a[0] - b[0] : a[1] - b[1]));
const cornersOf = (json, name) => {
  const source = json.find((e) => e.type === 'source_component' && e.name === name),
    part = json.find((e) => e.type === 'pcb_component' && e.source_component_id === source.source_component_id),
    e = json.find((c) => c.type === 'pcb_courtyard_rect' && c.pcb_component_id === part.pcb_component_id),
    t = ((e.ccw_rotation ?? 0) * Math.PI) / 180;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, k]) => [(i * e.width) / 2, (k * e.height) / 2]);
  return byPlace(
    corners.map(([x, y]) => [
      e.center.x + x * Math.cos(t) - y * Math.sin(t),
      e.center.y + x * Math.sin(t) + y * Math.cos(t),
    ]),
  );
};

// ---------- the courtyard ----------

// A connector whose origin is its first pin: its courtyard runs from x = -1 to 19 (#1168)
const LONG = `(footprint "Long" (layer "F.Cu")
  (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))
  (pad "2" smd rect (at 4 0) (size 1 1) (layers "F.Cu"))
  (fp_rect (start -1 -2) (end 19 1) (layer "F.CrtYd") (width 0.05))
)`;

test("a KiCad footprint's courtyard keeps its middle, whatever it is drawn with, on one line or on many", () => {
  const pad = '(pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))';
  const court = (drawn, joint = '\n  ', at = '(layer "F.Cu")') =>
    fromKicad(`(footprint "X" ${at}${joint}${pad}${joint}${drawn.join(joint)})`).courtyard;
  const on = '(layer "F.CrtYd")',
    line = (a, b) => `(fp_line (start ${a}) (end ${b}) ${on})`;
  const want = { w: 20, h: 3, x: 9, y: 0.5 };
  const ways = [
    [`(fp_rect (start -1 -2) (end 19 1) ${on})`],
    [`(fp_poly (pts (xy -1 -2) (xy 19 -2) (xy 19 1) (xy -1 1)) ${on})`],
    [line('-1 -2', '19 -2'), line('19 -2', '19 1'), line('19 1', '-1 1'), line('-1 1', '-1 -2')],
  ];
  for (const drawn of ways) for (const joint of ['\n  ', ' ']) assert.deepEqual(court(drawn, joint), want);
  // an arc reaches past its ends: a half circle of 2 mm on the right of a line, and three quarters of one
  const half = [line('0 -2', '0 2'), `(fp_arc (start 0 -2) (mid 2 0) (end 0 2) ${on})`];
  assert.deepEqual(court(half), { w: 2, h: 4, x: 1, y: 0 });
  const most = [`(fp_arc (start 0 2) (mid ${-Math.SQRT2} ${-Math.SQRT2}) (end 2 0) ${on})`, line('2 0', '0 2')];
  assert.deepEqual(court(most), { w: 4, h: 4 });
  // the middle is left out where it is the footprint's own; a circle alone, or a line with no room in it, is none
  assert.deepEqual(court([`(fp_rect (start -3 -2) (end 3 2) ${on})`]), { w: 6, h: 4 });
  assert.equal(court([`(fp_circle (center 0 0) (end 2 0) ${on})`]), null);
  assert.equal(court([line('-1 0', '1 0')]), null);
  assert.equal(court([]), null);
  // one cut out of a board's back is half a turn round, as its pads are; the front's courtyard isn't its own
  const back = ['(fp_rect (start -1 -1) (end 19 2) (layer "B.CrtYd"))', `(fp_rect (start -9 -9) (end 9 9) ${on})`];
  assert.deepEqual(court(back, '\n', '(layer "B.Cu") (at 5 5 90)'), { w: 20, h: 3, x: -9, y: -0.5 });
  // a corner that can't be read is refused by name
  assert.throws(() => court([`(fp_rect (start -1 -2) (end 19) ${on})`]), {
    code: 'pcb.file',
    message: /the footprint's courtyard has no \(end x y\)/,
  });
});

test("two parts too near fail and two clear of each other pass, by the courtyard's true place, on both sides at each turn", async () => {
  const data = fromKicad(LONG),
    clash = 'Courtyard of J1 overlaps with courtyard of R1';
  for (const layer of SIDES)
    for (const rotation of TURNS) {
      const t = (rotation * Math.PI) / 180,
        m = layer === 'bottom' ? -1 : 1;
      // R1 along the connector from its first pin: 14 mm is inside its courtyard, -6 mm is 4 mm clear of it
      const found = async (along) => {
        const R1 = two('R1', m * along * Math.cos(t), along * Math.sin(t), { layer, courtyard: { w: 2, h: 2 } });
        return (await errorsOf(await board([footprint('J1', data, 0, 0, { layer, rotation }), R1]))).found;
      };
      assert.deepEqual(await found(14), [clash], `${layer}, turned ${rotation}, inside`);
      assert.deepEqual(await found(-6), [], `${layer}, turned ${rotation}, clear`);
    }
});

test("an edge connector's courtyard passes the edge by what KiCad's does (BUS_PCIexpress_x1)", async () => {
  // its contacts, 4.3 mm long, end 0.5 mm inside the edge; KiCad draws its courtyard 3.95 mm out from their middle
  const contacts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 18, 19].map(
    (x, i) => `(pad "B${i + 1}" connect rect (at ${x} 0) (size 0.7 4.3) (layers "F.Cu" "F.Mask"))`,
  );
  const data = fromKicad(`(footprint "BUS_PCIexpress_x1" (layer "F.Cu")
  ${contacts.join('\n  ')}
  (fp_line (start -1.15 -5.45) (end -1.15 3.95) (layer "F.CrtYd"))
  (fp_line (start -1.15 3.95) (end 20.15 3.95) (layer "F.CrtYd"))
  (fp_line (start 20.15 -5.45) (end -1.15 -5.45) (layer "F.CrtYd")))`);
  assert.deepEqual(data.courtyard, { w: 21.3, h: 9.4, x: 9.5, y: 0.75 });
  const json = await board([footprint('J1', data, -9.5, -27.35)]),
    { found, unjudged } = await errorsOf(json);
  assert.deepEqual([found, unjudged], [[], [{ part: 'J1', past: 1.3 }]]);
  near(boxOf(cornersOf(json, 'J1')), [-10.65, -31.3, 10.65, -21.9], 'the courtyard');
});

// ---------- a board from KiCad ----------

const kicadBoard = (footprints, extra = '') =>
  fromKicadPcb(`(kicad_pcb (version 20241229) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
  ${footprints.join('\n  ')}
  ${extra}
  (gr_rect (start 0 0) (end 60 60) (layer "Edge.Cuts")))`);
// One footprint as KiCad writes it on a board, at (x, y) turned deg: a pad of 1 x 2 mm at (1, 3) in the library (its y
// up), a courtyard from (-1, -2) to (7, 5), and a model whose box is that pad's, set off the footprint's middle
const uneven = (ref, x, y, deg, side) => {
  const down = side === 'B' ? 1 : -1; // (KiCad's y is down, and a footprint on the back is stored flipped)
  return `(footprint "T:Uneven" (layer "${side}.Cu") (at ${x} ${y} ${deg}) (property "Reference" "${ref}")
    (pad "1" smd rect (at 1 ${down * 3} ${deg}) (size 1 2) (layers "${side}.Cu") (net 1 "A"))
    (pad "2" smd rect (at 5 ${down * 3} ${deg}) (size 1 2) (layers "${side}.Cu") (net 2 "B"))
    (fp_rect (start -1 ${down * -2}) (end 7 ${down * 5}) (layer "${side}.CrtYd") (width 0.05))
    (model "uneven.wrl" (offset (xyz 1 3 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;
};
const MODELS = { 'uneven.wrl': { box: { min: [-0.5, -1, 0], max: [0.5, 1, 1.5] } } };
// Where KiCad has a point of that footprint (the library's own, y up), on a board whose middle is at (30, 30)
const kicadHas = (x, y, deg, side) => (px, py) => {
  const t = (deg * Math.PI) / 180,
    up = side === 'B' ? -py : py;
  return [x - 30 + px * Math.cos(t) - up * Math.sin(t), 30 - y + px * Math.sin(t) + up * Math.cos(t)];
};
const corners = (at, x0, y0, x1, y1) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];

test('a part cloned from KiCad has its courtyard and its model on its pads, on both sides and at any angle', async () => {
  for (const side of ['F', 'B'])
    for (const deg of [...TURNS, 30, 137.5]) {
      const what = `${side}.Cu, turned ${deg}`,
        circuit = { ...kicadBoard([uneven('U1', 24, 33, deg, side)]), models: MODELS },
        json = await board(clone(circuit).parts),
        at = kicadHas(24, 33, deg, side);
      const pad = firstPad(json),
        copper = pad.points
          ? pad.points.map((q) => [q.x, q.y])
          : [-1, 1].map((k) => [pad.x + (k * pad.width) / 2, pad.y + (k * pad.height) / 2]);
      near(boxOf(copper), boxOf(corners(at, 0.5, 2, 1.5, 4)), `${what}: the pad`);
      const model = partModels(json, { thickness: 1.6 }).flat();
      near(boxOf(model), boxOf(corners(at, 0.5, 2, 1.5, 4)), `${what}: the model`);
      const heights = model.map((q) => q[2]);
      near([Math.min(...heights), Math.max(...heights)], side === 'B' ? [-1.5, 0] : [1.6, 3.1], `${what}: how high`);
      const drawn = cornersOf(json, 'U1'),
        room = byPlace(corners(at, -1, -2, 7, 5));
      drawn.forEach((q, i) => near(q, room[i], `${what}: the courtyard's corner ${i + 1}`));
    }
});

test('a part placed here has its model on its pads, on both sides and at each turn', async () => {
  // its model a box just over its pad at (1, 3), which is not a square, so that a wrong turn shows
  const data = { pads: [smd('1', 1, 3, 1, 2), smd('2', 5, 3, 1, 2)] },
    model = { boxes: [{ min: [0.5, 2, 0], max: [1.5, 4, 1.5] }] };
  for (const layer of SIDES)
    for (const rotation of TURNS) {
      const json = await board([{ ...footprint('U1', data, 4, -6, { layer, rotation }), model }]),
        pad = firstPad(json),
        copper = [-1, 1].map((k) => [pad.x + (k * pad.width) / 2, pad.y + (k * pad.height) / 2]);
      near(boxOf(partModels(json, { thickness: 1.6 }).flat()), boxOf(copper), `${layer}, turned ${rotation}`);
    }
  // a model's own turn on its part: on the front as given, and on the back mirrored with the part
  for (const [layer, box] of [
    ['top', [-4, 0.5, -2, 1.5]],
    ['bottom', [2, 0.5, 4, 1.5]],
  ]) {
    const json = await board([{ ...footprint('U1', data, 0, 0, { layer }), model: { ...model, turn: 90 } }]);
    near(boxOf(partModels(json, { thickness: 1.6 }).flat()), box, `${layer}, the model turned 90 on its part`);
  }
});

test("KiCad's own file gives each courtyard back where it was, on both sides and at each turn", async () => {
  const data = fromKicad(LONG);
  const parts = SIDES.flatMap((layer) =>
    TURNS.map((rotation, i) => footprint(`${layer}${rotation}`, data, 12 * i - 18, 2, { layer, rotation })),
  );
  const cloned = clone(kicadBoard([uneven('U1', 30, 12, 30, 'F'), uneven('U2', 30, 12, 137.5, 'B')])).parts,
    json = await board([...parts, ...cloned]),
    files = await kicadFiles(json, 'b'),
    back = await board(clone(fromKicadPcb(files['b.kicad_pcb'])).parts);
  for (const { name } of parts) {
    const [was, is] = [json, back].map((j) => cornersOf(j, name));
    is.forEach((q, i) => near(q, was[i], `${name}, corner ${i + 1}`));
  }
  // (a clone's part at an angle is written square with its courtyard turned: read back, the box round it)
  for (const { name } of cloned)
    near(boxOf(cornersOf(back, name)), boxOf(cornersOf(json, name)), `${name}, the box round it`);
});

// ---------- a clone, held to its source ----------

const R = (ref, x, y, side = 2) => `(footprint "R:R" (layer "F.Cu") (at ${x} ${y}) (property "Reference" "${ref}")
    (pad "1" smd rect (at -0.8 0) (size 0.8 1) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.8 0) (size 0.8 1) (layers "F.Cu") (net 2 "B"))
    (fp_rect (start -${side} -1) (end ${side} 1) (layer "F.CrtYd")))`;

test("a clone's courtyards that overlap as its source's do are said, not failed; ones that come nearer fail", async () => {
  // R1 and R2 0.5 mm into each other's courtyard, R3 clear of both; a mounting hole in R3's
  const hole = `(footprint "H" (layer "F.Cu") (at 40 31.2) (pad "" np_thru_hole circle (at 0 0) (size 1 1) (drill 1) (layers "*.Cu")))`,
    src = kicadBoard([R('R1', 20, 30), R('R2', 23.5, 30), R('R3', 40, 30), hole]),
    clash = (a, b) => `Courtyard of ${a} overlaps with courtyard of ${b}`,
    inHole = 'pcb_courtyard_rect unnamed courtyard rect overlaps with pcb_hole unnamed hole';
  const on = async (circuit, kicad) => {
    const k = clone(circuit),
      json = await board(k.parts, { outline: k.outline, holes: k.holes }),
      got = await errorsOf(json, { circuit: src, arranged: circuit }, kicad),
      theirs = await got.ctx.kicad();
    return { found: got.found, inherited: got.inherited, kicad: theirs && [theirs.errors, theirs.inherited].map((l) => l.length) }; // prettier-ignore
  };
  assert.deepEqual(await on(src, kicadSaysOf('R1', 'R2')), {
    found: [],
    inherited: [inHole, clash('R1', 'R2')],
    kicad: [0, 1],
  });
  // the two moved and turned as one stand as they did; one moved on its own does not, and nor does another pair
  const both = await on(moveGroup(src, ['R1', 'R2'], { turn: 90, dx: -4, dy: 6 }), kicadSaysOf('R1', 'R2'));
  assert.deepEqual(both, { found: [], inherited: [inHole, clash('R1', 'R2')], kicad: [0, 1] });
  const nearer = await on(arrange(src, { R2: { x: -7.5, y: 0 } }), kicadSaysOf('R1', 'R2'));
  assert.deepEqual(nearer, { found: [clash('R1', 'R2')], inherited: [inHole], kicad: [1, 0] });
  const other = await on(arrange(src, { R3: { x: -6.5, y: 3.5 }, R2: { x: -6.5, y: 5 } }), kicadSaysOf('R3', 'R2'));
  assert.deepEqual(other, { found: [clash('R2', 'R3')], inherited: [], kicad: [1, 0] });
  // with no source given, all of it fails
  assert.deepEqual((await errorsOf(await board(clone(src).parts))).found, [clash('R1', 'R2')]);
});

// A part as KiCad writes it: its pads, [x, y] each, and its courtyard, [left, top, right, bottom], as its library has
// them (y down); one on the back is stored flipped
let nets = 0;
const part = (ref, x, y, pads, room, side = 'F') => {
  const k = side === 'B' ? -1 : 1,
    smds = pads.map(([a, b], i) => `(pad "${i + 1}" smd rect (at ${a} ${k * b}) (size 0.8 1) (layers "${side}.Cu") (net ${++nets} "N${nets}"))`); // prettier-ignore
  return `(footprint "T:Part" (layer "${side}.Cu") (at ${x} ${y}) (property "Reference" "${ref}") ${smds.join(' ')}
    (fp_rect (start ${room[0]} ${k * room[1]}) (end ${room[2]} ${k * room[3]}) (layer "${side}.CrtYd")))`;
};
const drill = (x, y) =>
  `(footprint "H" (layer "F.Cu") (at ${x} ${y}) (pad "" np_thru_hole circle (at 0 0) (size 1 1) (drill 1) (layers "*.Cu")))`;
const leg = (ref, x, y) => `(footprint "P:Leg" (layer "F.Cu") (at ${x} ${y}) (property "Reference" "${ref}")
    (pad "1" thru_hole circle (at 0 0) (size 1.5 1.5) (drill 0.8) (layers "*.Cu") (net 3 "C"))
    (fp_rect (start -1 -1) (end 1 1) (layer "F.CrtYd")))`;
const chip = part('U1', 30, 30, [[-4, -4], [4, -4], [4, 4], [-4, 4]], [-5, -5, 5, 5]); // prettier-ignore
const bar = (ref, x, y) => part(ref, x, y, [[0, 0]], [-4, -1, 4, 1]);
const header = (ref, x) => part(ref, x, 30, [...Array(8).keys()].map((i) => [i * 2.54 - 8.89, 0]), [-11, -1.8, 11, 1.8]); // prettier-ignore
const change = (ref, by) => (c) => ({ ...c, parts: c.parts.map((p) => (p.ref === ref ? { ...p, ...by(p, c) } : p)) });
const overlap = (a, b) => `Courtyard of ${a} overlaps with courtyard of ${b}`,
  inRoom = 'pcb_courtyard_rect unnamed courtyard rect overlaps with pcb_hole unnamed hole',
  half = 'R1 overlaps P1';
// What KiCad says of two parts, by name, whose courtyards overlap
const kicadSaysOf =
  (...names) =>
  async () => ({
    version: '10.0.0',
    errors: [
      {
        type: 'courtyards_overlap',
        description: 'Courtyards overlap',
        severity: 'error',
        items: names.map((n) => ({ description: `Footprint ${n}`, pos: { x: 0, y: 0 } })),
      },
    ],
    warnings: [],
  });
// Each a new overlap by a source that has none there, or another: what is moved in the circuit, or on the board. The
// overlaps on the source, then those that fail and those said as the source's
const NEW_OVERLAPS = [
  // (its pins are in the same places: only its side is another)
  ['a part brought to the front from under a chip', [chip, part('C1', 30, 30, [[-0.8, 0], [0.8, 0]], [-2, -1, 2, 1], 'B')],
    { circuit: change('C1', (p) => ({ layer: 'top', rotation: (p.rotation + 180) % 360 })) }, [], [overlap('U1', 'C1')], []],
  ['a part of one pad brought to the front from under a chip', [chip, part('C1', 31.5, 30.5, [[0, 0]], [-1, -1, 1, 1], 'B')],
    { circuit: change('C1', () => ({ layer: 'top' })) }, [], [overlap('U1', 'C1')], []],
  ['a part of one pad turned a quarter where it stands', [R('R1', 30, 30), bar('T1', 30, 34.3)],
    { circuit: change('T1', () => ({ rotation: 90 })) }, [], [overlap('R1', 'T1')], []],
  ['two parts of one name moved together', [R('REF**', 20, 30), R('REF**', 40, 30)],
    { circuit: (c) => ({ ...c, parts: c.parts.map((p, i) => (i ? { ...p, x: c.parts[0].x + 3.4 } : p)) }) },
    [], [overlap('REF**', 'REF**')], []],
  ['a part of one pad a little over another, turned far over it', [R('R1', 30, 30), bar('T1', 30, 31.8)],
    { circuit: change('T1', () => ({ rotation: 90 })) }, [overlap('R1', 'T1')], [overlap('R1', 'T1')], []],
  ['a part moved from over another to under it', [R('R1', 30, 30), R('R2', 30, 28.5)],
    { circuit: change('R2', (p, c) => ({ y: 2 * c.parts[0].y - p.y })) }, [overlap('R1', 'R2')], [overlap('R1', 'R2')], []],
  ['a part slid sideways in its line', [R('R1', 30, 30), R('R2', 33.5, 30)],
    { circuit: change('R2', (p) => ({ y: p.y + 0.05 })) }, [overlap('R1', 'R2')], [overlap('R1', 'R2')], []],
  ['a header slid sideways in its line', [header('J1', 20), header('J2', 41.9)],
    { circuit: change('J2', (p) => ({ y: p.y + 0.35 })) }, [overlap('J1', 'J2')], [overlap('J1', 'J2')], []],
  ['a part turned a little in its line', [R('R1', 30, 30), R('R2', 33.5, 30)],
    { circuit: change('R2', () => ({ rotation: 5 })) }, [overlap('R1', 'R2')], [overlap('R1', 'R2')], []],
  ['a mounting hole made larger', [chip, drill(30, 35.4)],
    { board: (b) => ({ ...b, holes: b.holes.map((h) => ({ ...h, d: 6 })) }) }, [inRoom], [inRoom], []],
  ["a second hole on a part's other side", [R('R1', 30, 30), drill(30, 31.2)],
    { board: (b) => ({ ...b, holes: [...b.holes, { ...b.holes[0], y: 2 * b.parts[0].y - b.holes[0].y }] }) },
    [inRoom], [inRoom], [inRoom]],
  ["a leg's pad made larger", [R('R1', 30, 30, 4), leg('P1', 30, 31.6)],
    { board: (b) => ({ ...b, parts: b.parts.map((p) => (p.name === 'P1' ? { ...p, pads: p.pads.map((q) => ({ ...q, outer: 1.9 })) } : p)) }) },
    [half], [half], []],
]; // prettier-ignore
for (const [
  what,
  parts,
  { circuit: moved = (c) => c, board: made = (b) => b },
  there,
  failed,
  inherited,
] of NEW_OVERLAPS)
  test(`on a clone, ${what} is a new overlap: it fails, in KiCad's check too`, async () => {
    const src = kicadBoard(parts);
    const said = async (circuit, edit) => {
      const { outline, holes, parts: cloned } = clone(circuit),
        b = edit({ outline, holes, parts: cloned }),
        names = b.parts.slice(0, 2).map((p) => p.name);
      const got = await errorsOf(await board(b.parts, b), { circuit: src, arranged: circuit }, kicadSaysOf(...names)),
        kicad = await got.ctx.kicad();
      return {
        lists: [got.found, got.inherited].map((l) => l.map((m) => m.split(':')[0])),
        kicad: kicad.errors.length,
      };
    };
    assert.deepEqual((await said(src, (b) => b)).lists, [[], there], 'as the source has it');
    const now = await said(moved(src), made);
    assert.deepEqual(now.lists, [failed, inherited]);
    // (KiCad says the overlap of two parts' courtyards; a hole in one is tscircuit's to say)
    if (parts.length === 2 && !failed.includes(inRoom)) assert.equal(now.kicad, 1, "KiCad's");
  });

test("a clone's overlap is the source's at any angle, on either side, with a turned pad, moved as one", async () => {
  // two pairs at odd angles, one on the back; and a leg with an oval pad turned on its part, in another's courtyard
  const at = (text, x, y, deg) => text.replace(/\(at [^)]*\)/, `(at ${x} ${y} ${deg})`),
    oval = `(footprint "P:Oval" (layer "F.Cu") (at 20 42 30) (property "Reference" "P1")
    (pad "1" thru_hole oval (at 0 0 75) (size 1.5 2.5) (drill 0.8) (layers "*.Cu") (net 3 "C"))
    (fp_rect (start -1 -1) (end 1 1) (layer "F.CrtYd")))`,
    pads = [[-0.8, 0], [0.8, 0]], // prettier-ignore
    room = [-2, -1, 2, 1];
  const src = kicadBoard([
    at(R('R1', 0, 0), 20, 20, 30),
    at(R('R2', 0, 0), 23, 19, 137.5),
    at(part('B1', 0, 0, pads, room, 'B'), 40, 20, 20),
    at(part('B2', 0, 0, pads, room, 'B'), 42.5, 20.8, 75),
    R('R3', 20, 40, 4),
    oval,
  ]);
  const said = async (circuit) => {
    const { outline, parts } = clone(circuit),
      { found, inherited } = await errorsOf(await board(parts, { outline }), { circuit: src, arranged: circuit });
    return [found, inherited].map((l) => l.map((m) => m.split(':')[0]).sort());
  };
  const all = [[], [overlap('B1', 'B2'), overlap('R1', 'R2'), 'R3 overlaps P1']];
  assert.deepEqual(await said(src), all);
  const refs = src.parts.map((p) => p.ref);
  assert.deepEqual(await said(moveGroup(src, refs, { turn: 90 })), all);
});

test("a clone's leg in another part's courtyard is said as the source's; pads over each other still fail", async () => {
  // (tscircuit says all that is wrong between two parts as one error)
  const said = async (...parts) => {
    const circuit = kicadBoard(parts),
      { found, inherited } = await errorsOf(await board(clone(circuit).parts), { circuit });
    return [found, inherited].map((l) => l.map((m) => m.split(':')[0]));
  };
  assert.deepEqual(await said(R('R1', 20, 30, 4), leg('P1', 20, 31.6)), [[], ['R1 overlaps P1']]);
  assert.deepEqual(await said(R('R1', 20, 30), R('R2', 21, 30)), [['R1 overlaps R2'], []]);
});

test("a cloned part's model past the edge, as a socket's mouth is, is not held to the edge: the part is named", async () => {
  // its pads 1 mm inside the left edge, its model 1.5 mm past it as on the source
  const socket = `(footprint "U:USB" (layer "F.Cu") (at 3 30) (property "Reference" "J1")
    (pad "1" smd rect (at -1.5 -1) (size 1 1) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at -1.5 1) (size 1 1) (layers "F.Cu") (net 2 "B"))
    (fp_rect (start -5 -3) (end 3 3) (layer "F.CrtYd")) (model "usb.step" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;
  const circuit = {
    ...kicadBoard([socket]),
    models: { 'usb.step': { box: { min: [-4.5, -2.5, 0], max: [2.5, 2.5, 3] } } },
  };
  const json = await board(clone(circuit).parts),
    { found, unjudged } = await errorsOf(json, { circuit });
  assert.deepEqual([found, unjudged], [[], [{ part: 'J1', past: 2 }]]);
});

test("a part on new pads leaves its old footprint's courtyard behind", () => {
  const src = kicadBoard([R('R1', 20, 30), R('R2', 30, 30)]),
    pads = src.parts[0].pads.map((q) => ({ ...q, y: q.y + 3 }));
  assert.deepEqual(src.parts[0].courtyard, { w: 4, h: 2 });
  assert.deepEqual(
    clone(withFootprint(src, 'R1', pads)).parts.map((p) => !!p.courtyard),
    [false, true],
  );
});

test(
  "KiCad's own check finds a courtyard where it is drawn here, on both sides and at each turn",
  { skip: !kicadCli() && "KiCad isn't installed" },
  async () => {
    const data = fromKicad(LONG);
    const errors = async (along, layer, rotation) => {
      const t = (rotation * Math.PI) / 180,
        m = layer === 'bottom' ? -1 : 1,
        R1 = two('R1', m * along * Math.cos(t), along * Math.sin(t), { layer, courtyard: { w: 2, h: 2 } });
      const drc = await kicadDrc(await board([footprint('J1', data, 0, 0, { layer, rotation }), R1]));
      return drc.errors.map((e) => [e.type, e.items.map((i) => i.description).sort()]);
    };
    const over = [['courtyards_overlap', ['Footprint J1', 'Footprint R1']]];
    for (const layer of SIDES)
      for (const rotation of TURNS) {
        assert.deepEqual(await errors(-6, layer, rotation), [], `${layer}, turned ${rotation}, clear`);
        assert.deepEqual(await errors(14, layer, rotation), over, `${layer}, turned ${rotation}, inside`);
      }
  },
);
