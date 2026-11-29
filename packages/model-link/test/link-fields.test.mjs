// A model link is data from anyone: the page on jonibach.github.io opens whatever link it is given. Two of a link's
// fields used to reach a file the page offers without being checked. A part's filament slot (parts[n][5], or a placed
// shape's slot) was written as it was into the 3MF's Bambu settings, so a slot of '2"/><metadata …' put XML of the
// sender's choosing in the slicer project. And a board's fab file was any bytes under a .zip name, offered under the
// page's "Download for JLCPCB" button. These tests hold decode() to refusing both, and the 3MF writers to whole-number
// extruders only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { decode, check, fromTriangles, fromParts, fromShapes, threemf, bambu3mf, zip } from '@rulecad/model-link';
import { token } from './token.mjs';

const tris = [
  [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ],
  [
    [0, 0, 0],
    [0, 10, 0],
    [0, 0, 10],
  ],
  [
    [0, 0, 0],
    [0, 0, 10],
    [10, 0, 0],
  ],
  [
    [10, 0, 0],
    [0, 0, 10],
    [0, 10, 0],
  ],
];
const base = { title: 'tet', ...fromTriangles(tris) };
const INJECT = '2"/><metadata key="evil" value="1';
// (packed without encode()'s checks, as a crafted link is: decode() must refuse it by itself)
const roundTrip = async (m) => decode(token(m));

// The files in a zip, by name (stored or deflated)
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
const extruders = (config) => [...config.matchAll(/<metadata key="extruder" value="([^"]*)"\/>/g)].map((x) => x[1]);
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

test('a part whose filament slot carries markup is refused, in a plain message', async () => {
  const m = { ...base, parts: [['a.cap', 'part', 'cap', 0, 4, INJECT]] };
  await assert.rejects(
    roundTrip(m),
    (e) => /filament slot/.test(e.message) && /whole number from 1 to 16/.test(e.message),
  );
  assert.match(check(m)[0]?.text ?? '', /filament slot/);
});

test('a slot must be a whole number from 1 to 16: 0, 17, 2.5 and "2" are refused, 1 to 16 open', async () => {
  for (const slot of [0, 17, 2.5, '2', -1, null]) {
    if (slot === null) continue; // (no slot at all is slot 1: below)
    await assert.rejects(
      roundTrip({ ...base, parts: [['a', 'part', 'a', 0, 4, slot]] }),
      /filament slot/,
      `slot ${JSON.stringify(slot)}`,
    );
  }
  for (const slot of [1, 2, 16])
    assert.equal((await roundTrip({ ...base, parts: [['a', 'part', 'a', 0, 4, slot]] })).parts[0][5], slot);
  assert.equal((await roundTrip({ ...base, parts: [['a', 'part', 'a', 0, 4]] })).parts[0].length, 5);
});

test('a placed shape whose slot carries markup is refused too', async () => {
  const shape = { role: 'part', label: 'cap', slot: INJECT, ...fromTriangles(tris) };
  await assert.rejects(
    roundTrip({ title: 'keys', shapes: [shape], place: [[0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]] }),
    /filament slot/,
  );
  const fine = { ...shape, slot: 3 };
  const back = await roundTrip({ title: 'keys', shapes: [fine], place: [[0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]] });
  assert.equal(back.parts[0][5], 3);
});

test('every extruder the 3MF writers write is a whole number from 1 to 16', async () => {
  const m = {
    ...fromParts([
      { name: 'k.cap', triangles: tris },
      { name: 'k.legend', triangles: tris, slot: 2 },
      { name: 'k.pillar', triangles: tris, slot: 16 },
    ]),
    title: 'key',
  };
  const config = unzip(await threemf(await roundTrip(m)))['Metadata/model_settings.config'];
  const found = extruders(config);
  assert.ok(found.length >= 4, config);
  for (const x of found) assert.ok(/^\d+$/.test(x) && Number(x) >= 1 && Number(x) <= 16, `extruder "${x}"`);
  assert.deepEqual(found, ['1', '1', '2', '16']);
  assert.doesNotMatch(config, /evil/);
});

test('the 3MF writers refuse a slot that is not a whole number from 1 to 16, even when handed one directly', async () => {
  // a model that never went through decode(): the writers check for themselves, so no slot reaches the XML as text
  await assert.rejects(threemf({ ...base, parts: [['a.cap', 'part', 'cap', 0, 4, INJECT]] }), /filament slot/);
  await assert.rejects(
    bambu3mf([{ name: 'k', parts: [{ name: 'cap', triangles: tris, slot: INJECT }] }]),
    /filament slot/,
  );
  await assert.rejects(bambu3mf([{ name: 'k', parts: [{ name: 'cap', triangles: tris, slot: 40 }] }]), /filament slot/);
  // no slot is slot 1, as it always was
  assert.deepEqual(
    extruders(
      unzip(await bambu3mf([{ name: 'k', parts: [{ name: 'cap', triangles: tris }] }]))[
        'Metadata/model_settings.config'
      ],
    ),
    ['1', '1'],
  );
});

