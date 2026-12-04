// cad keeps the finite-element (FE) results for printed clips and bent links in .cache (loads.mjs clipStress, linkFE),
// as they are slow. They were kept under the part's triangle count and its first one or four triangles, so a clip
// edited without changing those (a taller tip, a thinner neck) was given the old clip's stress, and a clip made four
// times thinner kept its pass (issue #417). They are now kept under a hash of every triangle and the material
// (fe-key.mjs), as a motor mount's are. Run here, in this process, on a workspace of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jscad from '@jscad/modeling';
import { remove } from './helpers.mjs';

const { cuboid } = jscad.primitives,
  { union } = jscad.booleans,
  { geom3 } = jscad.geometries;

// a solid's triangles, as cad reads a part's
const triangles = (g) =>
  geom3
    .toPolygons(g)
    .flatMap((p) =>
      p.vertices.slice(1, -1).map((_, i) => [p.vertices[0], p.vertices[i + 1], p.vertices[i + 2]].map((v) => [...v])),
    );

// A clip: a 10 × 4 × 2 mm foot with a 2 × 4 mm tip `tall` high on one end. For 6 and 9 mm both have 20 triangles and
// the same first triangle.
const clip = (tall) =>
  triangles(
    union(
      cuboid({ size: [10, 4, 2], center: [0, 0, 1] }),
      cuboid({ size: [2, 4, tall], center: [4, 0, 2 + tall / 2] }),
    ),
  );

// A link 60 mm long, its middle 40 mm `deep` deep. Its triangles are put in an order that starts with those it shares
// with the other link, so that the two have the same count and the same first four.
const bar = (deep) =>
  triangles(
    union(
      cuboid({ size: [10, 6, 4], center: [5, 0, 2] }),
      cuboid({ size: [10, 6, 4], center: [55, 0, 2] }),
      cuboid({ size: [40, 6, deep], center: [30, 0, deep / 2] }),
    ),
  );
function sharedFirst(a, b) {
  const inB = new Set(b.map((t) => JSON.stringify(t))),
    inA = new Set(a.map((t) => JSON.stringify(t))),
    shared = a.filter((t) => inB.has(JSON.stringify(t)));
  return [
    [...shared, ...a.filter((t) => !inB.has(JSON.stringify(t)))],
    [...shared, ...b.filter((t) => !inA.has(JSON.stringify(t)))],
  ];
}

let ws, loads, feKey, cacheFiles;
before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-fe-cache-'));
  fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
  // the workspace is found as cad's modules are loaded
  process.env.CAD_WORKSPACE = ws;
  delete process.env.CAD_NO_CACHE;
  loads = await import('../lib/loads.mjs');
  ({ feKey } = await import('../lib/fe-key.mjs'));
  cacheFiles = (kind) =>
    fs.existsSync(path.join(ws, '.cache', kind)) ? fs.readdirSync(path.join(ws, '.cache', kind)) : [];
});
after(() => remove(ws));

test('two clips alike in their count and first triangle are kept apart and given their own stresses', () => {
  const low = clip(6),
    high = clip(9);
  assert.equal(low.length, high.length);
  assert.deepEqual(low[0], high[0]);
  const force = [0.5, 0, -2],
    cell = 0.5;
  const first = loads.clipStress(low, force, 2500, 0.36, cell),
    second = loads.clipStress(high, force, 2500, 0.36, cell);
  assert.equal(cacheFiles('clip').length, 2, 'each clip has a result of its own in .cache');
  assert.notEqual(second.stress, first.stress, 'the taller clip is worked out, not read from the shorter one');
  assert.ok(second.stress > first.stress, `the taller clip bends more: ${second.stress} against ${first.stress} MPa`);
  // and what is kept is what a run without the cache gives
  process.env.CAD_NO_CACHE = '1';
  try {
    assert.deepEqual(loads.clipStress(high, force, 2500, 0.36, cell), second);
  } finally {
    delete process.env.CAD_NO_CACHE;
  }
  assert.deepEqual(loads.clipStress(high, force, 2500, 0.36, cell), second, 'read again from .cache');
});

test("a clip's result is kept apart by its Poisson's ratio", () => {
  const tris = clip(6);
  loads.clipStress(tris, [0.5, 0, -2], 2500, 0.36, 0.5);
  const had = cacheFiles('clip').length;
  loads.clipStress(tris, [0.5, 0, -2], 2500, 0.2, 0.5);
  assert.equal(cacheFiles('clip').length, had + 1);
});

test('two links alike in their count and first four triangles are kept apart and given their own bends', () => {
  const [thin, thick] = sharedFirst(bar(1.5), bar(3));
  assert.equal(thin.length, thick.length);
  assert.deepEqual(thin.slice(0, 4), thick.slice(0, 4));
  const O = [0, 0, 2],
    far = [60, 0, 2],
    force = [0, 0, -5];
  const a = loads.linkFE(thin, O, far, force, 2500, 0.36, 1),
    b = loads.linkFE(thick, O, far, force, 2500, 0.36, 1);
  assert.equal(cacheFiles('link').length, 2);
  assert.ok(a.deflection > b.deflection, `the thinner link bends more: ${a.deflection} against ${b.deflection} mm`);
});

test('the key holds every triangle, the material and the kind', () => {
  const tris = clip(6),
    moved = tris.map((t, i) => (i === tris.length - 1 ? t.map(([x, y, z]) => [x, y, z + 0.01]) : t)),
    key = (t, nu = 0.36) => feKey('clip', [t, [0, 0, -1], 2500, nu, 0.5]);
  assert.notEqual(key(moved), key(tris), 'the last triangle moved');
  assert.notEqual(key(tris, 0.3), key(tris), "Poisson's ratio");
  assert.equal(key(tris), key(structuredClone(tris)), 'the same mesh gives the same key');
  assert.notEqual(feKey('link', [tris]), feKey('clip', [tris]));
  assert.throws(() => feKey('nothing', [tris]), /no FE cache/);
});
