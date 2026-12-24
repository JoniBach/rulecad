// The workspace as an object (issue #500): openWorkspace(root, host) opens a workspace of its own, so one process can
// hold two, each reading its own cad.config.json, rule sets and files through its own host and writing its builds to
// its own .cache/. Before, the workspace was found once as cad was first loaded (from the current folder, or
// CAD_WORKSPACE) and every module read that one: a workspace in memory was ignored unless CAD_WORKSPACE named its root
// first, and its host's test of "inside" compared the start of two names, so /root2 counted as inside /root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { remove } from './helpers.mjs'; // (and the tests' own cache key, never the user's)
import { memoryHost, insideRoot, useHost, readJson } from '../lib/host.mjs';
import { openWorkspace, withWorkspace, workspace, paths, config, RULE_DIRS } from '../lib/workspace.mjs';
import { build, locate, boardRoutes } from '../lib/design.mjs';
import { resolve } from '../lib/rules.mjs';

const TEMPLATE = new URL('../templates/', import.meta.url);
const template = (name) => fs.readFileSync(new URL(name, TEMPLATE), 'utf8');

// A workspace in memory at `root`, printing on `printer`, with the kit's template object as projects/demo/objects/box,
// `width` wide
function inMemory(root, printer, width) {
  const json = JSON.parse(template('object.json').replaceAll('NAME', 'box'));
  json.variables.width.value = width;
  return memoryHost(
    {
      'cad.config.json': JSON.stringify({ printer }),
      'package.json': JSON.stringify({ type: 'module' }),
      'projects/demo/project.json': JSON.stringify({ name: 'demo', objects: ['box'] }),
      'projects/demo/objects/box.json': JSON.stringify(json, null, 2),
      'projects/demo/objects/box.js': template('object.js').replaceAll('NAME', 'box'),
    },
    { root },
  );
}
const ROOT = path.resolve('/root'),
  ROOT2 = path.resolve('/root2');

// What the library prints while `fn` runs (the console and stderr): it should be nothing
async function printed(fn) {
  const said = [],
    write = process.stderr.write,
    { log, error, warn } = console;
  process.stderr.write = (chunk, ...rest) => (
    said.push(String(chunk)),
    rest.find((r) => typeof r === 'function')?.(),
    true
  );
  console.log = console.error = console.warn = (...a) => said.push(a.join(' '));
  try {
    return { result: await fn(), said };
  } finally {
    process.stderr.write = write;
    Object.assign(console, { log, error, warn });
  }
}

test('/root2 is not inside /root: a memory host compares whole folder names', () => {
  assert.equal(insideRoot(ROOT, path.join(ROOT, 'projects', 'p')), true);
  assert.equal(insideRoot(ROOT, ROOT), true);
  assert.equal(insideRoot(ROOT, `${ROOT}${path.sep}`), true, 'with a trailing separator, the folder itself');
  assert.equal(insideRoot(ROOT, ROOT2), false);
  assert.equal(insideRoot(ROOT, path.join(ROOT2, 'cad.config.json')), false);
  assert.equal(insideRoot(ROOT, path.join(ROOT, '..', 'root2', 'x')), false, 'nor by ../ out of it');
  // the host itself: a file of /root2 is not one of /root's
  const a = memoryHost({ 'cad.config.json': '{}' }, { root: ROOT });
  assert.equal(a.exists(path.join(ROOT, 'cad.config.json')), true);
  assert.equal(a.exists(path.join(ROOT2, 'cad.config.json')), false, "read from the disc, where there's none");
  a.writeText(path.join(ROOT, 'x.txt'), 'mine');
  assert.deepEqual([...a.files.keys()].sort(), [path.join(ROOT, 'cad.config.json'), path.join(ROOT, 'x.txt')].sort());
  // a root given with a trailing slash is the same folder
  const b = memoryHost({ 'a.txt': 'a' }, { root: `${ROOT}/` });
  assert.equal(b.root, ROOT);
  assert.equal(b.readText(path.join(ROOT, 'a.txt')), 'a');
  if (process.platform === 'darwin' || process.platform === 'win32')
    assert.equal(
      a.exists(path.join(ROOT.toUpperCase(), 'x.txt')),
      false,
      'a path in other capitals is looked up in memory, not read from the disc',
    );
});

