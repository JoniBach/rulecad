// Holes, seats, nut pockets and nut traps print with no bridge past the printer's limit (issue #393, review findings
// gap-print-without-supports-claims-1, -6 and -11). Each case is cut from a block in its print pose and run through
// printcheck: a hole or counterbore going up from the bed that stops inside the part used to end in a flat roof (9.1
// mm at M8) while its finding said it printed; a hexagon or lock nut pocket on its side had a flat top wider than the
// printer bridges from M6 up; and a nut trap's roof was drawn exactly as wide as the printer bridges, no margin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check } from '@rulecad/printcheck';
import { hole, counterbore, nutPocket, nutTrap, printable, DEFAULTS } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const { cuboid } = jscad.primitives,
  { subtract } = jscad.booleans;
const tris = (g) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );
// The X1C as printcheck reads it (its rule set's bridge is 5 mm)
const PRINTER = {
  bed: 256,
  overhang: 45,
  layer: 0.2,
  support_gap: 0.2,
  bridge: 5,
  line: 0.42,
  print_gap: 0.3,
  foot: 0.15,
};
const W = 40,
  H = 24;
const block = cuboid({ size: [W, W, H], center: [0, 0, H / 2] });
// What printcheck says needs support, or is past the printer: every finding but a pass, as code and words
const troubles = (g) =>
  check(tris(g), PRINTER)
    .filter((f) => f.level !== 'pass' && f.level !== 'info')
    .map((f) => `${f.code}: ${f.text}`);
// The widest bridge printcheck measures, of those it passes
const widest = (g) =>
  Math.max(
    0,
    ...check(tris(g), PRINTER)
      .filter((f) => f.code === 'print.bridge')
      .map((f) => f.values.span),
  );
const level = (cut) => printable(cut).map((f) => f.level);

test('a hole or counterbore going up from the bed that stops inside the part ends in a point, and says so', () => {
  for (const [what, cut] of [
    ['an M8 hole 10 mm up into a 24 mm part', hole('M8', { into: '+z', depth: 10, thickness: 24 })],
    ['an M8 hole 10 mm up, no thickness given', hole('M8', { into: '+z', depth: 10 })],
    ['an M8 counterbore 14 mm up into a 24 mm part', counterbore('M8', { into: '+z', length: 14, thickness: 24 })],
    ['an M8 counterbore 14 mm up, no thickness given', counterbore('M8', { into: '+z', length: 14 })],
  ]) {
    assert.deepEqual(troubles(subtract(block, cut)), [], what);
    assert.ok(cut.model.point > 0, `${what}: it ends in a point`);
    const said = printable(cut).find((f) => /printable$/.test(f.code));
    assert.equal(said.level, 'pass', what);
    assert.match(said.text, /45° point/, `${what}: the finding says how it ends: ${said.text}`);
  }
  // one that runs out of the far face of the thickness given ends there, with no point
  const out = hole('M8', { into: '+z', depth: 24, thickness: 24 });
  assert.equal(out.model.point, 0);
  assert.deepEqual(troubles(subtract(block, out)), [], 'a hole through the part');
  assert.equal(counterbore('M8', { into: '+z', length: 24, thickness: 24 }).model.point, 0);
});

test('a hexagon or lock nut pocket on its side prints with no bridge past the printer, from M3 to M8', () => {
  // (M3's top flat is narrow enough as it is; from M5 it rises to a narrower one)
  for (const [M, kinds] of [
    ['M3', ['hex']],
    ['M5', ['hex']],
    ['M6', ['hex', 'lock']],
    ['M8', ['hex', 'lock']],
  ])
    for (const kind of kinds) {
      const what = `${M} ${kind} nut pocket going +x`,
        cut = nutPocket(M, { kind, into: '+x', at: [-W / 2, 0, H / 2] }),
        part = subtract(block, cut, hole(M, { into: '+x', at: [-W / 2, 0, H / 2], depth: W }));
      assert.deepEqual(troubles(part), [], what);
      assert.ok(widest(part) <= PRINTER.bridge * DEFAULTS.bridge_share.value + 0.05, `${what}: ${widest(part)} mm`);
      assert.deepEqual(level(cut), ['pass'], what);
    }
});

test("a nut trap's roof is drawn to a share of the printer's bridge, and printcheck calls it a bridge", () => {
  const flat = PRINTER.bridge * DEFAULTS.bridge_share.value;
  for (const M of ['M3', 'M4', 'M5', 'M6', 'M8']) {
    const what = `${M} nut trap from the side of a screw standing up`,
      cut = nutTrap(M, { axis: 'z', into: '+x', depth: 10, at: [-W / 2, 0, H / 2] }),
      part = subtract(block, cut, hole(M, { into: '-z', at: [-W / 2 + 10, 0, H], depth: H }));
    // (the drawn roof first: what printcheck measures, then what the model says)
    assert.deepEqual(troubles(part), [], what);
    assert.ok(widest(part) <= flat + 0.05, `${what}: ${widest(part)} mm`);
    assert.ok(cut.model.flat <= flat + 1e-9, `${what}: a flat of ${cut.model.flat} mm`);
  }
});
