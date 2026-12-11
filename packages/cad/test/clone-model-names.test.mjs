// cad clone names each 3D model's file in the workspace after the model's own file name, as the board gives it, and a
// board can come from anyone: so the name, and the folder of a model from KiCad's library, are made plain (letters,
// digits, ., - and _, as lib/names.mjs says) before they are joined into a path. A backslash is a folder break on
// Windows, so a model path such as ${KIPRJMOD}/x/y/a\..\..\..\projects\home\objects\box.wrl, which stays inside the
// board's folder, once wrote models/source/a\..\..\..\projects\home\objects\box.json there: a design of the workspace
// overwritten with model data. Each model now lands in models/<folder>/<name>.json and nowhere else, on every system.
// (Hardening 10.61.) The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, write } from './helpers.mjs';
import { plainFileName, MAX_FILE_NAME } from '../lib/names.mjs';

const WRL =
  'Shape { geometry IndexedFaceSet { coordIndex [0,1,2,-1] coord Coordinate { point [0 0 0,0.2 0 0,0 0.2 0.1] } } }';
const pad = (n, x) => `(pad "${n}" smd rect (at ${x} 0) (size 0.6 0.5) (layers "F.Cu") (net ${n} "N${n}"))`;
const part = (ref, x, model) =>
  `(footprint "R" (layer "F.Cu") (at ${x} 5) (property "Reference" "${ref}") ${pad(1, -0.5)} ${pad(2, 0.5)} ` +
  `(model "${model.replace(/\\/g, '\\\\')}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;
const boardOf = (models) =>
  `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))\n` +
  `${models.map((m, i) => part(`R${i + 1}`, i, m)).join('\n')}\n(gr_rect (start 0 0) (end 40 10) (layer "Edge.Cuts")))`;

const WIN = process.platform === 'win32';
// A plain name, as a file or folder of models/ must have: one that climbs nowhere and that Windows can hold
const DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
const plain = (s) => /^[a-z0-9][a-z0-9._-]*$/i.test(s) && !s.endsWith('.') && !DEVICE.test(s.split('.')[0]);

// Every file under dir, as paths relative to it with /, each with its text (not node_modules, or what a link leads to)
function files(dir, at = '') {
  const out = {};
  for (const e of fs.readdirSync(path.join(dir, at), { withFileTypes: true })) {
    const rel = at ? `${at}/${e.name}` : e.name;
    if (e.name === 'node_modules' || e.isSymbolicLink()) continue;
    if (e.isDirectory()) Object.assign(out, files(dir, rel));
    else if (e.isFile()) out[rel] = fs.readFileSync(path.join(dir, rel), 'utf8');
  }
  return out;
}

// What a clone wrote: each model a mesh at models/<folder>/<name>.json with both names plain, none two to one file, and
// no file of the workspace but rules/<name>.json and those meshes changed
function assertOnlyItsOwnFiles(ws, before, name) {
  const after = files(ws),
    models = JSON.parse(after[`rules/${name}.json`]).circuit.models,
    meshes = Object.values(models)
      .map((m) => m.mesh)
      .filter(Boolean);
  for (const m of meshes) {
    const parts = m.split('/');
    assert.ok(
      (parts.length === 3 && parts[1] === 'source') || (parts.length === 4 && parts[1] === 'kicad'),
      `${m} is models/source/<name>.json or models/kicad/<folder>/<name>.json`,
    );
    assert.equal(parts[0], 'models');
    for (const p of parts.slice(2)) assert.ok(plain(p), `"${p}" in ${m} is a plain name`);
    assert.ok(m in after, `${m} was written where the rule set says`);
  }
  assert.equal(new Set(meshes.map((m) => m.toLowerCase())).size, meshes.length, 'no two models share a file');
  const changed = Object.keys(after).filter((f) => after[f] !== before[f] && f !== `rules/${name}.json`);
  assert.deepEqual(changed.sort(), [...meshes].sort(), 'nothing but the rule set and its meshes was written');
  return models;
}

test('plainFileName makes any text one plain name that Windows can hold too', () => {
  for (const [text, want] of [
    ['R_0603_1608Metric', 'R_0603_1608Metric'],
    ['Resistor_SMD.3dshapes', 'Resistor_SMD.3dshapes'],
    ['a\\..\\..\\..\\projects\\home\\objects\\box', 'a_.._.._.._projects_home_objects_box'],
    ['a/b', 'a_b'],
    ['C:x', 'C_x'],
    ['a:stream', 'a_stream'],
    ['x*?"<>|y', 'x_y'],
    ['two words', 'two_words'],
    ['Résistance', 'R_sistance'],
    ['.hidden', 'hidden'],
    ['..', 'fb'],
    ['.', 'fb'],
    ['', 'fb'],
    ['$%^', 'fb'],
    ['end.', 'end'],
    ['end. . ', 'end._._'],
    ['end...', 'end'],
    ['CON', 'CON_'],
    ['nul', 'nul_'],
    ['Com1', 'Com1_'],
    ['LPT9', 'LPT9_'],
    ['con.foo', 'con_.foo'],
    ['CONSOLE', 'CONSOLE'],
    ['COM10', 'COM10'],
    ['COM¹', 'COM_'],
  ])
    assert.equal(plainFileName(text, 'fb'), want, JSON.stringify(text));
  const long = plainFileName('L'.repeat(300), 'fb');
  assert.equal(long.length, MAX_FILE_NAME);
  assert.equal(
    plainFileName(`${'L'.repeat(MAX_FILE_NAME - 1)}.x`, 'fb'),
    'L'.repeat(MAX_FILE_NAME - 1),
    'no dot left at the end',
  );
  for (const t of ['a\\..\\b', '..', 'CON', 'x. ', `${'y'.repeat(400)}`, '\u0000‮'])
    assert.ok(plain(plainFileName(t, 'fb')), JSON.stringify(t));
});

test("cad clone writes a board's own models only to models/source/<plain name>.json, a backslash climb included", () => {
  const { ws, cad, done } = workspace();
  try {
    // A design of the workspace that a backslash climb in a model's name reached on Windows
    write(ws, 'projects/home/objects/box.json', '{"keep": true}\n');
    const climb = 'x/y/a\\..\\..\\..\\projects\\home\\objects\\box.wrl';
    // On Windows the board's folder holds boards/projects/home/objects/box.wrl (where the climb leads, inside the
    // folder); elsewhere a backslash is part of a name, so the file has that name, in boards/x/y/
    if (WIN) write(ws, 'boards/projects/home/objects/box.wrl', WRL);
    else write(ws, `boards/${climb}`, WRL);
    const models = ['${KIPRJMOD}/' + climb, '${KIPRJMOD}/lib/.hidden.wrl', '${KIPRJMOD}/lib/t..wrl'];
    write(ws, 'boards/lib/.hidden.wrl', WRL);
    write(ws, 'boards/lib/t..wrl', WRL);
    // two models of one name, in two folders, and one that differs only in case (one file on Windows and macOS)
    for (const f of ['lib/r.wrl', 'lib2/r.wrl', 'lib3/R.wrl']) {
      write(ws, `boards/${f}`, WRL);
      models.push(`\${KIPRJMOD}/${f}`);
    }
    // a name too long for a path on Windows
    write(ws, `boards/lib/${'L'.repeat(200)}.wrl`, WRL);
    models.push(`\${KIPRJMOD}/lib/${'L'.repeat(200)}.wrl`);
    if (!WIN) {
      // names Windows can't hold, made on this system by a board that is cloned on Windows later
      for (const f of ['CON.wrl', 'nul.x.wrl', 'a:b*c?.wrl', 'sp ace .wrl', 'dots...wrl']) {
        write(ws, `boards/lib/${f}`, WRL);
        models.push(`\${KIPRJMOD}/lib/${f}`);
      }
    }
    write(ws, 'boards/b.kicad_pcb', boardOf(models));
    const before = files(ws);
    const out = cad('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, new RegExp(`3D models: ${models.length} as meshes`), out);
    const got = assertOnlyItsOwnFiles(ws, before, 'b');
    assert.deepEqual(Object.keys(got).sort(), [...models].sort(), 'every model was kept');
    assert.equal(fs.readFileSync(path.join(ws, 'projects/home/objects/box.json'), 'utf8'), '{"keep": true}\n');
    // (a backslash is a folder break as a slash is: the name is the last part, after either)
    assert.equal(got['${KIPRJMOD}/' + climb].mesh, 'models/source/box.json');
    assert.equal(got['${KIPRJMOD}/lib/.hidden.wrl'].mesh, 'models/source/hidden.json');
    // the first of a name keeps it; the next are told apart
    assert.equal(got['${KIPRJMOD}/lib/r.wrl'].mesh, 'models/source/r.json');
    assert.equal(got['${KIPRJMOD}/lib2/r.wrl'].mesh, 'models/source/r-2.json');
    assert.equal(got['${KIPRJMOD}/lib3/R.wrl'].mesh, 'models/source/R-3.json');
    if (!WIN) assert.equal(got['${KIPRJMOD}/lib/CON.wrl'].mesh, 'models/source/CON_.json');
  } finally {
    done();
  }
});

// From GitHub, with nothing asked of the network (a fetch of the test's own, as in clone-limits.test.mjs): models from
// KiCad's library whose folder part is .., is missing, or holds a backslash, and one of the board's own with a
// backslash climb after its last /
test("cad clone writes KiCad's library models only to models/kicad/<plain folder>/<plain name>.json", () => {
  const { ws, cad, done } = workspace();
  try {
    const models = [
      '${KICAD6_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603_1608Metric.wrl',
      '${KICAD6_3DMODEL_DIR}/Resistor_SMD.3dshapes/../up.wrl',
      '${KICAD6_3DMODEL_DIR}/top.wrl',
      '${KICAD6_3DMODEL_DIR}/Lib.3dshapes\\..\\back.wrl',
      '${KICAD6_3DMODEL_DIR}/CON/nul.wrl',
      '${KIPRJMOD}/x/y/a\\..\\..\\b.wrl',
    ];
    write(
      ws,
      'fetch.mjs',
      `const json = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