// On the disc: a host in memory at <top>/ws reads a file of <top>/ws2 from the disc, where it is, as it reads anything
// outside its root; comparing the start of the two names, it took <top>/ws2 for its own and found nothing there
test('a memory host at a folder reads the files of a folder whose name only starts the same from the disc', () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memory-prefix-'));
  try {
    fs.mkdirSync(path.join(top, 'ws2'));
    fs.writeFileSync(path.join(top, 'ws2', 'f.txt'), 'on the disc');
    const h = memoryHost({ 'g.txt': 'in memory' }, { root: path.join(top, 'ws') });
    assert.equal(h.exists(path.join(top, 'ws2', 'f.txt')), true);
    assert.equal(h.readText(path.join(top, 'ws2', 'f.txt')), 'on the disc');
    assert.deepEqual(h.list(path.join(top, 'ws2')), ['f.txt']);
    assert.equal(h.readText(path.join(top, 'ws', 'g.txt')), 'in memory');
  } finally {
    remove(top);
  }
});

test('two workspaces in memory, opened in one process, each read their own config and printer', () => {
  const a = openWorkspace(ROOT, inMemory(ROOT, 'mk4', 40)),
    b = openWorkspace(ROOT2, inMemory(ROOT2, 'x1c', 25));
  assert.equal(a.root, ROOT);
  assert.equal(b.root, ROOT2);
  assert.equal(a.config.printer, 'mk4');
  assert.equal(b.config.printer, 'x1c');
  assert.equal(a.configError, null);
  assert.equal(a.printerOf('demo'), 'mk4');
  assert.equal(b.printerOf('demo'), 'x1c');
  assert.equal(a.paths.cache('builds'), path.join(ROOT, '.cache', 'builds'));
  assert.equal(b.ruleDirs[0], path.join(ROOT2, 'rules'));
  // and the module's own views (paths, config, RULE_DIRS) read whichever a call runs in
  withWorkspace(a, () => {
    assert.equal(workspace(), a);
    assert.equal(config.printer, 'mk4');
    assert.equal(paths.projects, path.join(ROOT, 'projects'));
    assert.equal(RULE_DIRS[0], path.join(ROOT, 'rules'));
    assert.deepEqual([...RULE_DIRS], a.ruleDirs);
  });
  withWorkspace(b, () => assert.equal(config.printer, 'x1c'));
  // a memory host's root and the workspace's are one: another root is refused, not mixed
  assert.throws(() => openWorkspace(ROOT2, inMemory(ROOT, 'mk4', 40)), { code: 'workspace.root' });
});

test('a memory host set with useHost is its own workspace, without CAD_WORKSPACE', () => {
  delete process.env.CAD_WORKSPACE;
  const undo = useHost(inMemory(ROOT, 'mk4', 40));
  try {
    assert.equal(workspace().root, ROOT);
    assert.equal(config.printer, 'mk4');
    assert.equal(locate('demo/box').js, path.join(ROOT, 'projects', 'demo', 'objects', 'box.js'));
  } finally {
    undo();
  }
});

