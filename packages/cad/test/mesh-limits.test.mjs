// cad's mesh readers on files made to hurt them: a 3MF whose objects hold each other many times over, a zip entry
// that unpacks far past its size, an STL or 3MF corner that is not a number, an empty mesh. Each is refused in plain
// words, before it can fill memory or turn into sizes that are not numbers. (The hostile files are built here.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { zip } from '@rulecad/model-link';
import * as m from '../lib/mesh.mjs';

const MB = 1024 * 1024;
const corners = '<vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/>';
const model = (resources, item) =>
  `<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
  `<resources>${resources}</resources><build><item objectid="${item}"/></build></model>`;
const mesh = (id, verts = corners, tris = '<triangle v1="0" v2="1" v3="2"/>') =>
  `<object id="${id}" type="model"><mesh><vertices>${verts}</vertices><triangles>${tris}</triangles></mesh></object>`;
const threemf = async (xml) => Buffer.from(await zip([['3D/3dmodel.model', xml]]));

// object 1 is `first`; each object above holds the one below it `fan` times, `depth` deep
function nested(first, fan, depth) {
  let objs = first;
  for (let d = 2; d <= depth + 1; d++)
    objs += `<object id="${d}" type="model"><components>${`<component objectid="${d - 1}"/>`.repeat(fan)}</components></object>`;
  return threemf(model(objs, depth + 1));
}

test('a 3MF that places more triangles than cad reads is refused before any is placed', async () => {
  assert.equal((await m.read3mf(await nested(mesh(1), 10, 3))).length, 1000, 'a thousand copies are read as before');
  const bomb = await nested(mesh(1), 10, 7); // under half a kilobyte, ten million triangles once placed
  assert.ok(bomb.length < 1024, `the file is small (${bomb.length} bytes)`);
  const t0 = Date.now();
  assert.throws(() => m.read3mf(bomb), /the 3MF places 10,000,000 triangles, more than the 2,000,000 cad reads/);
  assert.ok(Date.now() - t0 < 2000, `refused at once (${Date.now() - t0} ms), without placing them first`);
  // objects that only hold others are counted too: a million placings of an object with no triangles
  const hollow = await nested(mesh(1, corners, ''), 10, 6);
  assert.throws(
    () => m.read3mf(hollow),
    /the 3MF places its objects 1,111,111 times, more than the 100,000 cad follows/,
  );
});

test('a zip entry that unpacks past the limit is refused, naming the limit', async () => {
  assert.equal(m.MESH_LIMITS.unzipped, 512 * MB, 'the limit is 512 MB');
  const one = Buffer.from(await zip([['3D/3dmodel.model', ' '.repeat(4 * MB)]]));
  assert.ok(one.length < 64 * 1024, `4 MB of spaces pack small (${one.length} bytes)`);
  assert.equal(m.unzip(one)['3D/3dmodel.model'].length, 4 * MB, 'within the limit it unpacks');
  assert.throws(() => m.unzip(one, { max: MB }), /the zip unpacks to more than 1 MB/);
  // two entries that each fit, but not together
  const two = Buffer.from(
    await zip([
      ['a.model', ' '.repeat(4 * MB)],
      ['b.model', ' '.repeat(4 * MB)],
    ]),
  );
  assert.throws(() => m.unzip(two, { max: 6 * MB }), /the zip unpacks to more than 6 MB/);
  // the entry is stopped as it unpacks, not unpacked whole and then weighed: zlib is never asked for more than is left
  const real = zlib.inflateRawSync,
    asked = [];
  zlib.inflateRawSync = (data, o) => (asked.push(o?.maxOutputLength ?? Infinity), real(data, o));
  try {
    assert.throws(() => m.unzip(one, { max: MB }), /more than 1 MB/);
    assert.throws(() => m.unzip(two, { max: 6 * MB }), /more than 6 MB/);
  } finally {
    zlib.inflateRawSync = real;
  }
  assert.deepEqual(asked, [MB + 1, 6 * MB + 1, 2 * MB + 1], 'each entry may unpack to one byte more than is left');
  // read3mf passes the same limit on
  assert.throws(() => m.read3mf(one, { max: MB }), /the zip unpacks to more than 1 MB/);
});

test('an STL or 3MF corner that is not three numbers is refused, naming it', async () => {
  assert.throws(
    () => m.readStl(Buffer.from('vertex 0 0 0\nvertex x 0 0\nvertex 0 1 0')),
    /not an STL: corner 2 \(triangle 1\) is "x 0 0", not three numbers/,
  );
  assert.throws(
    () => m.readStl(Buffer.from('vertex 0 0 0\nvertex 0 1 0\nvertex 1 0 Infinity')),
    /corner 3 \(triangle 1\) is "1 0 Infinity", not three numbers/,
  );
  // a binary STL: corner 2 of triangle 1 is not a number
  const bin = Buffer.alloc(84 + 50);
  bin.writeUInt32LE(1, 80);
  bin.writeFloatLE(NaN, 84 + 12 + 12);
  assert.throws(() => m.readStl(bin), /not an STL: corner 2 of triangle 1 is not three numbers/);
  // one that says it holds more triangles than cad reads is refused before they are read
  assert.equal(m.MESH_LIMITS.triangles, 2_000_000);
  const three = Buffer.alloc(84 + 3 * 50);
  three.writeUInt32LE(3, 80);
  assert.equal(m.readStl(three).length, 3);
  assert.throws(() => m.readStl(three, { triangles: 2 }), /the STL has 3 triangles, more than the 2 cad reads/);
  const words = Buffer.from('vertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\n'.repeat(3));
  assert.throws(() => m.readStl(words, { triangles: 2 }), /the STL has more than the 2 triangles cad reads/);
  // a 3MF corner with a word for a number, and a triangle naming a corner its object hasn't got
  const odd = '<vertex x="0" y="0" z="0"/><vertex x="1" y="zero" z="0"/><vertex x="0" y="1" z="0"/>';
  await assert.rejects(
    async () => m.read3mf(await threemf(model(mesh(1, odd), 1))),
    /the 3MF's corner 2 of object 1 \(3D\/3dmodel\.model\) is not three numbers/,
  );
  await assert.rejects(
    async () => m.read3mf(await threemf(model(mesh(1, corners, '<triangle v1="0" v2="1" v3="7"/>'), 1))),
    /the 3MF's triangle 1 of object 1 \(3D\/3dmodel\.model\) names corner 8, and the object has 3/,
  );
});

test('an empty mesh has no size and no volume: bounds and volume say so', () => {
  assert.throws(() => m.bounds([]), /no triangles/);
  assert.throws(() => m.volume([]), /no triangles/);
  const t = [
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ];
  assert.deepEqual(m.bounds(t).size, [1, 1, 0]);
  assert.equal(m.volume(t), 0);
});

// Ways round the limits above, found after the fix: each is counted as it is read, or refused, not held first.
test('a 3MF naming millions of build items or components is refused as they are read, not after', async () => {
  const many = (n, s) => s.repeat(n);
  // two million build items: a small file, refused before they are all held (they took seconds and a gigabyte)
  const items = await threemf(
    model(mesh(1), 1).replace('</build>', `${many(2_000_000, '<item objectid="1"/>')}</build>`),
  );
  assert.ok(items.length < 512 * 1024, `the file is small (${items.length} bytes)`);
  const t0 = Date.now();
  assert.throws(() => m.read3mf(items), /the 3MF places its objects more than the 100,000 times cad follows/);
  assert.ok(Date.now() - t0 < 5000, `refused in ${Date.now() - t0} ms`);
  // two million components naming an object that isn't there: each named is counted
  const parts = `<object id="2" type="model"><components>${many(2_000_000, '<component objectid="9"/>')}</components></object>`;
  await assert.rejects(
    async () => m.read3mf(await threemf(model(mesh(1) + parts, 1))),
    /the 3MF places its objects more than the 100,000 times cad follows/,
  );
});

test('a 3MF holding more corners than its triangles could use is refused as they are read', async () => {
  const lots = '<vertex x="0" y="0" z="0"/>'.repeat(31) + corners;
  await assert.rejects(
    async () => m.read3mf(await threemf(model(mesh(1, lots), 1)), { triangles: 10 }),
    /the 3MF holds more than the 30 corners cad reads/,
  );
  assert.equal((await m.read3mf(await threemf(model(mesh(1), 1)), { triangles: 10 })).length, 1);
});

test('a 3MF placing its corners past what a number holds is refused, not read as sizes that are not numbers', async () => {
  const far = (t) =>
    threemf(model(mesh(1), 1).replace('<item objectid="1"/>', `<item objectid="1" transform="${t}"/>`));
  await assert.rejects(
    async () => m.read3mf(await far('1e308 0 0 0 1 0 0 0 1 1e308 0 0')),
    /the 3MF places object 1 so far out that its corners are not numbers/,
  );
  // two finite turns, one inside the other, that multiply past a number
  const nest = `<object id="2"><components><component objectid="1" transform="1e200 0 0 0 1e200 0 0 0 1e200 0 0 0"/></components></object>`;
  const xml = model(mesh(1) + nest, 2).replace(
    'objectid="2"/>',
    'objectid="2" transform="1e200 0 0 0 1e200 0 0 0 1e200 0 0 0"/>',
  );
  await assert.rejects(async () => m.read3mf(await threemf(xml)), /so far out that its corners are not numbers/);
});

test('a 3MF with many objects never closed is read in one pass, not stuck for minutes', async () => {
  const open = await threemf(model('<object id="1">'.repeat(40_000), 1));
  const t0 = Date.now();
  // (an object never closed is not read, as before)
  assert.throws(() => m.read3mf(open), /the 3MF has no triangles/);
  assert.ok(Date.now() - t0 < 3000, `read in ${Date.now() - t0} ms (it took 40 s)`);
  assert.equal(
    (await m.read3mf(await threemf(model(mesh(1) + '<objects/>' + mesh(2), 2)))).length,
    1,
    '<objects> is not <object>',
  );
});
