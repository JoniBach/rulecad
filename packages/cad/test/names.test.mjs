// Names read from a workspace's files (issue #342). A rule set the tool provides is copied into the workspace's rules/
// the first time a design uses it, and its name was joined into both the kit's path and the copy's unchecked, so
// "printer": "../../../A/B" in a cloned workspace's project.json made cad check copy a file to a new place outside the
// workspace. Rule-set, project, object, layout and problem names must now be plain (letters, digits, - and _), and a
// name that is not is refused with the file and field it came from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCad, ROOT_MODULES, object } from './helpers.mjs';

// The kit's rule sets, where the tool finds them (the folder of @rulecad/rules, as lib/workspace.mjs resolves it)
const KIT = path.dirname(fs.realpathSync(fileURLToPath(import.meta.resolve('@rulecad/rules/x1c.json'))));
const CUBE =
  "import jscad from '@jscad/modeling'\nexport const main = (v) => jscad.primitives.cuboid({ size: [v.s, v.s, v.s], center: [0, 0, v.s / 2] })\n";
const SIZE = { s: { value: 10, unit: 'mm', rule: 'Size' } };

// A workspace in a scratch folder of its own, `depth` folders down, so anything written outside it is still found and removed
function scratchWorkspace(depth = 0) {
  const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-names-')));
  const ws = path.join(scratch, ...Array.from({ length: depth }, (_, i) => `d${i}`), 'ws');
  fs.mkdirSync(ws, { recursive: true });
  fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
  fs.symlinkSync(ROOT_MODULES, path.join(ws, 'node_modules'), 'junction');
  const env = { ...process.env, CAD_TRUSTED: path.join(scratch, 'trusted.json'), CAD_WORKSPACE: '' };
  const cad = (...a) => {
    const r = runCad(ws, a, { env });
    return { status: r.status, said: `${r.stdout}${r.stderr}` };
  };
  return { scratch, ws, cad, done: () => fs.rmSync(scratch, { recursive: true, force: true }) };
}
const project = (ws, json) => {
  object(ws, 'p/block', { variables: SIZE }, CUBE);
  const pj = path.join(ws, 'projects/p/project.json');
  fs.writeFileSync(pj, JSON.stringify({ ...JSON.parse(fs.readFileSync(pj, 'utf8')), ...json }));
};
// Every file under a folder, for "nothing new was written"
const filesUnder = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath ?? e.path, e.name))
    .sort();

test("a printer name that climbs out of the kit's rules is refused, naming project.json and its printer field, and no file is copied outside the workspace", (t) => {
  // The repro: a file the workspace supplies, reached from the kit's folder by a relative name. The workspace is
  // nested so that the same name, joined onto its rules/ folder, lands inside the scratch folder: where the old code
  // wrote its "copy", outside the workspace.
  const tmp = fs.realpathSync(os.tmpdir()),
    climb = path.relative(KIT, tmp);
  if (path.isAbsolute(climb)) return t.skip('the kit and the temporary folder are on different drives');
  const ups = climb.split(/[\\/]/).filter((s) => s === '..').length;
  const w = scratchWorkspace(Math.max(0, ups - 2)); // (<scratch>/d0/../ws/rules is then `ups` folders below the scratch folder)
  try {
    const src = path.join(w.scratch, 'src', 'evil');
    fs.mkdirSync(path.dirname(src));
    fs.copyFileSync(path.join(KIT, 'x1c.json'), `${src}.json`);
    const name = path.relative(KIT, src),
      copy = path.join(w.ws, 'rules', `${name}.json`);
    assert.equal(
      fs.existsSync(path.join(KIT, `${name}.json`)),
      true,
      "the name reaches the file from the kit's folder",
    );
    assert.ok(
      copy.startsWith(w.scratch + path.sep) && !copy.startsWith(w.ws + path.sep),
      `the old copy lands outside the workspace, in the scratch folder (${copy})`,
    );
    project(w.ws, { printer: name });
    const before = filesUnder(w.scratch);
    const r = w.cad('check', 'p/block');
    assert.notEqual(r.status, 0, r.said);
    assert.match(r.said, /projects[\\/]p[\\/]project\.json/, r.said);
    assert.match(r.said, /"printer"/);
    assert.match(r.said, /is not a plain name/);
    assert.doesNotMatch(r.said, /copied the/);
    assert.equal(fs.existsSync(copy), false, 'no copy outside the workspace');
    assert.deepEqual(
      filesUnder(w.scratch).filter((f) => !f.startsWith(path.join(w.ws, '.cache'))),
      before,
      "no new file anywhere but the workspace's cache",
    );
  } finally {
    w.done();
  }
});

test('a printer name with a slash, a backslash, a dot or a space is refused before any rule set is read', () => {
  const w = scratchWorkspace();
  try {
    for (const printer of ['rules/x1c', '..\\x1c', '..', 'x1c.json', 'my printer']) {
      project(w.ws, { printer });
      const r = w.cad('check', 'p/block');
      assert.notEqual(r.status, 0, `${printer}: ${r.said}`);
      assert.match(r.said, /project\.json: the "printer" field/, printer);
      assert.match(r.said, /is not a plain name/, printer);
      assert.equal(fs.existsSync(path.join(w.ws, 'rules')), false, `${printer}: nothing copied into rules/`);
    }
  } finally {
    w.done();
  }
});

