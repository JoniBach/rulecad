// A workspace's folder can have two spellings: a link to it, or on Windows the short name Windows keeps for a folder
// (C:\Users\RUNNER~1 for C:\Users\runneradmin). A design named by its file's full path is in the workspace whichever
// of the two each was named by (issue #541). It was refused as outside the workspace where Node's realpathSync leaves a
// spelling as it was typed, as it does a short name. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspace, object, write, remove, BOX } from './helpers.mjs';

const box = {
  variables: {
    w: { value: 20, unit: 'mm', rule: 'Width', tweak: { min: 10, max: 40 } },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    h: { value: 10, unit: 'mm', rule: 'Height' },
  },
  variants: { wide: { w: 30 } },
};

// A workspace reached through a second name, `short`, a link to its folder: cad is told of the workspace by that name.
// `asShortName`: cad's Node is made to treat that link as Windows' Node treats a short name, no link at all, so that
// realpathSync gives it back as it was typed (realpathSync.native still says where it really is), on every system
function setUp() {
  const w = workspace({}),
    beside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-spelt-'))),
    short = path.join(beside, 'RULECA~1');
  fs.symlinkSync(w.ws, short, 'junction');
  object(w.ws, 'home/box', box, BOX);
  const patch = `import fs from 'node:fs';
const short = ${JSON.stringify(short)}, sep = ${JSON.stringify(path.sep)}, was = fs.realpathSync;
fs.realpathSync = Object.assign(
  (f, ...more) => (String(f) === short || String(f).startsWith(short + sep) ? (fs.statSync(f), String(f)) : was(f, ...more)),
  { native: was.native },
);`;
  const cad = w.cad.with({ env: { CAD_WORKSPACE: short } });
  return {
    ws: w.ws,
    short,
    cad,
    asShortName: cad.with({ node: ['--import', `data:text/javascript,${encodeURIComponent(patch)}`] }),
    done: () => {
      fs.unlinkSync(short);
      w.done();
      remove(beside);
    },
  };
}
const width = (cad, ref) => cad.json('values', ref, 'w', '--json').values.find((v) => v.name === 'w').value;

test('design place: a design named by its full path is in the workspace, whichever name of its folder each was given', () => {
  const s = setUp();
  try {
    for (const cad of [s.cad, s.asShortName])
      for (const top of [s.ws, fs.realpathSync.native(s.ws), s.short]) {
        const file = path.join(top, 'projects', 'home', 'objects', 'box.json');
        assert.equal(width(cad, file), 20, file);
        assert.equal(width(cad, `${file}:wide`), 30, file);
      }
  } finally {
    s.done();
  }
});

test('design place: a design out of its place is said by its place in the workspace, whichever name it was given', () => {
  const s = setUp();
  try {
    for (const ext of ['json', 'js'])
      write(
        s.ws,
        `projects/home/box.${ext}`,
        fs.readFileSync(path.join(s.ws, `projects/home/objects/box.${ext}`), 'utf8'),
      );
    // (a second link to the workspace, neither the name cad was given nor the real one)
    const other = `${s.short}-other`;
    fs.symlinkSync(s.ws, other, 'junction');
    for (const cad of [s.cad, s.asShortName])
      for (const top of [fs.realpathSync.native(s.ws), s.short, other]) {
        const r = cad.run('values', path.join(top, 'projects', 'home', 'box.json'), '--json');
        assert.equal(r.status, 1, r.out);
        assert.equal(r.json.error.code, 'design.place', r.out);
        assert.match(r.json.error.message, /^projects\/home\/box\.js is not in a project's objects folder/, top);
      }
    fs.unlinkSync(other);
  } finally {
    s.done();
  }
});

test('design place: a design of another workspace is still refused by its full path, whichever name was given', () => {
  const s = setUp(),
    away = setUp();
  try {
    for (const cad of [s.cad, s.asShortName])
      for (const top of [away.ws, fs.realpathSync.native(away.ws), away.short]) {
        const r = cad.run('values', path.join(top, 'projects', 'home', 'objects', 'box.json'), '--json');
        assert.equal(r.status, 1, r.out);
        assert.equal(r.json.error.code, 'design.place', r.out);
        assert.match(r.json.error.message, /is outside this workspace/, top);
      }
  } finally {
    s.done();
    away.done();
  }
});
