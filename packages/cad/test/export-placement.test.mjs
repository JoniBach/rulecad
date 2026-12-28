// Where `cad export` puts a design on the plate, what it says the design is made of, and its STL (issue #527).
// The 3MF once kept the design's own origin and moved it to the bed's centre, so a part drawn from its corner hung off
// the plate (a 35 × 200 × 48 mm part from 0 spanned y 128 to 328 on a 256 mm bed), and several objects that overlap as
// drawn all landed on the same spot. Now each object stands on the bed (its lowest point at z = 0) with its middle at
// the bed's centre; several keep their layout when it fits and nothing overlaps, else go side by side in rows, and a
// set that can't fit one bed is refused. The file names the design's material, and `cad export --stl` writes an STL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write } from './helpers.mjs';
import { read3mf, unzip } from '../lib/mesh.mjs';
import { threemf } from '../lib/threemf.mjs';
import { fromSTL } from '@rulecad/model-link';
import { absClose } from '../../../test/assert.mjs';

const v = (value, rule) => ({ value, unit: 'mm', rule });
// A box of w × d × h drawn from its corner (0, 0, 0), not about its middle
const CORNER = `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.w, v.d, v.h], center: [v.w / 2, v.d / 2, v.h / 2] }) }
`;
const corner = (ws, ref, json = {}) =>
  object(ws, ref, { variables: { w: v(35, 'Width'), d: v(200, 'Depth'), h: v(48, 'Height') }, ...json }, CORNER);

// The box round some triangles
function boxOf(tris) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const p of t)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
  return { lo, hi };
}
const near = (a, b, what) => absClose(a, b, 1e-3, what);

// Each build item of a 3MF that bambu3mf wrote, as placed on the plate: the box round its meshes, moved by its transform
function placed(bytes) {
  const files = unzip(Buffer.from(bytes)),
    text = (n) => files[n].toString('utf8');
  const items = [...text('3D/3dmodel.model').matchAll(/<item objectid="(\d+)"[^>]*transform="([^"]*)"/g)];
  return items.map(([, id, transform]) => {
    const shift = transform.split(' ').map(Number).slice(9),
      xml = text(`3D/Objects/object_${Number(id) - 100000}.model`),
      corners = [...xml.matchAll(/<vertex x="([^"]*)" y="([^"]*)" z="([^"]*)"/g)].map((m) =>
        [1, 2, 3].map((k, i) => Number(m[k]) + shift[i]),
      );
    return boxOf([corners]);
  });
}
const apart = (a, b) =>
  a.hi[0] <= b.lo[0] + 1e-6 || b.hi[0] <= a.lo[0] + 1e-6 || a.hi[1] <= b.lo[1] + 1e-6 || b.hi[1] <= a.lo[1] + 1e-6;
const onBed = (b, bed = 256) =>
  b.lo[0] >= -1e-6 && b.lo[1] >= -1e-6 && b.hi[0] <= bed + 1e-6 && b.hi[1] <= bed + 1e-6 && Math.abs(b.lo[2]) < 1e-6;

// A box of triangles from lo to hi
function cube(lo, hi) {
  const c = (i) => [0, 1, 2].map((k) => (i & (1 << k) ? hi[k] : lo[k]));
  return [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ].flatMap(([a, b, d, e]) => [
    [c(a), c(b), c(d)],
    [c(a), c(d), c(e)],
  ]);
}
const one = (name, lo, hi) => ({ name, parts: [{ name, triangles: cube(lo, hi) }] });

test('a part drawn from its corner exports centred on the bed, standing on it, with its material named', () => {
  const { ws, cad, done } = workspace();
  try {
    corner(ws, 'home/long', { material: 'PETG' });
    const out = cad('export', 'home/long');
    const file = path.join(fs.realpathSync(ws), 'exports', 'home', 'long@0.1.0.3mf');
    assert.ok(out.includes(path.join('exports', 'home', 'long@0.1.0.3mf')), out);
    const bytes = fs.readFileSync(file),
      { lo, hi } = boxOf(read3mf(bytes));
    near((lo[0] + hi[0]) / 2, 128, 'the middle across');
    near((lo[1] + hi[1]) / 2, 128, 'the middle front to back');
    near(lo[2], 0, 'the lowest point');
    near(hi[1] - lo[1], 200, 'its depth');
    assert.ok(lo[1] >= 0 && hi[1] <= 256, `on the 256 mm plate: y ${lo[1]} to ${hi[1]}`);
    // the material: as the model's metadata, and as the filament type of its slot in the project's settings
    const files = unzip(bytes);
    assert.match(files['3D/3dmodel.model'].toString(), /<metadata name="rulecad:material">PETG<\/metadata>/);
    assert.match(files['3D/3dmodel.model'].toString(), /xmlns:rulecad="[^"]+"/);
    assert.deepEqual(JSON.parse(files['Metadata/project_settings.config'].toString()).filament_type, ['PETG']);
  } finally {
    done();
  }
});

