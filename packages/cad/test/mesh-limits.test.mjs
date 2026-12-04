// cad's mesh readers on files made to hurt them: a 3MF whose objects hold each other many times over, a zip entry
// that unpacks far past its size, an STL or 3MF corner that is not a number, an empty mesh. Each is refused in plain
// words, before it can fill memory or turn into sizes that are not numbers. (The hostile files are built here.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constants as bufferLimits } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { zip } from '@rulecad/model-link';
import * as m from '../lib/mesh.mjs';
import { workspace } from './helpers.mjs';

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

// A zip from elsewhere whose numbers point past its end, and a 3MF nested deeper than cad follows (Hardening 10.23)
test('a zip whose offsets or sizes point past its end is refused as a damaged zip file, naming the entry', async () => {
  const good = Buffer.from(await zip([['3D/3dmodel.model', model(mesh(1), 1)]]));
  assert.equal(m.read3mf(good).length, 1, 'the whole file reads');
  const e = good.length - 22,
    cd = good.readUInt32LE(e + 16);
  const broken = (at, value) => {
    const b = Buffer.from(good);
    b.writeUInt32LE(value, at);
    return b;
  };
  // the central directory said to start past the end
  assert.throws(
    () => m.unzip(broken(e + 16, good.length + 100)),
    /^Error: a damaged zip file: its list of files starts past its end/,
  );
  // an entry's own header said to start past the end, and its packed size running past it
  assert.throws(
    () => m.unzip(broken(cd + 42, good.length + 100)),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) starts past the end of the file/,
  );
  assert.throws(
    () => m.unzip(broken(cd + 20, good.length * 4)),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) runs past the end of the file/,
  );
  // a file cut short in its list of files
  assert.throws(
    () => m.unzip(Buffer.concat([good.subarray(0, cd + 10), good.subarray(e)])),
    /^Error: a damaged zip file/,
  );
  // a list of files that is not one, and an entry that is somewhere in the file but not where the list says
  assert.throws(
    () => m.unzip(broken(cd, 0x12345678)),
    /^Error: a damaged zip file: entry 1 of its list of files is not an entry/,
  );
  assert.throws(
    () => m.unzip(broken(cd + 42, 8)),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) is not where its list of files says/,
  );
  // packed data that is not: zlib's own word for it comes after the entry's name
  const start = 30 + good.readUInt16LE(26) + good.readUInt16LE(28),
    spoiled = Buffer.from(good);
  spoiled.fill(0xff, start, start + 4);
  assert.throws(
    () => m.unzip(spoiled),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) doesn't unpack \(.+\)/,
  );
  // readMesh names the file
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  try {
    fs.writeFileSync(path.join(dir, 'part.3mf'), broken(cd + 42, good.length + 100));
    assert.throws(() => m.readMesh(path.join(dir, 'part.3mf')), /^Error: part\.3mf: a damaged zip file: entry 1/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The same zip written the Zip64 way (for files past 4 GB: the sizes and places are 64-bit, in a record of their own
// and in each entry's extra field), which cad reads too
function zip64(g) {
  const e = g.length - 22,
    cd = g.readUInt32LE(e + 16),
    n = g.readUInt16LE(e + 10);
  const list = [];
  for (let i = 0, p = cd; i < n; i++) {
    const nameLen = g.readUInt16LE(p + 28),
      head = Buffer.from(g.subarray(p, p + 46 + nameLen)),
      extra = Buffer.alloc(28);
    extra.writeUInt16LE(1, 0);
    extra.writeUInt16LE(24, 2);
    [24, 20, 42].forEach((at, k) => extra.writeBigUInt64LE(BigInt(head.readUInt32LE(at)), 4 + 8 * k));
    for (const at of [20, 24, 42]) head.writeUInt32LE(0xffffffff, at);
    head.writeUInt16LE(28, 30);
    head.writeUInt16LE(0, 32);
    list.push(head, extra);
    p += 46 + nameLen + g.readUInt16LE(p + 30) + g.readUInt16LE(p + 32);
  }
  const files = Buffer.concat(list),
    record = Buffer.alloc(56),
    locator = Buffer.alloc(20),
    end = Buffer.from(g.subarray(e));
  record.writeUInt32LE(0x06064b50, 0);
  record.writeBigUInt64LE(44n, 4);
  for (const at of [24, 32]) record.writeBigUInt64LE(BigInt(n), at);
  record.writeBigUInt64LE(BigInt(files.length), 40);
  record.writeBigUInt64LE(BigInt(cd), 48);
  locator.writeUInt32LE(0x07064b50, 0);
  locator.writeBigUInt64LE(BigInt(cd + files.length), 8);
  locator.writeUInt32LE(1, 16);
  for (const at of [8, 10]) end.writeUInt16LE(0xffff, at);
  for (const at of [12, 16]) end.writeUInt32LE(0xffffffff, at);
  return Buffer.concat([g.subarray(0, cd), files, record, locator, end]);
}

test('a zip written with 64-bit sizes reads the same, and is refused the same when they point past its end', async () => {
  const good = Buffer.from(
      await zip([
        ['3D/3dmodel.model', model(mesh(1), 1)],
        ['b.txt', 'x'.repeat(10)],
      ]),
    ),
    big = zip64(good);
  assert.deepEqual(m.unzip(big), m.unzip(good), 'the same files');
  assert.equal(m.read3mf(big).length, 1);
  const e = big.length - 22,
    record = e - 20 - 56,
    cd = good.readUInt32LE(good.length - 22 + 16),
    extra = cd + 46 + '3D/3dmodel.model'.length;
  const broken = (write) => {
    const b = Buffer.from(big);
    write(b);
    return b;
  };
  const past = BigInt(big.length + 100);
  // its record of 64-bit sizes said to be past the end, and so far past it that the number can't be held exactly
  for (const at of [past, 2n ** 63n])
    assert.throws(
      () => m.unzip(broken((b) => b.writeBigUInt64LE(at, e - 12))),
      /^Error: a damaged zip file: its record of large sizes is past its end/,
    );
  assert.throws(
    () => m.unzip(broken((b) => b.writeBigUInt64LE(past, record + 48))),
    /^Error: a damaged zip file: its list of files starts past its end/,
  );
  // more files said than there are: the list runs into what follows it, which is not an entry
  assert.throws(
    () => m.unzip(broken((b) => b.writeBigUInt64LE(2n ** 40n, record + 32))),
    /^Error: a damaged zip file: entry 3 of its list of files is not an entry/,
  );
  // an entry's 64-bit place and packed size past the end, and an entry that says it has them and has not
  assert.throws(
    () => m.unzip(broken((b) => b.writeBigUInt64LE(past, extra + 20))),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) starts past the end of the file/,
  );
  assert.throws(
    () => m.unzip(broken((b) => b.writeBigUInt64LE(2n ** 62n, extra + 12))),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) runs past the end of the file/,
  );
  assert.throws(
    () => m.unzip(broken((b) => b.writeUInt16LE(8, extra + 2))),
    /^Error: a damaged zip file: entry 1 \(3D\/3dmodel\.model\) lacks the large sizes it says it has/,
  );
});

test("a damaged zip's entry is named in print: a name of characters that are not, or a very long one, is made plain", async () => {
  const name = `a\u001b[2J\u0007b\u202e${'c'.repeat(200)}.model`,
    good = Buffer.from(await zip([[name, 'x']])),
    cd = good.readUInt32LE(good.length - 22 + 16),
    b = Buffer.from(good);
  b.writeUInt32LE(good.length + 100, cd + 42);
  let said = '';
  try {
    m.unzip(b);
  } catch (err) {
    said = err.message;
  }
  // (the first 80 characters of it, each one that is not print as "?")
  assert.equal(said, `a damaged zip file: entry 1 (a?[2J?b?${'c'.repeat(72)}...) starts past the end of the file`);
  // (the file itself is still held under its own name)
  assert.deepEqual(Object.keys(m.unzip(good)), [name]);
});

// Every way of damaging a zip, tried by the thousand (the same thousands each run): the file reads, or is refused in
// cad's own words. Never Node's "RangeError ... out of range", which says nothing of the file to the person reading it.
test("a zip damaged anywhere reads or is refused in plain words, never with an error of Node's own", async () => {
  const good = Buffer.from(
    await zip([
      ['3D/3dmodel.model', 'hello '.repeat(40)],
      ['b.txt', 'x'.repeat(10)],
    ]),
  );
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n) => Math.floor(rnd() * n),
    edges = [0, 1, 0x7f, 0x80, 0xfe, 0xff];
  const plain = /^(not a zip file|a damaged zip file: .+|the zip unpacks to more than \d+ MB, the most cad reads)$/s;
  const said = new Set();
  let read = 0;
  for (const whole of [good, zip64(good)])
    for (let i = 0; i < 3000; i++) {
      let b = Buffer.from(whole);
      const kind = rnd();
      if (kind < 0.5)
        // a byte or a few changed
        for (let k = 1 + upTo(3); k > 0; k--) b[upTo(b.length)] = rnd() < 0.5 ? edges[upTo(edges.length)] : upTo(256);
      // four bytes set to a large number, or one just past the end
      else if (kind < 0.8)
        b.writeUInt32LE(
          [0xffffffff, 0x7fffffff, b.length, b.length - 1, b.length + 1, upTo(2 * b.length)][upTo(6)],
          upTo(b.length - 4),
        );
      else if (kind < 0.9) {
        // a piece cut out of the middle
        const at = upTo(b.length);
        b = Buffer.concat([b.subarray(0, at), b.subarray(Math.min(b.length, at + upTo(64)))]);
      } else b = b.subarray(0, upTo(b.length)); // the end cut off
      try {
        m.unzip(b);
        read++;
      } catch (err) {
        assert.equal(err.constructor, Error, `file ${i}: ${err.stack}`);
        assert.match(err.message, plain, `file ${i}`);
        said.add(err.message);
      }
    }
  assert.ok(read > 500 && read < 5500, `some still read, most do not (${read} of 6000)`);
  // (each of the refusals is met on the way)
  for (const what of [
    /^not a zip file$/,
    /: its list of files starts past its end$/,
    /: its list of files runs past its end at entry \d+$/,
    /: entry \d+ of its list of files is not an entry$/,
    /: entry \d+ \(.*\) starts past the end of the file$/s,
    /: entry \d+ \(.*\) is not where its list of files says$/s,
    /: entry \d+ \(.*\) runs past the end of the file$/s,
    /: entry \d+ \(.*\) doesn't unpack \(.+\)$/s,
    /: its record of large sizes is past its end$/,
    /: entry \d+ \(.*\) lacks the large sizes it says it has$/s,
  ])
    assert.ok(
      [...said].some((x) => what.test(x)),
      `${what} is among them`,
    );
});

