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
// realpathSync gives it back as it was typed (realpathSync.native still says where it really is), on every system. A
// link below it is followed as ever, as one below a short name is. `shortName`: node's flags for that, for a test that
// adds flags of its own. (Only cad's own process is so made, not the sandbox's, where the link is a link and is
// refused: so a test that reads a design under it has cad build the design first as it is, `built`, and the build kept
// from that is what is read. A design run in the sandbox of a workspace reached by a short name is Windows' to show.)
function setUp(values = box) {
  const w = workspace({}),
    beside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-spelt-'))),
    short = path.join(beside, 'RULECA~1');
  fs.symlinkSync(w.ws, short, 'junction');
  object(w.ws, 'home/box', values, BOX);
  const patch = `import fs from 'node:fs';
const short = ${JSON.stringify(short)}, sep = ${JSON.stringify(path.sep)}, was = fs.realpathSync;
const under = (top, f) => f === top || f.startsWith(top + sep);
fs.realpathSync = Object.assign(
  (f, ...more) => {
    const real = was(f, ...more), top = was(short);
    return under(short, String(f)) && under(top, String(real)) ? short + String(real).slice(top.length) : real;
  },
  { native: was.native },
);`;
  const cad = w.cad.with({ env: { CAD_WORKSPACE: short } }),
    shortName = ['--import', `data:text/javascript,${encodeURIComponent(patch)}`];
  return {
    ws: w.ws,
    short,
    cad,
    shortName,
    asShortName: cad.with({ node: shortName }),
    done: () => {
      fs.unlinkSync(short);
      w.done();
      remove(beside);
    },
  };
}
const width = (cad, ref) => cad.json('values', ref, 'w', '--json').values.find((v) => v.name === 'w').value;
const built = (s) => (assert.equal(width(s.cad, 'home/box'), 20), s);

test('design place: a design named by its full path is in the workspace, whichever name of its folder each was given', () => {
  const s = built(setUp());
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

// The workspace's folder is found on a design's path by the numbers the disc gives a folder (its device and file
// number). A second name of the workspace's folder lets in the workspace's own designs and nothing else: not a folder
// the disc numbers like it. `numbers`: node's flags that make cad's Node read the two workspaces' folders, by any name
// of theirs, with the numbers `as` gives (s: the stat as it is, big: whether it was asked for in full, as a bigint)
const numbers = (folders, as) => [
  '--import',
  `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs';
const was = fs.statSync, full = (f) => was(f, { bigint: true }), ids = ${JSON.stringify(folders)}.map((f) => full(f).ino);
const as = ${as};
fs.statSync = (f, options, ...more) => {
  const s = was(f, options, ...more);
  if (s && ids.includes(full(f).ino)) as(s, typeof s.ino === 'bigint');
  return s;
};`)}`,
];
const DISCS = {
  // Windows numbers a file with 64 bits, and Node's plain number holds 53 of them: two folders whose numbers differ in
  // their last digits read as one number, and only a stat asked for in full (bigint) tells them apart
  'whose file numbers are too long for a plain number': `(s, big) => { s.ino = big ? (1n << 62n) + s.ino : 2 ** 62; }`,
  // a copy of a whole disc keeps the numbers of its folders, and some network shares number two folders alike: only
  // the full name the system gives a folder tells the two apart
  'that numbers the two folders alike': `(s, big) => { s.ino = big ? 7n : 7; }`,
};
for (const [disc, as] of Object.entries(DISCS))
  test(`design place: on a disc ${disc}, a design of another workspace is refused and the workspace's own is found`, () => {
    const s = built(setUp()),
      away = setUp({ ...box, variables: { ...box.variables, w: { ...box.variables.w, value: 33 } } });
    try {
      const cad = s.cad.with({ node: [...s.shortName, ...numbers([s.ws, away.ws], as)] });
      // (the other workspace's design has this one's project and name: let in, it would be read as this workspace's)
      for (const top of [away.ws, away.short]) {
        const r = cad.run('values', path.join(top, 'projects', 'home', 'objects', 'box.json'), 'w', '--json');
        assert.equal(r.status, 1, r.out);
        assert.equal(r.json.error.code, 'design.place', r.out);
        assert.match(r.json.error.message, /is outside this workspace/, top);
      }
      for (const top of [s.ws, s.short])
        assert.equal(width(cad, path.join(top, 'projects', 'home', 'objects', 'box.json')), 20, top);
    } finally {
      s.done();
      away.done();
    }
  });

test('design place: on a disc that numbers no files, the workspace is known by its names alone', () => {
  const s = built(setUp()),
    away = setUp();
  try {
    const cad = s.cad.with({
      node: [...s.shortName, ...numbers([s.ws, away.ws], `(s, big) => { s.ino = big ? 0n : 0; }`)],
    });
    // (0 for every folder is no number at all: the folder is not looked for by it, so only the name cad was given the
    // workspace by, and the one realpathSync gives it, are the workspace's)
    for (const top of [s.ws, away.ws, away.short]) {
      const r = cad.run('values', path.join(top, 'projects', 'home', 'objects', 'box.json'), 'w', '--json');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.json.error.code, 'design.place', r.out);
      assert.match(r.json.error.message, /is outside this workspace/, top);
    }
    assert.equal(width(cad, path.join(s.short, 'projects', 'home', 'objects', 'box.json')), 20);
  } finally {
    s.done();
    away.done();
  }
});

test('design place: a second name of the workspace lets in no design that its first name refuses', () => {
  const s = setUp(),
    away = setUp(),
    twin = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-twin-')));
  try {
    // a project that is a link to another workspace's project; a workspace inside this one; and, elsewhere, a second
    // name (a hard link) of each of the design's two files, in folders named as a workspace's are
    fs.symlinkSync(path.join(away.ws, 'projects', 'home'), path.join(s.ws, 'projects', 'lent'), 'junction');
    write(s.ws, 'inner/package.json', JSON.stringify({ type: 'module' }));
    write(s.ws, 'inner/cad.config.json', '{}');
    object(path.join(s.ws, 'inner'), 'home/box', box, BOX);
    fs.mkdirSync(path.join(twin, 'projects', 'home', 'objects'), { recursive: true });
    for (const ext of ['js', 'json'])
      fs.linkSync(
        path.join(s.ws, 'projects', 'home', 'objects', `box.${ext}`),
        path.join(twin, 'projects', 'home', 'objects', `box.${ext}`),
      );
    const refused = (cad, file, code, said) => {
      const r = cad.run('values', file, 'w', '--json');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.json.error.code, code, r.out);
      assert.match(r.json.error.message, said, file);
    };
    for (const cad of [s.cad, s.asShortName]) {
      for (const top of [fs.realpathSync.native(s.ws), s.short]) {
        refused(
          cad,
          path.join(top, 'projects', 'lent', 'objects', 'box.json'),
          'workspace.outside',
          /^projects[\\/]lent is a link to /,
        );
        refused(
          cad,
          path.join(top, 'inner', 'projects', 'home', 'objects', 'box.json'),
          'design.place',
          /^inner\/projects\/home\/objects\/box\.js is not in a project's objects folder/,
        );
      }
      refused(
        cad,
        path.join(twin, 'projects', 'home', 'objects', 'box.json'),
        'design.place',
        /is outside this workspace/,
      );
    }
    fs.unlinkSync(path.join(s.ws, 'projects', 'lent'));
  } finally {
    s.done();
    away.done();
    remove(twin);
  }
});
