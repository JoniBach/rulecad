// cad kit, cad beams and cad beams --jigs never remove or write through a link in exports/ (issue #706): a kit's folder
// is removed whole before it is written again, and an assembly's sheets and jigs (and the frame's pictures beside them)
// by the start of their names, so a project's folder in exports/ that led outside the workspace had them remove files
// there of the same names. Each is now refused, naming the link. Apart from output-writes.test.mjs, which holds the
// rest, because a frame takes a minute or two to check and lay out. On Windows a folder's link is a junction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspace, remove } from './helpers.mjs';

const WINDOWS = process.platform === 'win32';
// A link to a folder: a junction on Windows (no extra rights needed), a symbolic link elsewhere
const folderLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(to, at, WINDOWS ? 'junction' : 'dir');
};

// The workspace, and a folder outside it
function setUp() {
  const w = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  const out = (...p) => path.join(elsewhere, ...p);
  return {
    ...w,
    out,
    at: (...p) => path.join(fs.realpathSync(w.ws), ...p), // (as cad names it: the workspace's real path)
    // what is outside, every file in it with its text
    outside: () =>
      Object.fromEntries(
        fs
          .readdirSync(elsewhere, { recursive: true })
          .map(String)
          .filter((f) => fs.statSync(out(f)).isFile())
          .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(out(f), 'utf8')])
          .sort(),
      ),
    done: () => {
      w.done();
      remove(elsewhere);
    },
  };
}

// The refusal: names the link, says it was not written through and what to do
const refusal = (name) => {
  const n = name.split('/').join('[\\\\/]').replaceAll('.', '\\.');
  return new RegExp(
    `${n} is a link \\(or not a plain folder or file of this workspace's own[^]*did not write or remove anything through it[^]*remove ${n}`,
  );
};

// A generated box 200 x 200 x 200 in 2020, as build.test.mjs has it: it checks clean, so its kit is written
function box(ws) {
  const at = (f) => path.join(ws, 'projects/frame', f);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
  fs.writeFileSync(
    at('assemblies/box.json'),
    JSON.stringify({
      title: 'box',
      kind: 'fit',
      frame: { kind: 'box', inside: [200, 200, 200], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' },
      loads: [
        { mass: 2, at: 'x3.top@50%' },
        { mass: 2, at: 'x4.top@50%' },
      ],
    }),
  );
}

test("(d) a frame's sheets, jigs, frame pictures and kit: nothing removed or written through a linked folder", () => {
  const { ws, cad, at, out, outside, done } = setUp();
  try {
    box(ws);
    // what an earlier run would have left, had exports/frame been the user's: in the folder outside, by the same names
    const theirs = {
      'box-kit/README.md': 'their own kit',
      'box.beam-A.svg': 'their own sheet',
      'box.beam-old.svg': 'their own old sheet',
      'box.frame-sag.svg': 'their own picture',
      'box.frame-mode.svg': 'their own picture',
      'box.jigs.3mf': 'their own plate',
      'box.jigs-2.3mf': 'their own plate',
    };
    for (const [f, text] of Object.entries(theirs)) {
      fs.mkdirSync(path.dirname(out(f)), { recursive: true });
      fs.writeFileSync(out(f), text);
    }
    folderLink(out(), at('exports', 'frame'));
    cad.refused(refusal('exports/frame'), 'beams', 'frame/box');
    cad.refused(refusal('exports/frame'), 'beams', 'frame/box', '--jigs');
    cad.refused(refusal('exports/frame'), 'kit', 'frame/box');
    assert.deepEqual(outside(), theirs, 'nothing outside removed or written');
    // the kit's own folder a link, in a plain exports/frame
    fs.unlinkSync(at('exports', 'frame'));
    folderLink(out('box-kit'), at('exports', 'frame', 'box-kit'));
    cad.refused(refusal('exports/frame/box-kit'), 'kit', 'frame/box');
    assert.deepEqual(outside(), theirs, 'nothing outside removed or written');
    // and with nothing linked, the kit is written as before, and written again over itself
    fs.unlinkSync(at('exports', 'frame', 'box-kit'));
    fs.mkdirSync(at('exports', 'frame', 'box-kit'));
    fs.writeFileSync(at('exports', 'frame', 'box-kit', 'stale.txt'), 'from an earlier kit');
    const k = JSON.parse(cad('kit', 'frame/box', '--json'));
    assert.ok(k.files.includes('README.md') && k.files.includes('sheets/beam-A.svg'), k.files.join(', '));
    assert.equal(fs.existsSync(at('exports', 'frame', 'box-kit', 'stale.txt')), false, 'nothing stale left in it');
    assert.deepEqual(outside(), theirs, 'nothing outside removed or written');
  } finally {
    done();
  }
});