test('fromParts and fromShapes keep a slot as a number, even one given as text (a project file can hold "3")', async () => {
  assert.equal(fromParts([{ name: 'a', triangles: tris, slot: '3' }]).parts[0][5], 3);
  assert.equal(
    fromShapes([
      {
        shape: 's',
        role: 'part',
        label: 'a',
        slot: '3',
        triangles: tris,
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
        name: 'a',
      },
    ]).shapes[0].slot,
    3,
  );
  // so a link made from them opens
  assert.equal(
    (await roundTrip({ title: 'a', ...fromParts([{ name: 'a', triangles: tris, slot: '3' }]) })).parts[0][5],
    3,
  );
});

test('a fab file that is not a zip is refused, in a plain message', async () => {
  const m = { ...base, fab: [{ name: 'evil.zip', zip: b64(Buffer.from('MZ not a zip')) }] };
  await assert.rejects(roundTrip(m), (e) => /fab file/.test(e.message) && /not a board's zip/.test(e.message));
});

test("a zip holding anything but a board's files is refused", async () => {
  for (const names of [['board.GTL', 'setup.exe'], ['index.html'], ['board.GTL', '../board.GBL'], []]) {
    const z = await zip(names.map((n) => [n, 'G04 x*']));
    await assert.rejects(
      roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(z) }] }),
      /not a board's zip/,
      names.join(', ') || 'empty',
    );
  }
  // a name with a control character or a colon (an unzipper can cut a name at a nul: 'evil.exe\0.txt')
  for (const name of ['evil.exe\0.txt', 'pad.GTL:evil', 'c:pad.GTL']) {
    const z = await zip([[name, 'G04 x*']]);
    await assert.rejects(
      roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(z) }] }),
      /not a board's zip/,
      JSON.stringify(name),
    );
  }
  // bytes before the zip (a program with a zip stuck on the end) are refused too
  const z = await zip([['board.GTL', 'G04 x*']]);
  await assert.rejects(
    roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(Buffer.concat([Buffer.from('MZ\x90\x00'), z])) }] }),
    /not a board's zip/,
  );
});

test("a board's real fab zip opens: Gerbers, drill files, BOM and placement", async () => {
  const names = [
    'pad.GTL',
    'pad.GBL',
    'pad.GTS',
    'pad.GBS',
    'pad.GTO',
    'pad.GBO',
    'pad.GTP',
    'pad.GBP',
    'pad.GKO',
    'pad.G1',
    'pad.G2',
    'pad-PTH.DRL',
    'pad-NPTH.DRL',
    'pad-bom.csv',
    'pad-cpl.csv',
    'gerbers/pad.gbr',
    'pad.gm1',
    'pad.xln',
    'readme.txt',
    'pad.pos',
  ];
  const z = await zip(names.map((n) => [n, 'G04 x*']));
  const back = await roundTrip({ ...base, fab: [{ name: 'pad-fab.zip', zip: b64(z) }] });
  assert.equal(back.fab[0].zip, b64(z));
});

// The zip's entries, one after another, with the directory left listing only the first: an entry the directory
// doesn't list is hidden from a reader of the directory, but an unzipper that reads the entries in order unpacks it
function hideEntry(z) {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength),
    end = z.length - 22,
    dir = dv.getUint32(end + 16, true);
  const first = 46 + dv.getUint16(dir + 28, true); // the directory's first record
  const out = new Uint8Array(dir + first + 22);
  out.set(z.subarray(0, dir), 0);
  out.set(z.subarray(dir, dir + first), dir);
  out.set(z.subarray(end, end + 22), dir + first);
  const o = new DataView(out.buffer),
    e = dir + first;
  o.setUint16(e + 8, 1, true);
  o.setUint16(e + 10, 1, true);
  o.setUint32(e + 12, first, true);
  return out;
}

test('a fab zip hiding a file between its entries, or bytes between them, is refused', async () => {
  const z = await zip([
    ['board.GTL', 'G04 x*'],
    ['setup.exe', 'MZ'],
  ]);
  await assert.rejects(
    roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(hideEntry(z)) }] }),
    /not a board's zip/,
    'an entry the directory does not list',
  );
  // the same zip with only board files, cut the same way: the second file is still there, unlisted
  const good = await zip([
    ['board.GTL', 'G04 x*'],
    ['board.GBL', 'G04 y*'],
  ]);
  await assert.rejects(
    roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(hideEntry(good)) }] }),
    /not a board's zip/,
    'any unlisted entry',
  );
  // and as it was made, it opens
  assert.equal((await roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(good) }] })).fab[0].zip, b64(good));
});