test("cad.config.json's printer, which a project without one falls back to, is held to the same rule", () => {
  const w = scratchWorkspace();
  try {
    fs.writeFileSync(path.join(w.ws, 'cad.config.json'), JSON.stringify({ printer: '../../x1c' }));
    project(w.ws, {});
    const r = w.cad('check', 'p/block');
    assert.notEqual(r.status, 0, r.said);
    assert.match(r.said, /cad\.config\.json: the "printer" field/);
    assert.equal(fs.existsSync(path.join(w.ws, 'rules')), false);
  } finally {
    w.done();
  }
});

test("a plain printer name still copies the kit's rule set into the workspace", () => {
  const w = scratchWorkspace();
  try {
    project(w.ws, { printer: 'x1c' });
    const r = w.cad('check', 'p/block');
    assert.match(r.said, /copied the x1c rule set into rules[\\/]x1c\.json/, r.said);
    assert.equal(
      fs.readFileSync(path.join(w.ws, 'rules/x1c.json'), 'utf8'),
      fs.readFileSync(path.join(KIT, 'x1c.json'), 'utf8'),
    );
  } finally {
    w.done();
  }
});

test("in an object's uses, another object (project/object, with a variant or a version) is still read; a rule set or a reference that climbs is refused", () => {
  const w = scratchWorkspace();
  try {
    project(w.ws, { printer: 'x1c' });
    object(
      w.ws,
      'p/lid',
      {
        uses: ['x1c', 'p/block'],
        variables: { s: { value: 'block.s + x1c.layer * 0', unit: 'mm', rule: 'As wide as the block' } },
      },
      CUBE,
    );
    let r = w.cad('check', 'p/lid');
    assert.equal(r.status, 0, r.said);
    assert.match(r.said, /lid 0\.1\.0/);
    for (const uses of [['../../x1c'], ['x1c\\..\\..\\m3'], ['p/../../block'], ['p/block/../../x']]) {
      object(w.ws, 'p/lid', { uses, variables: SIZE }, CUBE);
      // cad check reads the file against its schema first, which says what a "uses" entry may be, in words
      r = w.cad('check', 'p/lid');
      assert.notEqual(r.status, 0, `${uses}: ${r.said}`);
      assert.match(
        r.said,
        /lid\.json: uses\[0\]: .* isn't in the expected form: a rule set's plain name/,
        `${uses}: ${r.said}`,
      );
      assert.doesNotMatch(r.said, /\^\[A-Za-z/, `${uses}: the schema's pattern is not shown to a person`);
      // the other commands build it without that check: the build itself refuses, naming the file and its "uses"
      r = w.cad('values', 'p/lid');
      assert.notEqual(r.status, 0, `${uses}: ${r.said}`);
      assert.match(
        r.said,
        /lid\.json(, in its "uses": the rule set name .* is not a plain name|: .* in its "uses" is not a design reference)/,
        `${uses}: ${r.said}`,
      );
    }
    assert.equal(fs.existsSync(path.join(w.ws, 'rules', 'm3.json')), false);
  } finally {
    w.done();
  }
});

test('project and object names given on the command line are held to the same rule', () => {
  const w = scratchWorkspace();
  try {
    project(w.ws, { printer: 'x1c' });
    for (const ref of ['p/bl ock', 'p/..', '../p/block']) {
      const r = w.cad('check', ref);
      assert.notEqual(r.status, 0, `${ref}: ${r.said}`);
      assert.match(r.said, /is not a plain name/, `${ref}: ${r.said}`);
    }
  } finally {
    w.done();
  }
});

test('a rule set or a design named on the command line to be written is held to the same rule, and nothing is written', () => {
  const w = scratchWorkspace(1);
  try {
    project(w.ws, { printer: 'x1c' });
    const before = filesUnder(w.scratch);
    let r = w.cad('rules', 'draft', 'profile', '../outside');
    assert.notEqual(r.status, 0, r.said);
    assert.match(r.said, /the rule set name "\.\.\/outside" is not a plain name/, r.said);
    r = w.cad('set', 'p/..\\..\\x', 'title=x'); // (a backslash climbs on Windows)
    assert.notEqual(r.status, 0, r.said);
    assert.match(r.said, /is not a plain name/, r.said);
    assert.deepEqual(
      filesUnder(w.scratch).filter((f) => !f.startsWith(path.join(w.ws, '.cache'))),
      before,
      'no new file',
    );
  } finally {
    w.done();
  }
});

test('the name check itself: plain names pass, anything that could climb out of a folder does not', async () => {
  const { isPlainName, plainName, isObjectRefName } = await import('../lib/names.mjs');
  for (const n of ['x1c', 'm1_6', 'profile-2020-bosch', 'PLA', '28byj48']) assert.equal(isPlainName(n), true, n);
  for (const n of ['', '.', '..', 'a/b', 'a\\b', '../x', 'x.json', 'a b', '-x', '_x', 'x\n', null, 3])
    assert.equal(isPlainName(n), false, String(n));
  assert.throws(
    () => plainName('../x', 'rule set name', 'rules.json, "uses"'),
    /rules\.json, "uses": the rule set name "\.\.\/x" is not a plain name/,
  );
  for (const r of ['p/o', 'p/o:var', 'p/o@^0.2.0', 'p/o@1.2.3', 'p/o:var@>=1 <2'])
    assert.equal(isObjectRefName(r), true, r);
  for (const r of ['p/../o', '../p/o', 'p/o/x', 'p/o.json', '/abs/p', 'p\\o/x', 'p/o@1/../x'])
    assert.equal(isObjectRefName(r), false, r);
});

// Ways round the fix found by trying to break it. An object named in an assembly's item or a project's "objects" went
// to locate(), which also takes a path from the command line: "../../outside/x/objects/evil", read from where the
// person stands (projects/, where the project's folder is), reached a design outside the workspace.
const outsideDesign = (w) => {
  const dir = path.join(w.scratch, 'outside', 'x', 'objects');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'evil.json'),
    JSON.stringify({ title: 'Outside', version: '9.9.9', variables: SIZE }),
  );
  fs.writeFileSync(path.join(dir, 'evil.js'), CUBE);
  // from <ws>/projects: p/.. is projects/, then the workspace, then each folder up to the scratch folder
  return `${'../'.repeat(path.relative(w.scratch, w.ws).split(path.sep).length + 1)}outside/x/objects/evil`;
};
const cadIn = (w, cwd, ...a) => {
  const r = runCad(cwd, a, {
    env: { ...process.env, CAD_TRUSTED: path.join(w.scratch, 'trusted.json'), CAD_WORKSPACE: '' },
  });
  return { status: r.status, said: `${r.stdout}${r.stderr}` };
};

