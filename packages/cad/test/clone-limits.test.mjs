// cad clone on boards and models too big to read: a model file over 64 MB, in the board's folder or downloaded from
// its repository or KiCad's library, is noted by its path and skipped, and a board that big is refused, each with the
// limit named, rather than read into memory whole. So is what is no file at all (a folder, a link to a device, a pipe),
// and a model within 64 MB that unfolds into millions of triangles; and a model's name is printed with its control
// characters as codes, so that no two refused models read the same. (Hardening 10.23.) The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, write } from './helpers.mjs';
import { textOf } from '../lib/clone.mjs';
import { MESH_LIMITS } from '../lib/mesh.mjs';

const MB = 1024 * 1024;
const WRL =
  'Shape { geometry IndexedFaceSet { coordIndex [0,1,2,-1] coord Coordinate { point [0 0 0,0.2 0 0,0 0.2 0.1] } } }';
const pad = (n, x) => `(pad "${n}" smd rect (at ${x} 0) (size 0.6 0.5) (layers "F.Cu") (net ${n} "N${n}"))`;
const part = (ref, x, model) =>
  `(footprint "R" (layer "F.Cu") (at ${x} 5) (property "Reference" "${ref}") ${pad(1, -0.5)} ${pad(2, 0.5)} ` +
  `(model "${model}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;
const boardOf = (...parts) =>
  `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))\n${parts.join('\n')}\n` +
  `(gr_rect (start 0 0) (end 12 10) (layer "Edge.Cuts")))`;
// a file of `size` bytes that takes no room on the disc
const sparse = (file, size) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.closeSync(fs.openSync(file, 'w'));
  fs.truncateSync(file, size);
};

test("cad clone notes a model file over 64 MB by its path in the board's folder, and skips it", () => {
  assert.equal(MESH_LIMITS.download, 64 * MB);
  const { ws, cad, done } = workspace();
  try {
    fs.mkdirSync(path.join(ws, 'boards/lib'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'boards/lib/r.wrl'), WRL);
    // two files of one name, each one byte over the limit
    sparse(path.join(ws, 'boards/lib/a/big.wrl'), 64 * MB + 1);
    sparse(path.join(ws, 'boards/lib/b/big.wrl'), 64 * MB + 1);
    fs.writeFileSync(
      path.join(ws, 'boards/b.kicad_pcb'),
      `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
      ${part('R1', 2, '${KIPRJMOD}/lib/r.wrl')}
      ${part('R2', 4, '${KIPRJMOD}/lib/a/big.wrl')}
      ${part('R3', 6, '${KIPRJMOD}/lib/b/big.wrl')}
      (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`,
    );
    const out = cad('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, /3D models: 1 as meshes/, out);
    for (const p of ['lib/a/big.wrl', 'lib/b/big.wrl'])
      assert.ok(
        out.includes(`note: no 3D model for ${p}: its .wrl file is more than the 64 MB cad clone reads`),
        `${p} is named by its path, with the limit:\n${out}`,
      );
    // a board that big is refused, named
    sparse(path.join(ws, 'boards/huge.kicad_pcb'), 64 * MB + 1);
    cad.refused(
      /the board huge\.kicad_pcb is more than the 64 MB cad clone reads/,
      'clone',
      'boards/huge.kicad_pcb',
      'h',
    );
  } finally {
    done();
  }
});

test('a download is stopped once it passes the limit, or refused at once when the server gives its size', async () => {
  const body = (chunks) =>
    new ReadableStream({
      pull(c) {
        const next = chunks.shift();
        if (next) c.enqueue(new TextEncoder().encode(next));
        else c.close();
      },
    });
  assert.equal(await textOf(new Response(body(['ab', 'cd'])), 'its file', 4), 'abcd', 'up to the limit it reads');
  // the text is what the answer's own text() gives: a letter cut in two by the pieces it came in, and no mark at its start
  const pieces = () =>
    new ReadableStream({
      start(c) {
        for (const bytes of [
          [0xef, 0xbb, 0xbf, 0x28, 0xc3],
          [0xa9, 0x29],
        ])
          c.enqueue(new Uint8Array(bytes));
        c.close();
      },
    });
  assert.equal(await textOf(new Response(pieces()), 'its file'), '(é)');
  assert.equal(await new Response(pieces()).text(), '(é)');
  // no size given, and no end: stopped once past the limit, not read on (a stream that never ends would never return)
  let sent = 0;
  const endless = new ReadableStream({
    pull(c) {
      sent++;
      c.enqueue(new Uint8Array(1024));
    },
  });
  await assert.rejects(
    textOf(new Response(endless), 'its file', 4096),
    /its file is more than the .* MB cad clone reads/,
  );
  assert.ok(sent < 10, `the download stopped there (${sent} pieces sent)`);
  // the server says it is too big: refused before any is read
  const said = new Response(body(['ab']), { headers: { 'content-length': String(65 * MB) } });
  await assert.rejects(
    textOf(said, 'the board hw/b.kicad_pcb'),
    /the board hw\/b\.kicad_pcb is more than the 64 MB cad clone reads/,
  );
});

// The same from GitHub, with nothing asked of the network: cad is started with a fetch of the test's own, which answers
// for a repository o/r whose board hw/b.kicad_pcb names a small model, two too-large ones of one name (one that never
// ends and gives no size, one whose server says 65 MB), a too-large STEP file and a too-large one in KiCad's library.
test('cad clone of a GitHub board stops a model download at 64 MB and notes it by its path in the repository', () => {
  const { ws, cad, done } = workspace();
  try {
    const board = `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
      ${part('R1', 1, '${KIPRJMOD}/lib/r.wrl')}
      ${part('R2', 3, '${KIPRJMOD}/lib/a/big.wrl')}
      ${part('R3', 5, '${KIPRJMOD}/lib/b/big.wrl')}
      ${part('R4', 7, '${KIPRJMOD}/lib/c/big.step')}
      ${part('R5', 9, '${KICAD6_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_big.wrl')}
      (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`;
    write(
      ws,
      'fetch.mjs',
      `import fs from 'node:fs';
const MB = 1024 * 1024, RAW = 'https://raw.githubusercontent.com/o/r/abc1234/';
const said = { asked: [], sent: 0 };
process.on('exit', () => fs.writeFileSync(${JSON.stringify(path.join(ws, 'fetched.json'))}, JSON.stringify(said)));
const json = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
const sized = (mb) => new Response('x', { headers: { 'content-length': String(mb * MB) } });
// a megabyte at a time with no size given, and no end in sight (it stops at 96 MB, so a reader that never stops fails
// this test rather than filling the memory)
const endless = () =>
  new Response(new ReadableStream({ pull(c) { if (said.sent++ < 96) c.enqueue(new Uint8Array(MB)); else c.close(); } }));
const answers = {
  'https://api.github.com/repos/o/r/commits/main': () => json({ sha: 'abc1234' }),
  'https://api.github.com/repos/o/r/contents/hw?ref=abc1234': () => json([]),
  [RAW + 'hw/b.kicad_pcb']: () => new Response(${JSON.stringify(board)}),
  [RAW + 'hw/huge.kicad_pcb']: () => sized(65),
  [RAW + 'hw/lib/r.wrl']: () => new Response(${JSON.stringify(WRL)}),
  [RAW + 'hw/lib/a/big.wrl']: endless,
  [RAW + 'hw/lib/b/big.wrl']: () => sized(65),
  [RAW + 'hw/lib/c/big.step']: () => sized(65),
  'https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/6.0.11/Resistor_SMD.3dshapes/R_big.wrl': () => sized(65),
};
globalThis.fetch = async (url) => {
  said.asked.push(String(url));
  return answers[url]?.() ?? new Response('none', { status: 404 });
};
`,
    );
    const offline = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'fetch.mjs')).href], timeout: 120_000 });
    const out = offline('clone', 'https://github.com/o/r/blob/main/hw/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, /3D models: 1 as meshes/, out);
    for (const [p, ext] of [
      ['hw/lib/a/big.wrl', '.wrl'],
      ['hw/lib/b/big.wrl', '.wrl'],
      ['hw/lib/c/big.step', '.step'],
      ['${KICAD6_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_big.wrl', '.wrl'],
    ])
      assert.ok(
        out.includes(`note: no 3D model for ${p}: its ${ext} file is more than the 64 MB cad clone reads`),
        `${p} is named by its path, with the limit:\n${out}`,
      );
    const fetched = JSON.parse(fs.readFileSync(path.join(ws, 'fetched.json'), 'utf8'));
    // (the download that never ends was stopped just past the limit: 64 pieces of 1 MB fit, the next does not)
    assert.ok(
      fetched.sent >= 65 && fetched.sent < 70,
      `the endless download stopped at the limit (${fetched.sent} MB sent)`,
    );
    // a too-large file is noted, not passed over for another file of the model (its .step beside a too-large .wrl)
    assert.deepEqual(
      fetched.asked.filter((u) => /big\./.test(u) && !/\/(a|b)\/big\.wrl$|\/c\/big\.step$|R_big\.wrl$/.test(u)),
      [],
      "no other file was asked for in a too-large one's place",
    );
    const models = JSON.parse(fs.readFileSync(path.join(ws, 'rules/b.json'), 'utf8')).circuit.models;
    assert.deepEqual(Object.keys(models), ['${KIPRJMOD}/lib/r.wrl'], 'only the small model was kept');
    // a board that big is refused, named by its path in the repository
    offline.refused(
      /the board hw\/huge\.kicad_pcb is more than the 64 MB cad clone reads/,
      'clone',
      'https://github.com/o/r/blob/main/hw/huge.kicad_pcb',
      'h',
      '--licence',
      'MIT',
    );
    assert.ok(!fs.existsSync(path.join(ws, 'rules/h.json')), 'and nothing is written for it');
  } finally {
    done();
  }
});

// What a board's folder holds under a board's or a model's name need not be a file. A link to a device has no size to
// ask and no end (it was read until the memory was full), a pipe nobody writes to never opens (cad clone waited for
// ever), and a folder gave Node's own "EISDIR: illegal operation on a directory". Each is said as what it is.
test('cad clone reads only plain files: a folder, a device or a pipe as the board or a model is said, not read', () => {
  const { ws, cad, done } = workspace();
  const posix = process.platform !== 'win32'; // (Windows has no devices or pipes to make in a folder)
  try {
    fs.mkdirSync(path.join(ws, 'boards/lib/dir.wrl'), { recursive: true });
    fs.mkdirSync(path.join(ws, 'boards/dir.kicad_pcb'));
    fs.writeFileSync(path.join(ws, 'boards/lib/r.wrl'), WRL);
    if (posix) {
      fs.symlinkSync('/dev/zero', path.join(ws, 'boards/zero.kicad_pcb'));
      for (const f of ['boards/pipe.kicad_pcb', 'boards/lib/pipe.wrl']) execFileSync('mkfifo', [path.join(ws, f)]);
    }
    fs.writeFileSync(
      path.join(ws, 'boards/b.kicad_pcb'),
      boardOf(
        part('R1', 2, '${KIPRJMOD}/lib/r.wrl'),
        part('R2', 4, '${KIPRJMOD}/lib/dir.wrl'),
        posix ? part('R3', 6, '${KIPRJMOD}/lib/pipe.wrl') : '',
      ),
    );
    // (a run that waits on a pipe, or reads a device to its end, is stopped at the minute and so fails here)
    const soon = cad.with({ timeout: 60_000 });
    const out = soon('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, /3D models: 1 as meshes/, out);
    const why = "is not a file (it is a folder, a device or a pipe), so cad clone doesn't read it";
    for (const p of posix ? ['lib/dir.wrl', 'lib/pipe.wrl'] : ['lib/dir.wrl'])
      assert.ok(
        out.includes(`note: no 3D model for ${p}: its .wrl file ${why}`),
        `${p} is said as what it is:\n${out}`,
      );
    for (const b of posix ? ['dir', 'zero', 'pipe'] : ['dir']) {
      const said = soon.refused(`the board ${b}.kicad_pcb ${why}`, 'clone', `boards/${b}.kicad_pcb`, b);
      assert.doesNotMatch(said, /EISDIR|Invalid string length|\n\s+at /, "none of Node's own words, and no stack");
      assert.ok(!fs.existsSync(path.join(ws, `rules/${b}.json`)), 'and nothing is written for it');
    }
  } finally {
    done();
  }
});

// A model's name in a note is the board's own text. Two refused models whose names differ only in a character that
// doesn't print (a bell, a backspace) read the same, and an escape code in a name could wipe the note off the screen.
test("cad clone's notes show a model name's control characters as codes, so no two refused models read the same", () => {
  const { ws, cad, done } = workspace();
  try {
    const BS = String.fromCharCode(92), // a backslash, written twice in a KiCad file to mean one
      [BEL, BACK, ESC, RLO] = [7, 8, 0x1b, 0x202e].map((c) => String.fromCharCode(c));
    fs.mkdirSync(path.join(ws, 'boards/lib'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'boards/lib/r.wrl'), WRL);
    fs.writeFileSync(
      path.join(ws, 'boards/b.kicad_pcb'),
      boardOf(
        part('R1', 1, '${KIPRJMOD}/lib/r.wrl'),
        part('R2', 3, `\${KIPRJMOD}/../x${BEL}.wrl`),
        part('R3', 5, `\${KIPRJMOD}/../x${BACK}.wrl`),
        part('R4', 7, `\${KIPRJMOD}/../x${BS}${BS}u{7}.wrl`), // (a name that spells a code out is not taken for one)
        part('R5', 9, `\${OTHER}/a${ESC}[2K${RLO}b.wrl`),
        part('R6', 11, '${KIPRJMOD}/a\nb.wrl'),
      ),
    );
    const out = cad('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, /3D models: 1 as meshes/, out);
    const leaves = "its path leaves the board's folder, so cad clone doesn't follow it",
      unknown = "its path isn't one cad clone can follow";
    for (const note of [
      `../x${BS}u{7}.wrl: ${leaves}`,
      `../x${BS}u{8}.wrl: ${leaves}`,
      `../x${BS}u{5c}u{7}.wrl: ${leaves}`,
      `\${OTHER}/a${BS}u{1b}[2K${BS}u{202e}b.wrl: ${unknown}`,
      `\${KIPRJMOD}/a${BS}u{a}b.wrl: ${unknown}`,
    ])
      assert.equal(
        out.split('\n').filter((l) => l.includes(`note: no 3D model for ${note}`)).length,
        1,
        `${note}\n${out}`,
      );
    // (nothing of the names is printed as it came: no control character but the ends of the lines)
    assert.doesNotMatch(out, /[\p{Cf}\p{Zl}\p{Zp}]|(?![\n\r])\p{Cc}/u);
  } finally {
    done();
  }
});

// A model within the 64 MB that is read can still be made to unfold: one face of n corners is n - 2 triangles, at two
// characters of text and over a hundred bytes of memory each. 12 MB of it filled the memory ("JavaScript heap out of
// memory", a crash with nothing said of the model); now a model past 2 million triangles is left out, the limit said.
test('cad clone leaves out a model that unfolds into millions of triangles, with a note that says the limit', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.mkdirSync(path.join(ws, 'boards/lib'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'boards/lib/r.wrl'), WRL);
    // 4 MB: one face of 2,000,004 corners
    fs.writeFileSync(path.join(ws, 'boards/lib/fan.wrl'), WRL.replace('0,1,2,-1', `${'0,1,'.repeat(1_000_002)}-1`));
    fs.writeFileSync(
      path.join(ws, 'boards/b.kicad_pcb'),
      boardOf(part('R1', 2, '${KIPRJMOD}/lib/r.wrl'), part('R2', 4, '${KIPRJMOD}/lib/fan.wrl')),
    );
    // (in a quarter of the memory Node takes by default, so that a reader that unfolds it all fails here)
    const out = cad.with({ node: ['--max-old-space-size=512'], timeout: 120_000 })(
      'clone',
      'boards/b.kicad_pcb',
      'b',
      '--licence',
      'MIT',
    );
    assert.match(out, /3D models: 1 as meshes/, out);
    assert.ok(
      out.includes(
        'note: no 3D model for lib/fan.wrl: the VRML model has more than 2,000,000 triangles in one face, the most @rulecad/pcb reads',
      ),
      out,
    );
    assert.deepEqual(fs.readdirSync(path.join(ws, 'models/source')), ['r.json'], 'only the small model was kept');
  } finally {
    done();
  }
});