// Zips put together by hand, a byte at a time, for the ways round the directory check that unzippers take: each
// stored (not packed), with any field set as the test needs. entries: [{ name, data, local: {…}, central: {…} }], the
// two objects overriding a header's fields; options: the zip's comment, and bytes to put inside the last entry's comment
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const le = (n, v) => {
  const b = Buffer.alloc(n);
  if (n === 2) b.writeUInt16LE(v);
  else b.writeUInt32LE(v >>> 0);
  return b;
};
const header = (sig, f, local) =>
  Buffer.concat([
    le(4, sig),
    ...(local ? [] : [le(2, f.made ?? 20)]),
    le(2, 20),
    le(2, f.flags ?? 0),
    le(2, f.method ?? 0),
    le(4, 0),
    le(4, f.crc),
    le(4, f.packed),
    le(4, f.size),
    le(2, f.name.length),
    le(2, f.extra?.length ?? 0),
    ...(local ? [] : [le(2, f.comment?.length ?? 0), le(2, 0), le(2, 0), le(4, f.attrs ?? 0), le(4, f.offset)]),
    f.name,
    f.extra ?? Buffer.alloc(0),
    ...(local ? [] : [f.comment ?? Buffer.alloc(0)]),
  ]);
const localHeader = (name, data) =>
  header(
    0x04034b50,
    { name: Buffer.from(name, 'latin1'), crc: crc32(data), packed: data.length, size: data.length },
    true,
  );
function handZip(entries, { comment = Buffer.alloc(0) } = {}) {
  const parts = [],
    dir = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'latin1'),
      data = e.bytes ?? Buffer.from(e.data),
      plain = Buffer.from(e.data ?? '');
    const f = { name, crc: crc32(plain), packed: data.length, size: plain.length, offset };
    const L = header(0x04034b50, { ...f, ...e.local }, true);
    parts.push(L, data);
    dir.push(header(0x02014b50, { ...f, ...e.central }, false));
    offset += L.length + data.length;
  }
  const D = Buffer.concat(dir);
  return Buffer.concat([
    ...parts,
    D,
    le(4, 0x06054b50),
    le(2, 0),
    le(2, 0),
    le(2, entries.length),
    le(2, entries.length),
    le(4, D.length),
    le(4, offset),
    le(2, comment.length),
    comment,
  ]);
}
const refused = (z, why) =>
  assert.rejects(roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(z) }] }), /not a board's zip/, why);

test('a hand-made zip of board files opens (the builder the next tests use)', async () => {
  const z = handZip([
    { name: 'pad.GTL', data: 'G04 x*\n' },
    { name: 'pad-bom.csv', data: 'a,b\n' },
  ]);
  assert.equal((await roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(z) }] })).fab[0].zip, b64(z));
});

test("a fab zip whose entry's own header gives another size than its directory record is refused", async () => {
  // (a streaming unzipper, bsdtar reading from a pipe, ends pad.GTL early and finds setup.exe inside its bytes)
  const real = Buffer.from('G04 x*\n'),
    evil = Buffer.concat([localHeader('setup.exe', Buffer.from('MZ!')), Buffer.from('MZ!')]);
  await refused(
    handZip([
      {
        name: 'pad.GTL',
        data: 'G04 x*\n',
        bytes: Buffer.concat([real, evil]),
        local: { packed: real.length, size: real.length },
      },
    ]),
    'shorter in its own header',
  );
  // nor may the packing, the check sum or the flags differ, and no entry has its sizes after its bytes (flag 8)
  await refused(handZip([{ name: 'pad.GTL', data: 'G04*', local: { method: 8 } }]), 'packing differs');
  await refused(handZip([{ name: 'pad.GTL', data: 'G04*', local: { crc: 1 } }]), 'check sum differs');
  await refused(
    handZip([{ name: 'pad.GTL', data: 'G04*', local: { flags: 8 }, central: { flags: 8 } }]),
    'sizes after the bytes',
  );
  await refused(handZip([{ name: 'pad.GTL', data: 'G04*', local: { flags: 1 }, central: { flags: 1 } }]), 'encrypted');
});

