// A design file, or a folder on its way, that is a link to a file outside its own project (issue #762). The sandbox
// reads, of the workspace, only the design's own project. It used to take that project from where the design's file
// really is: a design file that was a link into another project ran with that project readable, a link to a file in
// projects/ made the whole workspace readable, and a link to a file at the top of the workspace made the folder that
// holds the workspace readable. Hardening 10.59 (#745) took the project from the path the design is named by; this
// file holds the rest: a project folder that is itself a link to another project is stopped the same way, every such
// refusal names the link and says to copy the design in, and a design linked in from its own project still runs, with
// the files it imports found beside the real file (for its kept build, a release's record and the raw-number check)
// and no raw error when one of them can't be read.
//
// On Windows a folder's link is made as a junction (no extra rights needed; Node's lstat reports it as a link), and a
// test that needs a link to a file is skipped where the system won't make one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, remove } from './helpers.mjs';
import { rawNumbers, rawFindings, rawTexts } from '../lib/raw-numbers.mjs';

const WINDOWS = process.platform === 'win32';
const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
// A link to a folder: a junction on Windows, a symbolic link elsewhere (a junction takes an absolute target)
const folderLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(WINDOWS ? path.resolve(path.dirname(at), to) : to, at, WINDOWS ? 'junction' : 'dir');
};
// A link to a file, or false where the system won't make one (Windows without the rights)
const fileLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  try {
    fs.symlinkSync(to, at, 'file');
    return true;
  } catch (e) {
    if (WINDOWS && e.code === 'EPERM') return false;
    throw e;
  }
};
const NO_FILE_LINKS = 'this system makes no links to files without extra rights';

// A design that imports ./private.js and prints what it holds
const ENTRY = `import jscad from '@jscad/modeling'
import { secret } from './private.js'
export function main (v) {
  console.error('GOT ' + secret)
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] })
}
`;
const PRIVATE = (what) => `export const secret = '${what}'\n`;
// The design's .json alone (its .js is the link)
const objectJson = (ws, ref) => {
  const [project, name] = ref.split('/');
  write(ws, `projects/${project}/project.json`, { name: project, objects: [name] });
  write(ws, `projects/${project}/objects/${name}.json`, { name, title: name, version: '0.1.0', variables: vars });
};

// A workspace with a project "home" whose design reads a private file, in a folder of its own (so that a file can be
// put beside the workspace), with cad's trust list and cache key kept in that folder, never in ~/.config/rulecad
function setUp() {
  const w = workspace();
  const beside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-beside-')));
  const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(beside, 'cache-key'), CAD_NO_CACHE: undefined } });
  object(w.ws, 'home/entry', { variables: vars }, ENTRY);
  write(w.ws, 'projects/home/objects/private.js', PRIVATE('HOME-PRIVATE'));
  return {
    ...w,
    cad,
    beside,
    at: (...p) => path.join(w.ws, ...p),
    done: () => {
      w.done();
      remove(beside);
    },
  };
}