test("a design without a material of its own names its project's; with none at all, none", () => {
  const { ws, cad, done } = workspace();
  try {
    corner(ws, 'home/long');
    write(ws, 'projects/home/project.json', { name: 'home', objects: ['long'], material: 'PLA' });
    cad('export', 'home/long');
    const file = path.join(ws, 'exports', 'home', 'long@0.1.0.3mf');
    assert.deepEqual(
      JSON.parse(unzip(fs.readFileSync(file))['Metadata/project_settings.config'].toString()).filament_type,
      ['PLA'],
    );
    write(ws, 'projects/home/project.json', { name: 'home', objects: ['long'] });
    cad('export', 'home/long');
    const files = unzip(fs.readFileSync(file));
    assert.equal(files['Metadata/project_settings.config'], undefined, 'no settings without a material');
    assert.doesNotMatch(files['3D/3dmodel.model'].toString(), /rulecad:material/);
  } finally {
    done();
  }
});

test('cad export --stl writes an STL that reads back, with every triangle, where the design is drawn', () => {
  const { ws, cad, done } = workspace();
  try {
    corner(ws, 'home/long', { material: 'PETG' });
    const out = cad('export', 'home/long', '--stl');
    const file = path.join(fs.realpathSync(ws), 'exports', 'home', 'long@0.1.0.stl');
    assert.ok(out.includes(path.join('exports', 'home', 'long@0.1.0.stl')), out);
    const tris = fromSTL(fs.readFileSync(file));
    assert.equal(tris.length, 12, 'a box: two triangles a face');
    const { lo, hi } = boxOf(tris);
    assert.deepEqual(
      [...lo, ...hi].map((x) => Math.round(x * 1000) / 1000),
      [0, 0, 0, 35, 200, 48],
    );
    assert.ok(!fs.existsSync(path.join(ws, 'exports', 'home', 'long@0.1.0.3mf')), 'an STL instead of the 3MF');
    const json = cad.json('export', 'home/long', '--stl', '--json');
    assert.equal(json.file.split(path.sep).join('/'), 'exports/home/long@0.1.0.stl');
  } finally {
    done();
  }
});

test('a plate exports with its layout kept, centred on the bed, and as an STL', () => {
  const { ws, cad, done } = workspace();
  try {
    corner(ws, 'demo/long');
    write(ws, 'projects/demo/assemblies/plate.json', {
      kind: 'plate',
      items: [
        { id: 'a', object: 'long' },
        { id: 'b', object: 'long', at: [50, 0, 0] },
      ],
    });
    cad('export', 'demo/plate');
    const boxes = placed(fs.readFileSync(path.join(ws, 'exports', 'demo', 'plate.3mf')));
    assert.equal(boxes.length, 2);
    // the 50 mm between them kept, the pair centred: 35 + 15 + 35 = 85 mm across, from 85.5 to 170.5
    near(boxes[1].lo[0] - boxes[0].lo[0], 50, 'the layout');
    near((boxes[0].lo[0] + boxes[1].hi[0]) / 2, 128, 'the middle across');
    near((boxes[0].lo[1] + boxes[0].hi[1]) / 2, 128, 'the middle front to back');
    for (const b of boxes) assert.ok(onBed(b), JSON.stringify(b));
    cad('export', 'demo/plate', '--stl');
    assert.equal(fromSTL(fs.readFileSync(path.join(ws, 'exports', 'demo', 'plate.stl'))).length, 24);
  } finally {
    done();
  }
});