const board = ${JSON.stringify(boardOf(models))};
globalThis.fetch = async (url) => {
  url = String(url);
  if (url === 'https://api.github.com/repos/o/r/commits/main') return json({ sha: 'abc1234' });
  if (url === 'https://api.github.com/repos/o/r/contents/hw?ref=abc1234') return json([]);
  if (url === 'https://raw.githubusercontent.com/o/r/abc1234/hw/b.kicad_pcb') return new Response(board);
  if (url.endsWith('.wrl')) return new Response(${JSON.stringify(WRL)});
  return new Response('none', { status: 404 });
};
`,
    );
    const before = files(ws);
    const offline = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'fetch.mjs')).href], timeout: 120_000 });
    const out = offline('clone', 'https://github.com/o/r/blob/main/hw/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, new RegExp(`3D models: ${models.length} as meshes`), out);
    const got = assertOnlyItsOwnFiles(ws, before, 'b');
    const mesh = (m) => got[m].mesh;
    assert.equal(mesh(models[0]), 'models/kicad/Resistor_SMD.3dshapes/R_0603_1608Metric.json');
    // (.. as the folder part, and no folder part at all: a folder of their own, not models/ itself)
    assert.equal(mesh(models[1]), 'models/kicad/other/up.json');
    assert.equal(mesh(models[2]), 'models/kicad/other/top.json');
    assert.equal(mesh(models[3]), 'models/kicad/other/back.json');
    assert.equal(mesh(models[4]), 'models/kicad/CON_/nul_.json');
    assert.equal(mesh(models[5]), 'models/source/b.json');
  } finally {
    done();
  }
});

// The attack round: a second board whose model has the name of one already in models/ (from an earlier clone of
// another board), or a file of the user's own there, once wrote over it, so the first rule set drew the second board's
// model. Each keeps its file; a clone of the same board again still uses its own.
test("cad clone never writes over another board's model, or a file of the user's own, in models/", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'boards/lib/box.wrl', WRL);
    write(ws, 'boards/b.kicad_pcb', boardOf(['${KIPRJMOD}/lib/box.wrl']));
    cad('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    const first = fs.readFileSync(path.join(ws, 'models/source/box.json'), 'utf8');
    write(ws, 'models/source/mine.json', '{"keep": true}\n');
    write(ws, 'other/lib/box.wrl', WRL.replace('0.2 0 0', '9 9 9'));
    write(ws, 'other/lib/Mine.wrl', WRL);
    write(ws, 'other/c.kicad_pcb', boardOf(['${KIPRJMOD}/lib/box.wrl', '${KIPRJMOD}/lib/Mine.wrl']));
    const before = files(ws);
    cad('clone', 'other/c.kicad_pcb', 'c', '--licence', 'MIT');
    const got = assertOnlyItsOwnFiles(ws, before, 'c');
    assert.equal(fs.readFileSync(path.join(ws, 'models/source/box.json'), 'utf8'), first);
    assert.equal(fs.readFileSync(path.join(ws, 'models/source/mine.json'), 'utf8'), '{"keep": true}\n');
    assert.equal(got['${KIPRJMOD}/lib/box.wrl'].mesh, 'models/source/box-2.json');
    assert.match(got['${KIPRJMOD}/lib/Mine.wrl'].mesh, /^models\/source\/Mine-2\.json$|^models\/source\/Mine\.json$/);
    if (process.platform !== 'linux') assert.equal(got['${KIPRJMOD}/lib/Mine.wrl'].mesh, 'models/source/Mine-2.json');
    // the first board cloned again keeps its own file
    cad('clone', 'boards/b.kicad_pcb', 'b2', '--licence', 'MIT');
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(ws, 'rules/b2.json'), 'utf8')).circuit.models['${KIPRJMOD}/lib/box.wrl']
        .mesh,
      'models/source/box.json',
    );
  } finally {
    done();
  }
});