// A run refused before the design ran: workspace.outside, naming the link, saying to copy the design in, and nothing of
// what the design would have printed
function stopped(cad, ref, link) {
  const r = cad.run('check', ref, '--json');
  assert.equal(r.status, 1, `refused:\n${r.out}`);
  assert.doesNotMatch(r.out, /GOT /, `the design never ran (it said ${r.out})`);
  assert.equal(r.json?.error?.code, 'workspace.outside', r.out);
  assert.equal(r.json.error.file.split(path.sep).join('/'), link, `it names the link (it said ${r.out})`);
  assert.match(r.json.error.message, /isn't run/, r.out);
  assert.match(r.json.error.message, /[Cc]opy the (design|project|file)/, `it says what to do (it said ${r.out})`);
  return r.json.error.message;
}

test('linked design: a design file that is a link to a design in another project is stopped before it runs', (t) => {
  const w = setUp();
  try {
    objectJson(w.ws, 'second/tray');
    if (!fileLink('../../home/objects/entry.js', w.at('projects/second/objects/tray.js'))) return t.skip(NO_FILE_LINKS);
    const said = stopped(w.cad, 'second/tray', 'projects/second/objects/tray.js');
    assert.doesNotMatch(said, /HOME-PRIVATE/);
    // a link to that link is stopped the same way, by its own name
    objectJson(w.ws, 'third/tray');
    fileLink('../../second/objects/tray.js', w.at('projects/third/objects/tray.js'));
    stopped(w.cad, 'third/tray', 'projects/third/objects/tray.js');
    // and the design it leads to still runs in its own project
    assert.match(w.cad('check', 'home/entry'), /10 × 10 × 10 mm/);
  } finally {
    w.done();
  }
});

test("linked design: a project's objects folder, or the project folder itself, that is a link into another project is stopped", () => {
  const w = setUp();
  try {
    // objects/ a link to the other project's objects/
    write(w.ws, 'projects/second/project.json', { name: 'second', objects: ['entry'] });
    folderLink('../home/objects', w.at('projects/second/objects'));
    stopped(w.cad, 'second/entry', 'projects/second/objects');
    // the project folder a link to the other project (it ran, and read home's files, before)
    folderLink('home', w.at('projects/third'));
    stopped(w.cad, 'third/entry', 'projects/third');
    // and the same with the other project's own links in it: a project that is a link to one that is a link
    folderLink('third', w.at('projects/fourth'));
    stopped(w.cad, 'fourth/entry', 'projects/fourth');
  } finally {
    w.done();
  }
});

test('linked design: a build kept from before the link was put in is not used: the design is stopped all the same', () => {
  const w = setUp();
  try {
    // a copy of home, word for word, built and kept; then the copy is swapped for a link to home, whose files read the
    // same, so the kept build would match (as one kept by an earlier cad would, made through the link)
    fs.cpSync(w.at('projects/home'), w.at('projects/third'), { recursive: true });
    assert.match(w.cad('check', 'third/entry'), /10 × 10 × 10 mm/);
    remove(w.at('projects/third'));
    folderLink('home', w.at('projects/third'));
    stopped(w.cad, 'third/entry', 'projects/third');
    // and a design file swapped for a link into another project the same way
    fs.cpSync(w.at('projects/home'), w.at('projects/fifth'), { recursive: true });
    assert.match(w.cad('check', 'fifth/entry'), /10 × 10 × 10 mm/);
    fs.rmSync(w.at('projects/fifth/objects/entry.js'));
    if (fileLink('../../home/objects/entry.js', w.at('projects/fifth/objects/entry.js')))
      stopped(w.cad, 'fifth/entry', 'projects/fifth/objects/entry.js');
  } finally {
    w.done();
  }
});

test('linked design: a link elsewhere in the project, put in after a kept build, is stopped all the same', () => {
  const w = setUp();
  try {
    // project a: home's design word for word, with a plain copy of home's private.js beside it, a folder that is a
    // plain copy of home and a data file that is a plain copy of home's .json; built and kept. Then each is swapped for
    // a link to home's own (the bytes read the same, so the kept build matches): the run's refusal of a link out of
    // the project is given before the kept build is used, as it is when the design runs
    fs.cpSync(w.at('projects/home'), w.at('projects/a'), { recursive: true });
    fs.cpSync(w.at('projects/home'), w.at('projects/a/notes/copy'), { recursive: true });
    fs.cpSync(w.at('projects/home/objects/entry.json'), w.at('projects/a/data/x.json'));
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
    remove(w.at('projects/a/notes/copy'));
    folderLink('../../home', w.at('projects/a/notes/copy'));
    stopped(w.cad, 'a/entry', 'projects/a/notes/copy');
    remove(w.at('projects/a/notes'));
    // (kept again, as it was)
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
    fs.rmSync(w.at('projects/a/data/x.json'));
    if (!fileLink('../../home/objects/entry.json', w.at('projects/a/data/x.json'))) return;
    stopped(w.cad, 'a/entry', 'projects/a/data/x.json');
    const ex = w.cad.run('export', 'a/entry', '--json');
    assert.equal(ex.status, 1, `export is stopped too:\n${ex.out}`);
    assert.equal(ex.json?.error?.code, 'workspace.outside', ex.out);
    fs.rmSync(w.at('projects/a/data/x.json'));
    fs.cpSync(w.at('projects/home/objects/entry.json'), w.at('projects/a/data/x.json'));
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
    fs.rmSync(w.at('projects/a/objects/private.js'));
    fileLink('../../home/objects/private.js', w.at('projects/a/objects/private.js'));
    stopped(w.cad, 'a/entry', 'projects/a/objects/private.js');
    // a link that stays in the project still runs, from the kept build or not
    fs.rmSync(w.at('projects/a/objects/private.js'));
    write(w.ws, 'projects/a/lib/private.js', PRIVATE('HOME-PRIVATE'));
    fileLink('../lib/private.js', w.at('projects/a/objects/private.js'));
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
  } finally {
    w.done();
  }
});

test('linked design: a build kept by a trusted run is not used by a sandboxed one once the project holds a link out', () => {
  const w = setUp();
  try {
    object(w.ws, 'a/entry', { variables: vars }, ENTRY);
    write(w.ws, 'projects/a/objects/private.js', PRIVATE('A-OWN'));
    // kept by a run outside the sandbox (its kept build carries no digest of the project), then used by a sandboxed one
    assert.match(w.cad.with({ env: { CAD_TRUST: '1' } })('check', 'a/entry'), /10 × 10 × 10 mm/);
    assert.match(w.cad('check', 'a/entry'), /10 × 10 × 10 mm/);
    // a link to the whole of another project: refused, though the kept build does not say what the project held
    folderLink('../../home', w.at('projects/a/data/home'));
    stopped(w.cad, 'a/entry', 'projects/a/data/home');
  } finally {
    w.done();
  }
});

test('linked design: a design file that is a link to a file in projects/ or at the top of the workspace is stopped', (t) => {
  const w = setUp();
  try {
    // projects/x.js reads a file of projects/; ws/x.js reads a file beside the workspace
    write(w.ws, 'projects/x.js', ENTRY);
    write(w.ws, 'projects/private.js', PRIVATE('PROJECTS-LEVEL'));
    const besideName = `outside-${path.basename(w.ws)}.js`;
    fs.writeFileSync(path.join(path.dirname(w.ws), besideName), PRIVATE('BESIDE-THE-WORKSPACE'));
    try {
      write(w.ws, 'x.js', ENTRY.replace('./private.js', `../${besideName}`));
      objectJson(w.ws, 'second/tray');
      if (!fileLink('../../x.js', w.at('projects/second/objects/tray.js'))) return t.skip(NO_FILE_LINKS);
      assert.doesNotMatch(stopped(w.cad, 'second/tray', 'projects/second/objects/tray.js'), /PROJECTS-LEVEL/);
      objectJson(w.ws, 'third/tray');
      fileLink('../../../x.js', w.at('projects/third/objects/tray.js'));
      assert.doesNotMatch(stopped(w.cad, 'third/tray', 'projects/third/objects/tray.js'), /BESIDE-THE-WORKSPACE/);
    } finally {
      fs.rmSync(path.join(path.dirname(w.ws), besideName), { force: true });
    }
  } finally {
    w.done();
  }
});

test('linked design: a design linked in from its own project runs, its imports read beside the real file', (t) => {
  const w = setUp();
  try {
    // objects/tray.js is a link to objects/sub/real.js, which imports ./helper.js (objects/sub/helper.js, with a raw
    // number) and builds a path at run time to ./more.js; objects/helper.js, beside the link, is no file it imports
    object(w.ws, 'same/tray', { variables: vars }, '');
    fs.rmSync(w.at('projects/same/objects/tray.js'));
    write(
      w.ws,
      'projects/same/objects/sub/real.js',
      `import jscad from '@jscad/modeling'
import { k } from './helper.js'
export async function main (v) {
  const { m } = await import('./' + ['mo', 're'].join('') + '.js')
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w * k * m], center: [0, 0, (v.w * k * m) / 2] })
}
`,
    );
    write(w.ws, 'projects/same/objects/sub/helper.js', 'export const k = 1 + 0.5 * 2\n');
    write(w.ws, 'projects/same/objects/sub/more.js', 'export const m = 1\n');
    write(w.ws, 'projects/same/objects/helper.js', 'export const k = 7 * 3\n');
    if (!fileLink('sub/real.js', w.at('projects/same/objects/tray.js'))) return t.skip(NO_FILE_LINKS);
    const findings = w.cad.findings('check', 'same/tray', '--json');
    const lint = findings.filter((f) => f.code === 'lint.numbers');
    assert.deepEqual(
      lint.map((f) => [f.level, f.refs.file]),
      [['fail', 'projects/same/objects/sub/helper.js']],
      `the raw number is reported against the file the design imports, and only that (it said ${JSON.stringify(lint)})`,
    );
    assert.doesNotMatch(JSON.stringify(findings), /ENOENT|projects\/same\/objects\/helper\.js/);
    // with the number named, it passes
    write(w.ws, 'projects/same/objects/sub/helper.js', 'export const k = 1\n');
    const ok = w.cad.findings('check', 'same/tray', '--json').filter((f) => f.code === 'lint.numbers');
    assert.equal(ok.length, 1);
    assert.equal(ok[0].level, 'pass');
    assert.deepEqual(ok[0].refs.imports, ['projects/same/objects/sub/helper.js', 'projects/same/objects/sub/more.js']);
  } finally {
    w.done();
  }
});

test("linked design: a project's objects folder that is a link inside the project still runs", () => {
  const w = setUp();
  try {
    object(w.ws, 'same/tray', { variables: vars }, ENTRY);
    write(w.ws, 'projects/same/objects/private.js', PRIVATE('SAME-PROJECT'));
    fs.renameSync(w.at('projects/same/objects'), w.at('projects/same/lib'));
    folderLink('lib', w.at('projects/same/objects'));
    const r = w.cad.run('check', 'same/tray');
    assert.equal(r.status, 0, r.out);
    const out = r.out;
    assert.match(out, /GOT SAME-PROJECT/);
    assert.match(out, /10 × 10 × 10 mm/);
  } finally {
    w.done();
  }
});

test('linked design: a link out of the workspace is still refused', (t) => {
  const w = setUp();
  try {
    const far = path.join(w.beside, 'far');
    fs.mkdirSync(path.join(far, 'objects'), { recursive: true });
    fs.writeFileSync(path.join(far, 'objects', 'entry.js'), ENTRY);
    fs.writeFileSync(path.join(far, 'objects', 'private.js'), PRIVATE('FAR-AWAY'));
    objectJson(w.ws, 'second/tray');
    if (!fileLink(path.join(far, 'objects', 'entry.js'), w.at('projects/second/objects/tray.js')))
      return t.skip(NO_FILE_LINKS);
    const r = w.cad.run('check', 'second/tray', '--json');
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.out, /GOT /);
    assert.equal(r.json?.error?.code, 'workspace.outside', r.out);
    // a project folder linked in from outside, too
    fs.writeFileSync(path.join(far, 'project.json'), JSON.stringify({ name: 'far', objects: ['entry'] }));
    fs.writeFileSync(
      path.join(far, 'objects', 'entry.json'),
      JSON.stringify({ name: 'entry', title: 'entry', version: '0.1.0', variables: vars }),
    );
    folderLink(far, w.at('projects/far'));
    const r2 = w.cad.run('check', 'far/entry', '--json');
    assert.equal(r2.status, 1, r2.out);
    assert.doesNotMatch(r2.out, /GOT /);
    assert.equal(r2.json?.error?.code, 'workspace.outside', r2.out);
  } finally {
    w.done();
  }
});

test('rawNumbers: an imported file it cannot read is a plain finding naming the file, never a raw error', () => {
  const d = { js: fileURLToPath(new URL('./helpers.mjs', import.meta.url)) };
  const gone = `projects/demo/objects/gone-${process.pid}.js`;
  const files = rawNumbers(d, { imports: [gone] });
  const one = files.find((f) => f.file === gone);
  assert.ok(one, `the file is listed (${JSON.stringify(files)})`);
  assert.ok(one.unread, 'with why it could not be read');
  const fails = rawFindings(files).filter((f) => f.level === 'fail' && f.refs.file === gone);
  assert.equal(fails.length, 1);
  assert.equal(fails[0].code, 'lint.numbers');
  assert.match(fails[0].text, /could not be read/);
  assert.ok(fails[0].text.includes(gone), fails[0].text);
  assert.doesNotMatch(fails[0].text, /ENOENT/);
  const texts = rawTexts(files).filter((x) => x.includes(gone));
  assert.equal(texts.length, 1);
  assert.match(texts[0], /could not be read/);
});
