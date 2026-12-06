// Pads brought in from KiCad (fromKicad, or a whole board by clone) come out at the fab as the footprint drew them. A
// surface pad turned by other than a quarter turn used to be laid with no solder paste, so an assembler would not
// paste it and the part would not be soldered; and a square through-hole pad (KiCad's rect with equal sides, which
// often marks pin 1) was made round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKicad, fromKicadPcb, clone, footprint, render, fabFiles } from '@rulecad/pcb';

const mod = (pads) =>
  `(footprint "Test" (layer "F.Cu")\n${pads}\n  (fp_line (start -4 -4) (end 4 4) (layer "F.CrtYd"))\n)`;
const board = (parts) => ({ center: { x: 0, y: 0 }, width: 30, height: 30, thickness: 1.6, track: 0.25, parts });
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a}, not ${b}`);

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
