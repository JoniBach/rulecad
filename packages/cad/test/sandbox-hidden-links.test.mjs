// Links the sandbox's look through a project did not see (issue #762, attack round 3). Before a design runs in the
// sandbox, and before a build kept from before is used, its project is looked through for a link to a file it may not
// read. Two kinds of link got past that look: one in a folder that can be passed through but not listed (mode 0111),
// which the look took as holding nothing, so the tool handed the design another project's file through it (its .json,
// a layout); and a hard link, a second name in the project for another project's file, which no look counted as a
// link at all. Now a folder of the project that can't be listed stops the design, as does a file of the project with
// a second name, each named, with what to do.
//
// A folder's mode is not kept on Windows, and no one is kept out of a folder from root: those tests are skipped there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspace, object, write, remove } from './helpers.mjs';

const WINDOWS = process.platform === 'win32';
const NO_MODES = WINDOWS || process.getuid?.() === 0;
const NO_MODES_WHY = 'a folder that can be passed through but not listed is not made here (Windows, or root)';
const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };

// A design that imports ./private.js and prints what it holds
const ENTRY = `import jscad from '@jscad/modeling'
import { secret } from './private.js'
export function main (v) {
  console.error('GOT ' + secret)
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] })
}
`;
// A design that prints the figures the tool hands it
const SHOW = `import jscad from '@jscad/modeling'
export function main (v) {
  console.error('GOT pin=' + v.pin + ' layouts=' + JSON.stringify(v.layouts || null))
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] })
}
`;
const PRIVATE = (what) => `export const secret = '${what}'\n`;

// A workspace with a project "home" holding a private file, a design's .json with a figure of its own (pin) and a
// layout, with cad's trust list and cache key kept beside it, never in ~/.config/rulecad
function setUp() {
  const w = workspace();
  const beside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-beside-')));
  const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(beside, 'cache-key'), CAD_NO_CACHE: undefined } });
  object(w.ws, 'home/entry', { variables: vars }, ENTRY);
  write(w.ws, 'projects/home/objects/private.js', PRIVATE('HOME-PRIVATE'));
  write(w.ws, 'projects/home/objects/lock.json', {
    name: 'lock',
    title: 'lock',
    version: '0.1.0',
    variables: { ...vars, pin: { value: 4711, rule: 'HOME-SECRET-PIN' } },
  });
  write(w.ws, 'projects/home/layouts/mine.json', { name: 'mine', note: 'HOME-LAYOUT-SECRET', rows: [[{ k: 'A' }]] });
  const hidden = [];
  return {
    ...w,
    cad,
    at: (...p) => path.join(w.ws, ...p),
    // a folder that can be passed through but not listed, put back as it was at the end
    hide: (d) => {
      fs.chmodSync(d, 0o111);
      hidden.push(d);
    },
    show: (d) => fs.chmodSync(d, 0o755),
    done: () => {
      for (const d of hidden) fs.chmodSync(d, 0o755);
      w.done();
      remove(beside);
    },
  };
}

