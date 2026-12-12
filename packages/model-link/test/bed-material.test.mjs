// The print files' placement and material (issue #527): bambu3mf stands each object on the bed with its middle at the
// bed's centre, wherever it was drawn, and names the design's material in the model's metadata and as each filament
// slot's type; stlFile writes an STL of parts given as triangles, the same mesh stl() writes from a link. A link is data
// from anyone, so its material is written as text, never as markup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { fromTriangles, fromSTL, stl, stlFile, threemf, bambu3mf } from '@rulecad/model-link';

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

// The files in a zip, by name, as text
function unzip(z) {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength),
    out = {};
  for (let at = 0; dv.getUint32(at, true) === 0x04034b50;) {
    const method = dv.getUint16(at + 8, true),
      packed = dv.getUint32(at + 18, true),
      nl = dv.getUint16(at + 26, true),
      xl = dv.getUint16(at + 28, true);
    const start = at + 30 + nl + xl,
      body = z.subarray(start, start + packed);
    out[new TextDecoder().decode(z.subarray(at + 30, at + 30 + nl))] = (
      method === 8 ? inflateRawSync(body) : Buffer.from(body)
    ).toString();
    at = start + packed;
  }
  return out;
}
const shifts = (model) =>
  [...model.matchAll(/<item [^>]*transform="([^"]*)"/g)].map((m) => m[1].split(' ').map(Number).slice(9));

test('an object drawn from its corner is moved so its middle is at the bed centre and its lowest point at z = 0', async () => {
  const files = unzip(
    await bambu3mf([{ name: 'long', parts: [{ name: 'long', triangles: cube([0, 0, 2], [35, 200, 50]) }] }]),
  );
  // its box, x 0..35, y 0..200, z 2..50, moved to x 110.5..145.5, y 28..228, z 0..48
  assert.deepEqual(shifts(files['3D/3dmodel.model']), [[110.5, 28, -2]]);
  // on another bed, at that bed's centre
  const other = unzip(
    await bambu3mf([{ name: 'long', parts: [{ name: 'long', triangles: cube([0, 0, 0], [35, 200, 50]) }] }], {
      bed: [300, 320],
    }),
  );
  assert.deepEqual(shifts(other['3D/3dmodel.model']), [[132.5, 60, 0]]);
  await assert.rejects(bambu3mf([], { bed: -1 }), /the bed is a size in mm above 0/);
});

test("the design's material is named in the model's metadata and as each slot's filament type; without one, nothing", async () => {
  const objects = [
    {
      name: 'key',
      parts: [
        { name: 'cap', triangles: cube([0, 0, 0], [18, 18, 8]), slot: 1 },
        { name: 'legend', triangles: cube([4, 4, 8], [14, 14, 8.4]), slot: 3 },
      ],
    },
  ];
  const files = unzip(await bambu3mf(objects, { material: 'petg basic' }));
  assert.match(files['3D/3dmodel.model'], /<metadata name="rulecad:material">petg basic<\/metadata>/);
  assert.deepEqual(JSON.parse(files['Metadata/project_settings.config']), {
    filament_type: ['PETG', 'PETG', 'PETG'],
  });
  const plain = unzip(await bambu3mf(objects));
  assert.equal(plain['Metadata/project_settings.config'], undefined);
  assert.doesNotMatch(plain['3D/3dmodel.model'], /rulecad:material|xmlns:rulecad/);
});

test("a link's material reaches its 3MF as text, never as markup", async () => {
  const evil = 'PLA</metadata><metadata name="Title">x';
  const files = unzip(await threemf({ title: 'box', material: evil, ...fromTriangles(cube([0, 0, 0], [10, 10, 10])) }));
  assert.match(files['3D/3dmodel.model'], /<metadata name="rulecad:material">PLA&lt;\/metadata&gt;&lt;metadata/);
  assert.equal(files['3D/3dmodel.model'].match(/<metadata name="Title">/g).length, 1);
  assert.deepEqual(JSON.parse(files['Metadata/project_settings.config']).filament_type, ['PLA']);
});

test('stlFile writes parts given as triangles as one STL that reads back; stl() of a link writes the same mesh', () => {
  const parts = [cube([0, 0, 0], [10, 10, 10]), cube([20, 0, 0], [30, 5, 5])];
  const bytes = stlFile(parts, { name: 'demo/two' });
  const back = fromSTL(bytes);
  assert.equal(back.length, 24);
  assert.deepEqual(
    back[0],
    parts[0][0].map((p) => p.map(Math.fround)),
  );
  assert.match(new TextDecoder().decode(bytes.subarray(0, 80)), /^rulecad demo\/two/);
  const m = { title: 'cube', ...fromTriangles(parts[0]) };
  assert.equal(fromSTL(stl(m)).length, 12);
});