test('each of two workspaces builds the template object in its own cache, and nothing is printed', async () => {
  const saved = process.env.CAD_NO_CACHE;
  delete process.env.CAD_NO_CACHE;
  try {
    const ha = inMemory(ROOT, 'mk4', 40),
      hb = inMemory(ROOT2, 'x1c', 25);
    const a = openWorkspace(ROOT, ha),
      b = openWorkspace(ROOT2, hb);
    // (at once, so that each build's every step reads its own workspace through every await, not the other's)
    const { result, said } = await printed(() =>
      Promise.all([
        build(locate('demo/box', { workspace: a }), {}, { trusted: true, workspace: a }),
        build(locate('demo/box', { workspace: b }), {}, { trusted: true, workspace: b }),
      ]),
    );
    const [ba, bb] = result;
    assert.deepEqual(said, [], 'the library printed nothing');
    assert.equal(ba.values.width, 40);
    assert.equal(bb.values.width, 25);
    // the rule set each printer reads, copied into its own workspace, said as data on the build and the workspace
    assert.ok(ha.files.has(path.join(ROOT, 'rules', 'mk4.json')));
    assert.ok(!ha.files.has(path.join(ROOT, 'rules', 'x1c.json')));
    assert.ok(hb.files.has(path.join(ROOT2, 'rules', 'x1c.json')));
    assert.ok(!hb.files.has(path.join(ROOT2, 'rules', 'mk4.json')));
    assert.match(ba.notes.join('\n'), /copied the mk4 rule set into rules\/mk4\.json/);
    assert.match(b.notes.join('\n'), /copied the x1c rule set into rules\/x1c\.json/);
    // the outputs in each one's own .cache/, none in the other's
    const kept = (h, root) => [...h.files.keys()].filter((f) => f.startsWith(path.join(root, '.cache') + path.sep));
    assert.ok(
      kept(ha, ROOT).some((f) => f.includes(`${path.sep}builds${path.sep}`)),
      'a kept build in /root/.cache',
    );
    assert.ok(
      kept(hb, ROOT2).some((f) => f.includes(`${path.sep}builds${path.sep}`)),
      'a kept build in /root2/.cache',
    );
    for (const [h, other] of [
      [ha, ROOT2],
      [hb, ROOT],
    ])
      assert.ok(
        [...h.files.keys()].every((f) => !insideRoot(other, f)),
        "neither host holds a file of the other's",
      );
    // the route cache the board engine is given is one store, which writes to the workspace each lookup runs in: a
    // store of the folder of whichever workspace last loaded the engine sent the other's routes there
    const key = 'a'.repeat(64);
    withWorkspace(a, () => boardRoutes.put(key, '{"from":"a"}'));
    withWorkspace(b, () => boardRoutes.put(key, '{"from":"b"}'));
    assert.equal(
      withWorkspace(a, () => boardRoutes.get(key)),
      '{"from":"a"}',
    );
    assert.equal(
      withWorkspace(b, () => boardRoutes.get(key)),
      '{"from":"b"}',
    );
    assert.ok(ha.files.has(path.join(ROOT, '.cache', 'routes', `${key}.json`)));
    assert.ok(hb.files.has(path.join(ROOT2, '.cache', 'routes', `${key}.json`)));
    // resolve reads the rule sets of the workspace it is given
    const object = JSON.parse(ha.readText(path.join(ROOT, 'projects', 'demo', 'objects', 'box.json')));
    assert.equal(resolve(object, { project: 'demo', workspace: a }).values.width, 40);
  } finally {
    if (saved != null) process.env.CAD_NO_CACHE = saved;
  }
});