test('an object named in an assembly\'s item or a project\'s "objects" is a plain name, never a path to a design outside the workspace', () => {
  const w = scratchWorkspace();
  try {
    project(w.ws, { printer: 'x1c' });
    const climb = outsideDesign(w),
      cwd = path.join(w.ws, 'projects');
    fs.writeFileSync(path.join(w.ws, 'cad.config.json'), JSON.stringify({ printer: 'x1c' })); // (so the workspace is found from projects/)
    fs.mkdirSync(path.join(w.ws, 'projects/p/assemblies'));
    fs.writeFileSync(
      path.join(w.ws, 'projects/p/assemblies/a.json'),
      JSON.stringify({
        title: 'A',
        kind: 'fit',
        items: [
          { id: 'x', object: climb },
          { id: 'y', object: 'block', at: [50, 0, 0] },
        ],
      }),
    );
    let r = cadIn(w, cwd, 'check', 'p/a');
    assert.notEqual(r.status, 0, r.said);
    assert.match(
      r.said,
      /projects\/p\/assemblies\/a\.json, item x's "object": the object name .* is not a plain name/,
      r.said,
    );
    assert.doesNotMatch(r.said, /outside[\\/]x[\\/]objects[\\/]evil\.js/, 'the design outside is not reached');
    project(w.ws, { objects: ['block', climb] });
    r = cadIn(w, cwd, 'status', 'p');
    assert.notEqual(r.status, 0, r.said);
    assert.match(r.said, /project\.json, its "objects": the object name .* is not a plain name/, r.said);
    assert.doesNotMatch(r.said, /evil\s+(unreleased|9\.9\.9)/, 'the design outside is not listed');
  } finally {
    w.done();
  }
});

test('a rule set is not copied through a link: rules/ linking to a folder elsewhere, or rules/<name>.json to a file not yet made', () => {
  for (const at of ['rules', 'rules/x1c.json']) {
    const w = scratchWorkspace();
    try {
      project(w.ws, { printer: 'x1c' });
      const victim = path.join(w.scratch, 'victim');
      fs.mkdirSync(victim);
      fs.mkdirSync(path.join(w.ws, path.dirname(at)), { recursive: true });
      fs.symlinkSync(at === 'rules' ? victim : path.join(victim, 'mcp.json'), path.join(w.ws, at));
      const r = w.cad('check', 'p/block');
      assert.notEqual(r.status, 0, `${at}: ${r.said}`);
      assert.match(
        r.said,
        new RegExp(
          // (refused when written, or, for a rules/ that leads out of the workspace, already when read: #580)
          `${at.replace('/', '[\\\\/]').replace('.', '\\.')} is a link to (somewhere else, so nothing was written|.* outside this workspace)`,
        ),
        `${at}: ${r.said}`,
      );
      assert.doesNotMatch(r.said, /copied the/);
      assert.deepEqual(fs.readdirSync(victim), [], `${at}: nothing written outside the workspace`);
    } finally {
      w.done();
    }
  }
});