test('objects that overlap as drawn go side by side on the bed, none over another', async () => {
  const objects = [
    one('base', [0, 0, 0], [60, 40, 10]),
    one('lid', [0, 0, 10], [60, 40, 14]), // on top of the base, as assembled
    one('post', [-20, -20, -5], [20, 20, 30]), // through both
  ];
  const boxes = placed(await threemf(objects));
  assert.equal(boxes.length, 3);
  for (const b of boxes) assert.ok(onBed(b), `on the bed, standing on it: ${JSON.stringify(b)}`);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      assert.ok(apart(boxes[i], boxes[j]), `${objects[i].name} and ${objects[j].name} overlap on the plate`);
  // each keeps its size (only moved), and the whole is centred on the bed
  near(boxes[1].hi[2] - boxes[1].lo[2], 4, "the lid's height");
  const lo = [0, 1].map((k) => Math.min(...boxes.map((b) => b.lo[k]))),
    hi = [0, 1].map((k) => Math.max(...boxes.map((b) => b.hi[k])));
  near((lo[0] + hi[0]) / 2, 128, 'the middle across');
  near((lo[1] + hi[1]) / 2, 128, 'the middle front to back');
});

test('objects laid out apart keep their places, the group centred, each on the bed', async () => {
  const boxes = placed(await threemf([one('a', [0, 0, 3], [20, 20, 13]), one('b', [30, 50, 0], [40, 60, 10])]));
  near(boxes[1].lo[0] - boxes[0].lo[0], 30, 'the layout across');
  near(boxes[1].lo[1] - boxes[0].lo[1], 50, 'the layout front to back');
  near((boxes[0].lo[0] + boxes[1].hi[0]) / 2, 128, 'the middle across');
  for (const b of boxes) assert.ok(onBed(b), JSON.stringify(b));
});

test('objects that cannot fit one bed side by side are refused, in plain words; a single large one is centred', async () => {
  const big = (n) => one(`slab ${n}`, [0, 0, 0], [200, 200, 5]);
  await assert.rejects(
    threemf([big(1), big(2)]),
    /these 2 objects don't fit side by side on one 256 × 256 mm bed, 5 mm apart: export fewer at once, or put them on plates/,
  );
  // on a bigger bed, they do
  const boxes = placed(await threemf([big(1), big(2)], { bed: [500, 300] }));
  for (const b of boxes) assert.ok(onBed(b, 500) && b.hi[1] <= 300, JSON.stringify(b));
  assert.ok(apart(boxes[0], boxes[1]));
  // one larger than the bed is centred all the same (cad check says it doesn't fit)
  const [wide] = placed(await threemf([one('wide', [0, 0, 0], [300, 20, 5])]));
  near((wide.lo[0] + wide.hi[0]) / 2, 128, 'the middle across');
});

test("the bed is the project's printer's: a part is centred on that printer's bed", () => {
  const { ws, cad, done } = workspace();
  try {
    corner(ws, 'home/long');
    const x1c = JSON.parse(fs.readFileSync(new URL('../../rules/x1c.json', import.meta.url), 'utf8'));
    x1c.name = 'small';
    x1c.rules.bed = { ...x1c.rules.bed, value: 220, rule: 'A smaller bed' };
    write(ws, 'rules/small.json', x1c);
    write(ws, 'projects/home/project.json', { name: 'home', objects: ['long'], printer: 'small', material: ['PLA'] });
    cad('export', 'home/long');
    const files = unzip(fs.readFileSync(path.join(ws, 'exports', 'home', 'long@0.1.0.3mf')));
    const { lo, hi } = boxOf(read3mf(fs.readFileSync(path.join(ws, 'exports', 'home', 'long@0.1.0.3mf'))));
    near((lo[0] + hi[0]) / 2, 110, 'the middle across, on a 220 mm bed');
    near((lo[1] + hi[1]) / 2, 110, 'the middle front to back, on a 220 mm bed');
    // a material that is not a name (a list here) names none, rather than "[object Object]" or "PLA"
    assert.equal(files['Metadata/project_settings.config'], undefined);
    assert.doesNotMatch(files['3D/3dmodel.model'].toString(), /rulecad:material/);
  } finally {
    done();
  }
});

test('bambu3mf refuses a centre, bed or gap that is not a size, in words', async () => {
  const box = [one('a', [0, 0, 0], [10, 10, 10])];
  await assert.rejects(threemf(box, { centre: 128 }), /the centre is \[x, y\] in mm/);
  await assert.rejects(threemf(box, { bed: 'big' }), /the bed is a size in mm above 0/);
  await assert.rejects(threemf(box, { gap: Infinity }), /the gap is a distance in mm/);
  await assert.rejects(threemf(box, { gap: -1 }), /the gap is a distance in mm/);
});
