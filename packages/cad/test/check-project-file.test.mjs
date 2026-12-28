// cad check reads the whole of a project's own file, project.json, against its schema, as cad set does (issue #999): it
// read the filaments alone, so a misspelt "materal" or "printr" was passed over, every part was judged for the default
// plastic or printer, and the check said the files match. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, BOX } from './helpers.mjs';
import { schema, validate } from '../lib/schema.mjs';

const mm = (value, rule) => ({ value, unit: 'mm', rule });
const variables = { w: mm(20, 'Width'), d: mm(20, 'Depth'), h: mm(10, 'Height') };
const GOOD = { name: 'home', title: 'Home', material: 'PETG', objects: ['block'], filaments: { base: { slot: 1 } } };

// A project with a block and an assembly of it. `check` gives the failing findings of one of them, the project's file
// first written as given
function home() {
  const w = workspace();
  object(w.ws, 'home/block', { variables }, BOX);
  write(w.ws, 'projects/home/assemblies/box.json', { title: 'Box', items: [{ id: 'block', object: 'block' }] });
  const set = (project) => write(w.ws, 'projects/home/project.json', project),
    check = (ref) => w.cad.findings('check', ref, '--json').filter((x) => x.level === 'fail');
  return { ...w, set, check };
}
const faults = (list) => list.map((x) => [x.code, x.refs?.path]);

test('cad check fails a misspelt key of project.json for an object and an assembly, naming the file, the key and the one meant', () => {
  const { cad, set, check, done } = home();
  try {
    const { material, ...rest } = GOOD;
    for (const [project, key, meant] of [
      [{ ...rest, materal: material }, 'materal', /did you mean "material"/],
      [{ ...GOOD, printr: 'ender3' }, 'printr', /did you mean "printer"/],
    ]) {
      set(project);
      for (const ref of ['home/block', 'home/box']) {
        const found = check(ref);
        assert.deepEqual(faults(found), [['schema', key]], ref);
        // (the file's path as the system writes it, with \ on Windows)
        const file = path.join('projects', 'home', 'project.json');
        assert.ok(found[0].text.startsWith(`${file}: `), found[0].text);
        assert.match(found[0].text, meant);
        assert.equal(found[0].refs.file, file);
      }
      // cad set refuses the same file for the same key: the two commands agree
      const r = cad.run('set', 'home', 'title=Box', '--json');
      assert.deepEqual([r.json.error.code, r.json.error.path], ['schema', key]);
    }
    set(GOOD);
    for (const ref of ['home/block', 'home/box']) assert.deepEqual(check(ref), [], 'a good file still passes');
  } finally {
    done();
  }
});

test("cad check fails every other fault of project.json too, and says where a key of the person's own can go", () => {
  const { set, check, done } = home();
  try {
    set({ ...GOOD, title: 7, objects: 'block', version: 'banana', filaments: { base: { slot: 99 } } });
    const paths = ['title', 'objects', 'version', 'filaments.base.slot'];
    assert.deepEqual(new Set(faults(check('home/block')).map(([, p]) => p)), new Set(paths));
    // a key like none of the project's: kept on purpose, perhaps, so the finding says what to do with it
    set({ ...GOOD, shelf: 'B4' });
    const [found, ...more] = check('home/block');
    assert.deepEqual([found.refs.path, more], ['shelf', []]);
    assert.match(found.text, /"description" or in a file of your own/);
    // one near a key of the project's gets the same, after the one that may be meant: "note" is a field of an object
    for (const [key, meant] of [
      ['note', 'name'],
      ['materal', 'material'],
    ]) {
      set({ ...GOOD, [key]: 'Shelf B4' });
      const [near, ...others] = check('home/block');
      assert.deepEqual([near.refs.path, others], [key, []]);
      assert.ok(near.text.includes(`did you mean "${meant}"?`), near.text);
      assert.match(near.text, /"description" or in a file of your own/, key);
    }
    set({ ...GOOD, description: 'On shelf B4' });
    assert.deepEqual(check('home/block'), []);
    set([]);
    assert.deepEqual(faults(check('home/block')), [['schema', '(top)']], 'a list is no project');
  } finally {
    done();
  }
});

test("a release's check reads the project.json it was made with, not the one there now", () => {
  const { ws, set, check, done } = home();
  const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
  try {
    git('init', '-q', '-b', 'main');
    for (const [k, v] of [
      ['user.email', 'test@example.com'],
      ['user.name', 'Test'],
      ['commit.gpgsign', 'false'],
      ['tag.gpgsign', 'false'],
    ])
      git('config', k, v);
    write(ws, '.gitignore', 'node_modules\n.cache\nexports\n.preview\n.versions\n');
    const release = (version, project) => {
      set(project);
      const file = path.join(ws, 'projects/home/objects/block.json');
      write(ws, 'projects/home/objects/block.json', { ...JSON.parse(fs.readFileSync(file, 'utf8')), version });
      git('add', '-A');
      git('commit', '-q', '-m', version);
      git('tag', '-a', `home/block@${version}`, '-m', version);
    };
    release('0.1.0', GOOD);
    release('0.1.1', { ...GOOD, materal: 'PLA' }); // (as an older cad would have released it)
    assert.deepEqual(faults(check('home/block')), [['schema', 'materal']]);
    assert.deepEqual(faults(check('home/block@0.1.0')), []);
    set(GOOD);
    assert.deepEqual(faults(check('home/block')), []);
    assert.deepEqual(faults(check('home/block@0.1.1')), [['schema', 'materal']]);
  } finally {
    done();
  }
});

test("every project.json the kit ships, in the examples, the templates and the machines, matches the project's schema", () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url)),
    listed = execFileSync('git', ['ls-files', 'examples', 'packages'], { cwd: root, encoding: 'utf8' }),
    files = listed.split('\n').filter((f) => /(^|\/)projects\/[^/]+\/project\.json$/.test(f));
  assert.ok(files.length >= 17, `the kit's projects: ${files.length}`);
  for (const f of files)
    assert.deepEqual(validate(JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')), schema('project')), [], f);
});
