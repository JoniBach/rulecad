// Where a design file belongs (issue #792). The sandbox lets a design import only the files of its own project, and it
// used to take that project as the folder two above the design's .js file. A design file put directly in
// projects/<name>/ (no objects/ folder), named by its path or as projects/<name>/<design>, so got the whole projects/
// folder as its project and imported any other project's files: cad check and cad preview ran it with status 0. Now
// one function (workspace.mjs designProject) works out a design file's project for locate(), the build and the
// sandbox, and a design file that is not <project>/objects/<name>.js, with <project> directly in the workspace's
// projects folder, is refused before it runs, saying where a design file belongs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspace, object, write, remove } from './helpers.mjs';
import { designPlace } from '../lib/design-place.mjs';
import { memoryHost } from '../lib/host.mjs';

const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
const JSON_OF = (name) => ({ name, title: name, version: '0.1.0', variables: vars });
// A design that imports a file `up` folders above its own and makes a block as much taller as that file's text is long
const READER = (up) => `import jscad from '@jscad/modeling'
import { secret } from '${'../'.repeat(up)}home/objects/private.js'
export function main (v) {
  console.error('GOT ' + secret)
  const h = v.w + secret.length
  return jscad.primitives.cuboid({ size: [v.w, v.w, h], center: [0, 0, h / 2] })
}
`;
const PLAIN = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }
`;

// A workspace with a project "home" holding a private file, and the design "d" directly in projects/b/ (no objects/
// folder), with cad's trust list and cache key kept in a folder of the test's own, never in ~/.config/rulecad
function setUp() {
  const w = workspace({});
  const beside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-place-')));
  const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(beside, 'cache-key'), CAD_NO_CACHE: undefined } });
  write(w.ws, 'projects/home/project.json', { name: 'home', objects: [] });
  write(w.ws, 'projects/home/objects/private.js', "export const secret = 'HOME-PRIVATE'\n");
  write(w.ws, 'projects/b/d.json', JSON_OF('d'));
  write(w.ws, 'projects/b/d.js', READER(1));
  return {
    ...w,
    cad,
    at: (...p) => path.join(w.ws, ...p),
    done: () => {
      w.done();
      remove(beside);
    },
  };
}

// A path as this platform writes it (cad reads a design named by a path only with the platform's own separator, so on
// Windows a path written with / is a <project>/<object> name instead)
// (cad why reads its own <project>/<object>.<variable> form, never a path, on Windows)
const WIN = process.platform === 'win32';
const here = (ref) => ref.split('/').join(path.sep);

// A run refused before the design ran: not a status of 0, nothing the design printed, nothing it made, and a message
// that says where a design file belongs
function refused(cad, cmd, ref, ...args) {
  args = [cmd, ...(ref === undefined ? [] : [here(ref)]), ...args];
  const r = cad.run(...args);
  assert.notEqual(r.status, 0, `cad ${args.join(' ')} is refused:\n${r.out}`);
  assert.doesNotMatch(r.out, /GOT |HOME-PRIVATE/, `the design never ran (cad ${args.join(' ')} said ${r.out})`);
  assert.doesNotMatch(r.out, /22 mm/, `nothing it read reached a size (cad ${args.join(' ')} said ${r.out})`);
  assert.match(r.out, /a design file belongs in its project's objects folder/, `cad ${args.join(' ')}: ${r.out}`);
  return r;
}

test('design place: a design file directly in projects/<name>/ is refused before it runs, by path and as projects/b/d', () => {
  const w = setUp();
  try {
    for (const ref of ['projects/b/d.js', 'projects/b/d', 'projects/b/d.json'])
      for (const cmd of ['check', 'export', 'preview', 'values']) refused(w.cad, cmd, ref);
    if (!WIN) refused(w.cad, 'why', 'projects/b/d.w');
    const r = refused(w.cad, 'check', 'projects/b/d.js', '--json');
    assert.equal(r.json?.error?.code, 'design.place', r.out);
    assert.equal(r.json.error.file.split(path.sep).join('/'), 'projects/b/d.js', r.out);
    assert.match(r.json.error.message, /projects\/<project>\/objects\/<name>\.js/, r.out);
    assert.ok(!fs.existsSync(w.at('exports')), 'nothing was exported');
  } finally {
    w.done();
  }
});

test('design place: a build kept from before (the same design run elsewhere, as an earlier cad ran this one) is not used', () => {
  const w = setUp();
  try {
    // the same code and numbers in a project of their own, with the file it imports beside it, built and kept as the
    // workspace's own trusted design: a build of the same key, as an earlier cad would have kept for projects/b/d.js
    object(w.ws, 't/d', { variables: vars }, READER(1));
    write(w.ws, 'projects/t/home/objects/private.js', "export const secret = 'HOME-PRIVATE'\n");
    assert.match(w.cad.with({ env: { CAD_TRUST: '1' } })('check', 't/d'), /10 × 10 × 22 mm/);
    for (const ref of ['projects/b/d.js', 'projects/b/d'])
      for (const cmd of ['check', 'export', 'preview', 'values']) refused(w.cad, cmd, ref);
    if (!WIN) refused(w.cad, 'why', 'projects/b/d.w');
  } finally {
    w.done();
  }
});

test('design place: the same design in the usual place behaves as before, and a design there may be named by its path', () => {
  const w = setUp();
  try {
    object(w.ws, 'c/d', { variables: vars }, READER(2));
    const r = w.cad.run('check', 'c/d', '--json');
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.out, /GOT /);
    assert.match(r.out, /it is outside the project/, r.out);
    object(w.ws, 'c/good', { variables: vars }, PLAIN);
    for (const ref of [
      'c/good',
      'projects/c/objects/good.js',
      'projects/c/objects/good',
      './projects/c/objects/good.json',
    ])
      assert.match(w.cad('check', ref === 'c/good' ? ref : here(ref)), /10 × 10 × 10 mm/, ref);
    // (a full path with a drive letter is not read as a path on Windows: cad reads the colon as a variant's)
    if (process.platform !== 'win32')
      assert.match(w.cad('check', w.at('projects', 'c', 'objects', 'good.js')), /10 × 10 × 10 mm/, 'by its full path');
    assert.match(w.cad('values', here('projects/c/objects/good.js')), /^w\s+10 mm/m);
    if (!WIN) assert.match(w.cad('why', 'projects/c/objects/good.w'), /w = 10 mm/);
  } finally {
    w.done();
  }
});

test('design place: a design file anywhere else in the workspace is refused, trusted or not', () => {
  const w = setUp();
  try {
    const put = (rel, up) => {
      write(w.ws, `${rel}.json`, JSON_OF(path.basename(rel)));
      write(w.ws, `${rel}.js`, READER(up));
    };
    put('projects/b/objects/sub/d', 3); // a folder deeper than objects/
    put('projects/b/objects/objects/d', 3); // an objects folder in an objects folder
    put('projects/a/projects/x/objects/d', 4); // a project inside a project
    put('projects/a/objects/x/objects/d', 4);
    put('d', 0); // the top of the workspace
    put('objects/d', 1);
    put('elsewhere/x/objects/d', 2); // a projects folder by another name
    for (const ref of [
      'projects/b/objects/sub/d.js',
      'projects/b/objects/objects/d.js',
      'projects/a/projects/x/objects/d.js',
      'projects/a/objects/x/objects/d.js',
      './d.js',
      'objects/d.js',
      'elsewhere/x/objects/d.js',
    ])
      refused(w.cad, 'check', ref);
    // a workspace that trusts its designs runs them in the tool's own process, and is held to the same places
    for (const ref of ['projects/b/objects/sub/d.js', './d.js', 'projects/b/d.js'])
      refused(w.cad.with({ env: { CAD_TRUST: '1' } }), 'check', ref);
  } finally {
    w.done();
  }
});

test(
  'design place: a design file in another workspace, named from this one, is refused',
  { skip: WIN && 'a drive letter is read as a variant' },
  () => {
    const w = setUp(),
      other = setUp();
    try {
      object(other.ws, 'c/good', { variables: vars }, PLAIN);
      refused(w.cad, 'check', other.at('projects', 'c', 'objects', 'good.js'));
      assert.match(other.cad('check', 'c/good'), /10 × 10 × 10 mm/, 'it runs in its own workspace');
    } finally {
      w.done();
      other.done();
    }
  },
);

test('design place: designPlace reads <projects>/<project>/objects/<name>.js only, Windows paths as well', () => {
  const posix = (f, folder = '/ws/projects') => designPlace(f, (p) => p === folder, path.posix);
  assert.deepEqual(posix('/ws/projects/b/objects/d.js'), { project: 'b', name: 'd', dir: '/ws/projects/b' });
  assert.deepEqual(posix('/ws/projects/b/objects/../objects/d.js'), { project: 'b', name: 'd', dir: '/ws/projects/b' });
  for (const f of [
    '/ws/projects/b/d.js',
    '/ws/projects/d.js',
    '/ws/d.js',
    '/ws/projects/b/objects/sub/d.js',
    '/ws/projects/a/projects/b/objects/d.js',
    '/ws/projects/b/objects/d.mjs',
    '/ws/projects/b/objects/.js',
    '/ws/projects/b/Objects/d.js',
    '/ws/projects/b/objects\\d.js', // (on POSIX a backslash is a letter of the name)
    '/ws/projects/../projects2/b/objects/d.js',
  ])
    assert.equal(posix(f), null, f);
  const win = (f) => designPlace(f, (p) => p === 'C:\\ws\\projects', path.win32);
  assert.deepEqual(win('C:\\ws\\projects\\b\\objects\\d.js'), { project: 'b', name: 'd', dir: 'C:\\ws\\projects\\b' });
  assert.deepEqual(win('C:/ws/projects/b/objects/d.js'), { project: 'b', name: 'd', dir: 'C:\\ws\\projects\\b' });
  for (const f of [
    'C:\\ws\\projects\\b\\d.js',
    'C:/ws/projects/b/d.js',
    'C:\\ws\\projects\\b\\objects\\sub\\d.js',
    'D:\\ws\\projects\\b\\objects\\d.js',
  ])
    assert.equal(win(f), null, f);
});

test('design place: a workspace held in memory copies and runs only a design in its place, never one directly in projects/<name>/', async () => {
  const root = path.resolve('/rulecad-memory-place');
  const h = memoryHost(
    {
      'projects/home/objects/private.js': "export const secret = 'HOME-PRIVATE'\n",
      'projects/b/d.json': JSON.stringify(JSON_OF('d')),
      'projects/b/d.js': READER(1),
    },
    { root },
  );
  await assert.rejects(h.runDesign({ d: { js: path.join(root, 'projects', 'b', 'd.js') } }), (e) => {
    assert.equal(e.code, 'design.place');
    assert.match(e.message, /a design file belongs in its project's objects folder/);
    return true;
  });
});