// Two workspaces on the disc, open in one process: a link in one to a file of the other is still a link out of it, and
// is refused (workspace.outside), whichever was opened first; a root named with a trailing slash, or through a link to
// its folder, is the same workspace
const LINKS = { skip: process.platform === 'win32' && 'links need extra rights on Windows' };
test(
  'two workspaces on the disc: a link from one into the other is refused, and a root is one folder however named',
  LINKS,
  () => {
    const top = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-two-workspaces-'));
    try {
      const [ra, rb] = ['a', 'b'].map((n) => path.join(top, n));
      for (const [r, printer] of [
        [ra, 'mk4'],
        [rb, 'x1c'],
      ]) {
        fs.mkdirSync(path.join(r, 'rules'), { recursive: true });
        fs.writeFileSync(path.join(r, 'cad.config.json'), JSON.stringify({ printer }));
      }
      fs.writeFileSync(path.join(rb, 'rules', 'own.json'), JSON.stringify({ name: 'own', rules: {} }));
      fs.symlinkSync(path.join(rb, 'rules', 'own.json'), path.join(ra, 'rules', 'own.json'));
      const b = openWorkspace(rb),
        a = openWorkspace(`${ra}${path.sep}`);
      assert.equal(a.root, ra, 'a trailing slash names the same folder');
      assert.equal(a.config.printer, 'mk4');
      assert.equal(b.config.printer, 'x1c');
      assert.deepEqual(
        withWorkspace(b, () => readJson(path.join(rb, 'rules', 'own.json'))),
        { name: 'own', rules: {} },
        'b reads its own file',
      );
      assert.throws(() => withWorkspace(a, () => readJson(path.join(ra, 'rules', 'own.json'))), {
        code: 'workspace.outside',
      });
      // the root in other capitals, on macOS and Windows, whose discs take it for the same folder: its link out is
      // still refused (it was taken for a file outside the workspace, and read without a look)
      if (process.platform === 'darwin') {
        const other = path.join(path.dirname(ra), path.basename(ra).toUpperCase());
        if (fs.existsSync(other))
          assert.throws(() => withWorkspace(a, () => readJson(path.join(other, 'rules', 'own.json'))), {
            code: 'workspace.outside',
          });
        assert.throws(() => withWorkspace(a, () => readJson(path.join(ra, 'RULES', 'own.json'))), {
          code: 'workspace.outside',
        });
      }
      // the root through a link to its folder: its own files read, the link out still refused
      fs.symlinkSync(ra, path.join(top, 'a-link'), 'junction');
      const linked = openWorkspace(path.join(top, 'a-link'));
      assert.equal(linked.config.printer, 'mk4');
      assert.throws(() => withWorkspace(linked, () => readJson(path.join(top, 'a-link', 'rules', 'own.json'))), {
        code: 'workspace.outside',
      });
    } finally {
      remove(top);
    }
  },
);

// Other spellings of a workspace's folder (issue #500, the attack round): its accents written as a letter and a mark
// (macOS takes é and e with a combining accent for one name), and a link elsewhere to the folder. Each names the
// workspace's own files, so a link in its rules/ out to a file elsewhere is refused through them too; before, only
// other capitals were taken for the workspace, and these read the file the link led to.
test(
  'a workspace named with its accents spelt otherwise, or through a link to its folder, still refuses a link out',
  LINKS,
  () => {
    const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-spellings-')));
    try {
      const ra = path.join(top, 'd\u00e9signs'),
        rb = path.join(top, 'b');
      for (const r of [ra, rb]) fs.mkdirSync(path.join(r, 'rules'), { recursive: true });
      fs.writeFileSync(path.join(rb, 'secret.json'), '{"secret":1}');
      fs.symlinkSync(path.join(rb, 'secret.json'), path.join(ra, 'rules', 'own.json'));
      fs.symlinkSync(ra, path.join(top, 'alias'), 'junction');
      const a = openWorkspace(ra),
        refused = (f) =>
          assert.throws(() => withWorkspace(a, () => readJson(f)), { code: 'workspace.outside' }, `read through ${f}`);
      refused(path.join(ra, 'rules', 'own.json'));
      refused(path.join(top, 'alias', 'rules', 'own.json'));
      if (process.platform === 'darwin') {
        refused(path.join(top, 'de\u0301signs', 'rules', 'own.json'));
        refused(path.join(top, 'DE\u0301SIGNS', 'rules', 'own.json'));
      }
      // and a file of the folder the link leads out of is still read where it is named so (not the workspace's)
      assert.deepEqual(
        withWorkspace(a, () => readJson(path.join(rb, 'secret.json'))),
        { secret: 1 },
      );
    } finally {
      remove(top);
    }
  },
);