test('a 3MF nesting its objects more than 16 deep is refused, naming the object and the limit', async () => {
  assert.equal(m.MESH_LIMITS.depth, 16);
  assert.equal(m.read3mf(await nested(mesh(1), 1, 16)).length, 1, '16 deep reads as before');
  const deep = await nested(mesh(1), 1, 17);
  assert.throws(
    () => m.read3mf(deep),
    /the 3MF holds object 1 \(3D\/3dmodel\.model\) more than 16 levels deep inside others, the most cad follows/,
  );
  // an object that holds itself: refused, not placed 17 times and cut off
  const self = `<object id="2" type="model"><components><component objectid="1"/><component objectid="2"/></components></object>`;
  const loop = await threemf(model(mesh(1) + self, 2));
  assert.throws(() => m.read3mf(loop), /the 3MF's object 2 \(3D\/3dmodel\.model\) holds itself, so it has no end/);
});

test('cad measure says which file is damaged or too deep, in one plain line', async () => {
  const { ws, cad, done } = workspace();
  try {
    const good = Buffer.from(await zip([['3D/3dmodel.model', model(mesh(1), 1)]])),
      cut = Buffer.from(good);
    cut.writeUInt32LE(good.length + 100, good.readUInt32LE(good.length - 22 + 16) + 42);
    fs.writeFileSync(path.join(ws, 'cut.3mf'), cut);
    fs.writeFileSync(path.join(ws, 'deep.3mf'), await nested(mesh(1), 1, 17));
    const damaged = cad.refused('cut.3mf: a damaged zip file: entry 1 (3D/3dmodel.model)', 'measure', 'cut.3mf');
    const deep = cad.refused(
      'deep.3mf: the 3MF holds object 1 (3D/3dmodel.model) more than 16 levels deep inside others, the most cad follows',
      'measure',
      'deep.3mf',
    );
    for (const out of [damaged, deep]) {
      assert.doesNotMatch(out, /RangeError|out of range|\n\s+at /, "none of Node's own words, and no stack");
      assert.equal(out.trim().split('\n').length, 1, out);
    }
  } finally {
    done();
  }
});

// A 3MF's model file may unpack to 512 MB and an STL may be any size, but Node holds no text longer than a little under
// 512 MB of characters: past it, it said "Cannot create a string longer than 0x1fffffe8 characters", which names
// neither the file nor a limit. (The limit is passed in small here: the real one takes half a gigabyte to reach.)
test('a 3MF model file or a text STL past the longest text Node holds is refused, the limit said', async () => {
  assert.equal(m.MESH_LIMITS.text, bufferLimits.MAX_STRING_LENGTH, "the limit is Node's own");
  const long = await threemf(model(mesh(1), 1) + ' '.repeat(MB));
  assert.equal(m.read3mf(long).length, 1, 'within the limit it reads');
  assert.throws(
    () => m.read3mf(long, { text: MB }),
    /^Error: the 3MF's model file 3D\/3dmodel\.model is more than 1 MB of text, the most cad reads$/,
  );
  const stl = Buffer.from(`solid x\nfacet\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendfacet\n${' '.repeat(MB)}`);
  assert.equal(m.readStl(stl).length, 1);
  assert.throws(() => m.readStl(stl, { text: MB }), /^Error: the STL is more than 1 MB of text, the most cad reads$/);
  // at the real limit, refused by its size before any of it is made into text (a file of nothing, one byte past it)
  const t0 = Date.now();
  assert.throws(
    () => m.readStl(Buffer.alloc(m.MESH_LIMITS.text + 1)),
    /^Error: the STL is more than \d+ MB of text, the most cad reads$/,
  );
  assert.ok(Date.now() - t0 < 5000, `refused at once (${Date.now() - t0} ms)`);
});

test('cad measure says a folder, or a file past the 2 GB Node reads at once, is not read, in one plain line', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.mkdirSync(path.join(ws, 'dir.3mf'));
    const said = [cad.refused('dir.3mf: a folder, not an STL or 3MF file', 'measure', 'dir.3mf')];
    assert.throws(() => m.readMesh(path.join(ws, 'dir.3mf')), /^Error: dir\.3mf: a folder, not an STL or 3MF file$/);
    // (a file of 2 GB and a byte that takes no room on the disc; on Windows it would take the room)
    if (process.platform !== 'win32') {
      fs.closeSync(fs.openSync(path.join(ws, 'huge.stl'), 'w'));
      fs.truncateSync(path.join(ws, 'huge.stl'), 2 ** 31 + 1);
      said.push(cad.refused('huge.stl: more than 2 GB, the most cad reads of a file', 'measure', 'huge.stl'));
    }
    for (const out of said) {
      assert.doesNotMatch(out, /EISDIR|illegal operation|File size|RangeError|\n\s+at /, "none of Node's own words");
      assert.equal(out.trim().split('\n').length, 1, out);
    }
  } finally {
    done();
  }
});