test('a fab zip with a second directory in a comment is refused', async () => {
  // a zip comment holding setup.exe, a directory listing it and a second end record: Python's zipfile, Info-ZIP's
  // unzip and bsdtar all read that one
  const entry = Buffer.concat([localHeader('pad.GTL', Buffer.from('G04 x*\n')), Buffer.from('G04 x*\n')]);
  const dirRec = header(
    0x02014b50,
    { name: Buffer.from('pad.GTL'), crc: crc32(Buffer.from('G04 x*\n')), packed: 7, size: 7, offset: 0 },
    false,
  );
  const from = entry.length + dirRec.length + 22,
    evil = Buffer.concat([localHeader('setup.exe', Buffer.from('MZ!')), Buffer.from('MZ!')]);
  const evilDir = header(
    0x02014b50,
    { name: Buffer.from('setup.exe'), crc: crc32(Buffer.from('MZ!')), packed: 3, size: 3, offset: from },
    false,
  );
  const second = Buffer.concat([
    le(4, 0x06054b50),
    le(4, 0),
    le(2, 1),
    le(2, 1),
    le(4, evilDir.length),
    le(4, from + evil.length),
    le(2, 5),
  ]);
  const comment = Buffer.concat([evil, evilDir, second]);
  await refused(
    Buffer.concat([
      entry,
      dirRec,
      le(4, 0x06054b50),
      le(4, 0),
      le(2, 1),
      le(2, 1),
      le(4, dirRec.length),
      le(4, entry.length),
      le(2, comment.length),
      comment,
    ]),
    'second end record',
  );
  // the same bytes in the last entry's comment, ending in a zip64 locator (Python and bsdtar take the directory from it)
  await refused(
    handZip([
      {
        name: 'pad.GTL',
        data: 'G04*',
        central: { comment: Buffer.concat([le(4, 0x07064b50), le(4, 0), le(4, 0), le(4, 0), le(4, 1)]) },
      },
    ]),
    'zip64 locator in a comment',
  );
  await refused(
    handZip([
      {
        name: 'pad.GTL',
        data: 'G04*',
        central: { extra: Buffer.concat([le(2, 0x9999), le(2, 20), le(4, 0x07064b50), Buffer.alloc(16)]) },
      },
    ]),
    'zip64 locator in an extra field',
  );
  // and any comment at all
  await refused(handZip([{ name: 'pad.GTL', data: 'G04*' }], { comment: Buffer.from('hello') }), 'a zip comment');
});

test('a fab zip naming a file again in an extra field, or holding a link to another file, is refused', async () => {
  // Info-ZIP's Unicode name (0x7075): bsdtar unpacks pad.GTL as setup.exe, or as ../../climbed.GTL
  const unicodeName = (name) => {
    const n = Buffer.from(name),
      body = Buffer.concat([Buffer.from([1]), le(4, crc32(Buffer.from('pad.GTL'))), n]);
    return Buffer.concat([le(2, 0x7075), le(2, body.length), body]);
  };
  for (const name of ['setup.exe', '../../climbed.GTL']) {
    await refused(
      handZip([
        { name: 'pad.GTL', data: 'G04*', local: { extra: unicodeName(name) }, central: { extra: unicodeName(name) } },
      ]),
      `Unicode name ${name}`,
    );
    await refused(
      handZip([{ name: 'pad.GTL', data: 'G04*', central: { extra: unicodeName(name) } }]),
      `Unicode name ${name}, directory only`,
    );
  }
  // a Unix link (unzip and bsdtar both make pad.GTL a link to a file outside the folder)
  await refused(
    handZip([
      { name: 'pad.GTL', data: '../../../../somewhere', central: { made: 0x031e, attrs: (0o120777 << 16) >>> 0 } },
    ]),
    'a link',
  );
  // a broken extra field
  await refused(
    handZip([{ name: 'pad.GTL', data: 'G04*', central: { extra: Buffer.from([0x55, 0x54, 9, 0]) } }]),
    'broken extra field',
  );
  // a plain Unix file, with its timestamp extra, still opens
  const ok = handZip([
    {
      name: 'pad.GTL',
      data: 'G04*',
      central: {
        made: 0x031e,
        attrs: (0o100644 << 16) >>> 0,
        extra: Buffer.concat([le(2, 0x5455), le(2, 5), Buffer.from([1]), le(4, 0)]),
      },
    },
  ]);
  assert.equal((await roundTrip({ ...base, fab: [{ name: 'board-fab.zip', zip: b64(ok) }] })).fab[0].zip, b64(ok));
});

test('a fab zip whose names are not UTF-8, or differ byte for byte from their headers, is refused', async () => {
  await refused(handZip([{ name: '\xc0\xae\xc0\xae/x.GTL', data: 'G04*' }]), 'an over-long ".."');
  await refused(
    handZip([{ name: 'a\xff.GTL', data: 'G04*', local: { name: Buffer.from('a\xfe.GTL', 'latin1') } }]),
    'two names read as one',
  );
});
