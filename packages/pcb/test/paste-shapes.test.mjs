// Solder paste has the shape of its pad and lies on it (#1150): it was a rectangle, 90% of the pad's size, whatever the
// pad's shape, so on a round, oval or rounded pad its corners were laid on the board beside the copper. And bare copper
// (KiCad's connect pads: an edge connector's contacts, the land round a mounting hole) is copper with no paste, on its
// own side of the board (#1149): a board with one was read and cloned, and then could not be drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { checks, clone, fabFiles, footprint, fromKicad, fromKicadPcb, kicadFiles } from '@rulecad/pcb';
import { part, render } from '@rulecad/pcb';
import { byCode } from '../../../test/assert.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
const board = (parts) => ({ center: { x: 0, y: 0 }, width: 60, height: 60, thickness: 1.6, track: 0.25, parts });
const mod = (pads) => `(footprint "Test" (layer "F.Cu")\n${pads}\n)`;
const near = (a, b, what, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a}, not ${b}`);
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

test('a land beside its hole, or on another pin, is a pad of its own, and too close to one it is not joined to', async () => {
  const other = LAND('F').replace('"1"', '"2"').replace('(net 1 "A")', '(net 2 "B")');
  const json = await cloned(MOUNT(HOLE, other));
  assert.equal(ofType(json, 'source_port').length, 2);
  assert.deepEqual(byCode(await checks(json, { jlcpcb }), 'pcb.drc').map((f) => f.level), ['fail']); // prettier-ignore
  const beside = await cloned(MOUNT(HOLE, LAND('F').replace('at 0 0', 'at 8 0')));
  assert.equal(ofType(beside, 'source_port').length, 2);
});