test(
  'a memory host takes its root with its accents spelt otherwise for its own, on macOS',
  { skip: process.platform !== 'darwin' },
  () => {
    const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memory-accents-')));
    try {
      const root = path.join(top, 'd\u00e9signs');
      fs.mkdirSync(root);
      fs.writeFileSync(path.join(root, 'disc.txt'), 'on the disc');
      const h = memoryHost({ 'mem.txt': 'in memory' }, { root });
      assert.equal(insideRoot(root, path.join(top, 'de\u0301signs', 'disc.txt')), true);
      assert.throws(
        () => h.readText(path.join(top, 'de\u0301signs', 'disc.txt')),
        { code: 'ENOENT' },
        'not read from the disc',
      );
    } finally {
      remove(top);
    }
  },
);

// Two workspaces in memory at the one folder (/rulecad-memory, unless given another), building at once: a design in one
// that reads another's numbers was taken for a loop when the other workspace was building that one
test('two workspaces in memory at one folder build designs that read each other by name at once', async () => {
  const saved = process.env.CAD_NO_CACHE;
  process.env.CAD_NO_CACHE = '1';
  try {
    const obj = (name, uses) => {
      const j = JSON.parse(template('object.json').replaceAll('NAME', name));
      if (uses) j.uses = [...(j.uses || []), uses];
      return JSON.stringify(j);
    };
    const mem = (first) =>
      memoryHost({
        'cad.config.json': '{}',
        'package.json': JSON.stringify({ type: 'module' }),
        'projects/demo/project.json': JSON.stringify({ name: 'demo', objects: ['box', 'lid'] }),
        'projects/demo/objects/box.json': obj('box', first === 'box' ? 'demo/lid' : null),
        'projects/demo/objects/box.js': template('object.js').replaceAll('NAME', 'box'),
        'projects/demo/objects/lid.json': obj('lid', first === 'lid' ? 'demo/box' : null),
        'projects/demo/objects/lid.js': template('object.js').replaceAll('NAME', 'lid'),
      });
    const a = openWorkspace(undefined, mem('box')),
      b = openWorkspace(undefined, mem('lid'));
    assert.equal(a.root, b.root);
    const [ra, rb] = await Promise.all([
      build(locate('demo/box', { workspace: a }), {}, { trusted: true, workspace: a }),
      build(locate('demo/lid', { workspace: b }), {}, { trusted: true, workspace: b }),
    ]);
    assert.ok(ra.values && rb.values);
  } finally {
    if (saved == null) delete process.env.CAD_NO_CACHE;
    else process.env.CAD_NO_CACHE = saved;
  }
});

// The note that Node below 25 keeps designs off the network by rulecad alone was said once a process: the second
// workspace to run a design in the sandbox was never told
test('each of two workspaces is told that its Node keeps designs off the network by rulecad alone', async (t) => {
  const { networkWarning, canSandbox } = await import('../lib/sandbox.mjs');
  if (!networkWarning() || !canSandbox())
    return t.skip('this Node keeps designs off the network itself, or has no sandbox');
  const saved = process.env.CAD_NO_CACHE;
  process.env.CAD_NO_CACHE = '1';
  try {
    const a = openWorkspace(undefined, inMemory('/rulecad-memory', 'x1c', 40)),
      b = openWorkspace(undefined, inMemory('/rulecad-memory', 'x1c', 25));
    for (const w of [a, b]) await build(locate('demo/box', { workspace: w }), {}, { workspace: w });
    for (const w of [a, b])
      assert.ok(
        w.notes.some((n) => /off the network/.test(n)),
        w.notes.join('\n'),
      );
  } finally {
    if (saved == null) delete process.env.CAD_NO_CACHE;
    else process.env.CAD_NO_CACHE = saved;
  }
});