// A run refused before the design ran: workspace.outside, naming the file or folder (by its path in the workspace), saying what to do, and nothing
// of what the design would have printed
function stopped(w, ref, named, what, command = 'check') {
  const r = w.cad.run(command, ref, '--json');
  assert.equal(r.status, 1, `refused:\n${r.out}`);
  assert.doesNotMatch(r.out, /GOT |4711|HOME-LAYOUT-SECRET|HOME-PRIVATE/, `the design never ran (it said ${r.out})`);
  assert.equal(r.json?.error?.code, 'workspace.outside', r.out);
  assert.equal(
    fs.realpathSync(path.resolve(w.ws, r.json.error.file)),
    fs.realpathSync(named),
    `it names ${named} (it said ${r.out})`,
  );
  assert.match(r.json.error.message, /isn't run/, r.out);
  assert.match(r.json.error.message, what, `it says what to do (it said ${r.out})`);
  return r.json.error.message;
}

test("hidden links: a project folder that can't be listed stops the design, so a link in it hands nothing over", (t) => {
  if (NO_MODES) return t.skip(NO_MODES_WHY);
  const w = setUp();
  try {
    // project b: its design's .json a link to home's lock.json (pin 4711)
    object(w.ws, 'b/d', { variables: {} }, SHOW);
    fs.rmSync(w.at('projects/b/objects/d.json'));
    fs.symlinkSync('../../home/objects/lock.json', w.at('projects/b/objects/d.json'));
    // its objects folder, then the project folder, passable but not listable (before, the design ran with pin 4711)
    w.hide(w.at('projects/b/objects'));
    stopped(w, 'b/d', w.at('projects/b/objects'), /listed/);
    stopped(w, 'b/d', w.at('projects/b/objects'), /listed/, 'export');
    w.show(w.at('projects/b/objects'));
    w.hide(w.at('projects/b'));
    stopped(w, 'b/d', w.at('projects/b'), /listed/);
    // a layout: project c's layouts/k.json a link to home's layout, layouts/ not listable
    object(
      w.ws,
      'c/d',
      {
        variables: {
          ...vars,
          pin: { value: 1, rule: 'own' },
          keys: { type: 'layout', value: 'k', rule: 'the layout' },
        },
      },
      SHOW,
    );
    fs.mkdirSync(w.at('projects/c/layouts'));
    fs.symlinkSync('../../home/layouts/mine.json', w.at('projects/c/layouts/k.json'));
    w.hide(w.at('projects/c/layouts'));
    stopped(w, 'c/d', w.at('projects/c/layouts'), /listed/);
    // a folder of the project that can't be listed, with no link in it, stops it too (nothing can be said of it)
    w.show(w.at('projects/c/layouts'));
    fs.rmSync(w.at('projects/c/layouts/k.json'));
    write(w.ws, 'projects/c/layouts/k.json', { name: 'k', rows: [[{ k: 'B' }]] });
    fs.mkdirSync(w.at('projects/c/notes'));
    w.hide(w.at('projects/c/notes'));
    stopped(w, 'c/d', w.at('projects/c/notes'), /listed/);
    // and once it can be listed, the design runs with its own figures
    w.show(w.at('projects/c/notes'));
    const r = w.cad.run('check', 'c/d');
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /GOT pin=1 /, r.out);
  } finally {
    w.done();
  }
});

test("hidden links: a folder that can't be listed stops a build kept from before as well", (t) => {
  if (NO_MODES) return t.skip(NO_MODES_WHY);
  const w = setUp();
  try {
    // a copy of home, built and kept; then a link to the whole of home put in a folder that can't be listed
    fs.cpSync(w.at('projects/home'), w.at('projects/g'), { recursive: true });
    assert.match(w.cad('check', 'g/entry'), /10 × 10 × 10 mm/);
    fs.mkdirSync(w.at('projects/g/hid'));
    fs.symlinkSync('../../home', w.at('projects/g/hid/home'), 'dir');
    w.hide(w.at('projects/g/hid'));
    stopped(w, 'g/entry', w.at('projects/g/hid'), /listed/);
  } finally {
    w.done();
  }
});

test('hidden links: a hard link in the project to another project’s file stops the design', () => {
  const w = setUp();
  try {
    // project a: the design imports ./private.js, a second name for home's own file (before, it printed home's text)
    object(w.ws, 'a/d', { variables: vars }, ENTRY);
    fs.linkSync(w.at('projects/home/objects/private.js'), w.at('projects/a/objects/private.js'));
    stopped(w, 'a/d', w.at('projects/a/objects/private.js'), /second name|hard link/);
    // the design's .json a hard link to home's lock.json
    object(w.ws, 'b/d', { variables: {} }, SHOW);
    fs.rmSync(w.at('projects/b/objects/d.json'));
    fs.linkSync(w.at('projects/home/objects/lock.json'), w.at('projects/b/objects/d.json'));
    stopped(w, 'b/d', w.at('projects/b/objects/d.json'), /second name|hard link/);
    // after a kept build: a plain copy of home's file, built and kept, then swapped for a hard link to home's own
    object(w.ws, 'k/d', { variables: vars }, ENTRY);
    write(w.ws, 'projects/k/objects/private.js', PRIVATE('HOME-PRIVATE'));
    assert.match(w.cad('check', 'k/d'), /10 × 10 × 10 mm/);
    fs.rmSync(w.at('projects/k/objects/private.js'));
    fs.linkSync(w.at('projects/home/objects/private.js'), w.at('projects/k/objects/private.js'));
    stopped(w, 'k/d', w.at('projects/k/objects/private.js'), /second name|hard link/);
    // and a plain copy runs again
    fs.rmSync(w.at('projects/k/objects/private.js'));
    write(w.ws, 'projects/k/objects/private.js', PRIVATE('K-OWN'));
    assert.match(w.cad('check', 'k/d'), /10 × 10 × 10 mm/);
  } finally {
    w.done();
  }
});
