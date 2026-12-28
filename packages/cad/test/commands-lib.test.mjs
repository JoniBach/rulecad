// Status, releases and links are library calls that return data (issue #499): lib/status.mjs (status, since, diff),
// lib/releases.mjs (release, history) and lib/links.mjs (link, objectLink, shortLink), which the cad command prints.
// They are called here as a program calls them, in a Node process of their own: on a workspace in memory (memoryHost,
// which keeps no git, so every object there is unreleased), where the edits of lib/edit.mjs now write too; and on a
// workspace on disk with git, for releases. The edits keep their guard against links (issues #706, #707) on either host:
// a workspace with links planted in it is edited through both, and nothing is written through a link. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runNode, workspace, remove } from './helpers.mjs';

const LIB = (f) => new URL(`../lib/${f}`, import.meta.url).href;
const WINDOWS = process.platform === 'win32';

// A script run in a process of its own, with the workspace at `ws` (in memory or on disk): what it prints, as JSON.
// `memory`: the files of a workspace in memory, rooted at ws, put in place before the library is loaded
function program(step, ws, body, { memory = null, env = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-commands-lib-'));
  try {
    const out = runNode(
      step,
      [
        '--input-type=module',
        '-e',
        `
const LIB = (f) => ${JSON.stringify(LIB('x').slice(0, -1))} + f;
const { useHost, memoryHost } = await import(LIB('host.mjs'));
const files = ${JSON.stringify(memory)};
const h = files ? memoryHost(files, { root: ${JSON.stringify(ws)} }) : null;
if (h) useHost(h);
const tried = async (f) => { try { return { ok: await f() }; } catch (e) { return { code: e.code || null, message: e.message }; } };
const result = {};
${body}
if (h) result.memory = [...h.files.keys()].map((k) => k.slice(${JSON.stringify(ws)}.length + 1).split('\\\\').join('/')).sort();
console.log(JSON.stringify(result));
`,
      ],
      {
        cwd: tmp,
        env: {
          ...process.env,
          CAD_WORKSPACE: ws,
          CAD_TRUSTED: path.join(tmp, '.trusted.json'),
          CAD_NO_CACHE: '1',
          TMPDIR: tmp,
          TMP: tmp,
          TEMP: tmp,
          ...env,
        },
      },
    );
    return JSON.parse(out.trim().split('\n').at(-1));
  } finally {
    remove(tmp);
  }
}

test('status, since and links are functions that return data, on a workspace in memory, and the edits write there', () => {
  const ws = path.resolve(os.tmpdir(), `rulecad-memory-commands-lib-${process.pid}`); // (never made on disk)
  const r = program(
    'status, since and links on a workspace in memory',
    ws,
    `
const edit = await import(LIB('edit.mjs'));
const { status, since, projects } = await import(LIB('status.mjs'));
const { link, linkTarget } = await import(LIB('links.mjs'));
const { locate } = await import(LIB('design.mjs'));
result.made = edit.newObject('home/box').written;
result.set = (await edit.setVariables('home/box', { width: { value: 30 } })).changed;
result.project = edit.setProject('home', { material: 'PETG' }).written;
result.assembly = edit.newAssembly('home/pair').written;
result.added = edit.addToAssembly('home/pair', 'item', { id: 'a', object: 'box' }).written;
// (the rest of the edits too: each writes in memory)
result.rest = [
  (await edit.setVariables('home/box', { spare: { value: 2, unit: 'mm', rule: 'A spare' } }, { create: true })).written,
  (await edit.removeVariable('home/box', 'spare')).written,
  edit.addToAssembly('home/pair', 'item', { id: 'b', object: 'box', at: [0, 0, 30] }).written,
  edit.setInAssembly('home/pair', { title: 'A pair' }).written,
  edit.moveInAssembly('home/pair', 'b', { at: [0, 0, 40] }).written,
  edit.removeFromAssembly('home/pair', 'b').written,
];
result.pair = JSON.parse(h.files.get(${JSON.stringify(path.join(ws, 'projects', 'home', 'assemblies', 'pair.json'))}));
result.projects = projects();
result.status = await status();
result.since = await since(locate('home/box'));
const l = await link('home/box');
result.link = { ...l, view: l.view.split('#')[0], stl: l.stl.endsWith('&get=stl'), '3mf': l['3mf'].endsWith('&get=3mf'), long: l.view.includes('#m=') };
result.target = linkTarget({ md: true });
result.box = JSON.parse(h.files.get(locate('home/box').json)).variables.width.value;
result.material = JSON.parse(h.files.get(${JSON.stringify(path.join(ws, 'projects', 'home', 'project.json'))})).material;
`,
    { memory: { 'cad.config.json': '{}' } },
  );
  assert.equal(fs.existsSync(ws), false, 'nothing of the workspace in memory was written to disk');
  assert.deepEqual([r.made, r.project, r.assembly, r.added], [true, true, true, true]);
  assert.deepEqual(r.set, ['width']);
  assert.equal(r.box, 30, 'the edit is in the workspace in memory');
  assert.equal(r.material, 'PETG');
  assert.deepEqual(r.rest, [true, true, true, true, true, true], 'every edit writes in memory');
  assert.equal(r.pair.title, 'A pair');
  assert.deepEqual(
    r.pair.items.map((i) => i.id),
    ['a'],
  );
  for (const f of [
    'projects/home/project.json',
    'projects/home/objects/box.js',
    'projects/home/objects/box.json',
    'projects/home/assemblies/pair.json',
  ])
    assert.ok(r.memory.includes(f), `${f} made in memory (${r.memory.join(', ')})`);
  assert.deepEqual(r.projects, ['home']);
  assert.deepEqual(r.status, {
    workspace: ws,
    projects: [
      {
        project: 'home',
        version: null,
        objects: [{ name: 'box', last: null, kind: 'first', reasons: [] }],
        unlisted: [],
      },
    ],
  });
  assert.deepEqual(r.since, { last: null, kind: 'first', reasons: [] });
  assert.equal(r.link.src, 'home/box@0.1.0+unreleased');
  assert.equal(r.link.title, 'box');
  assert.equal(r.link.version, '0.1.0');
  assert.ok(r.link.long && r.link.stl && r.link['3mf'], 'a long link, with its downloads');
  assert.match(r.link.view, /^https?:\/\//);
  assert.ok(r.link.size > 100);
  assert.equal(r.target, 'address', 'with no shorten target a link stays long, --md or not');
});

// A git repository at `ws`, with a name and address to commit under, and the workspace's generated folders ignored
function repo(ws) {
  const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.cache\nexports\n.preview\n.versions\n.trusted.json\n');
  return git;
}

test('release, history and diff are functions that return data, each release told as it goes', () => {
  const { ws, cad, done } = workspace({});
  try {
    const git = repo(ws);
    cad('new', 'home/tray');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray');
    const r = program(
      'releases through the library',
      ws,
      `
const { release, history } = await import(LIB('releases.mjs'));
const { status, since, diff } = await import(LIB('status.mjs'));
const { setVariables } = await import(LIB('edit.mjs'));
const { locate } = await import(LIB('design.mjs'));
const told = [];
const steps = { onPlan: (x) => told.push(['plan', x.tag, x.tagged]), onTagged: (x) => told.push(['tagged', x.tag, x.tagged]) };
result.noMessage = await tried(() => release('home/tray', {}));
result.first = await release('home/tray', { message: 'First tray' }, steps);
result.told = told;
result.status = await status('home');
await setVariables('home/tray', { width: { value: 45 } });
result.since = await since(locate('home/tray'));
result.dry = await release('home/tray', { message: 'Wider', dryRun: true });
result.second = await release('home/tray', { message: 'Wider' });
result.diff = await diff(locate('home/tray'), '0.1.0', '0.1.1');
result.history = await history('home/tray');
result.project = await release('home', { message: 'First set' });
result.projectHistory = await history('home');
`,
    );
    assert.match(r.noMessage.message, /say what changed: -m/);
    const [first] = r.first.releases;
    assert.deepEqual(
      { ...first, reasons: undefined },
      { tag: 'home/tray@0.1.0', kind: 'first', from: null, reasons: undefined, tagged: true, pushed: false },
    );
    assert.deepEqual(r.told, [
      ['plan', 'home/tray@0.1.0', false],
      ['tagged', 'home/tray@0.1.0', true],
    ]);
    assert.deepEqual(r.status.projects[0].objects, [{ name: 'tray', last: '0.1.0', kind: null, reasons: [] }]);
    assert.equal(r.since.last.version, '0.1.0');
    assert.equal(r.since.kind, 'patch');
    assert.ok(r.since.reasons.some((x) => /width/.test(x.text)));
    assert.deepEqual(
      {
        tag: r.dry.releases[0].tag,
        kind: r.dry.releases[0].kind,
        from: r.dry.releases[0].from,
        tagged: r.dry.releases[0].tagged,
      },
      { tag: 'home/tray@0.1.1', kind: 'patch', from: '0.1.0', tagged: false },
    );
    assert.equal(r.second.releases[0].tag, 'home/tray@0.1.1');
    assert.equal(r.second.releases[0].tagged, true);
    assert.deepEqual(
      { object: r.diff.object, from: r.diff.from, to: r.diff.to, kind: r.diff.kind },
      { object: 'home/tray', from: '0.1.0', to: '0.1.1', kind: 'patch' },
    );
    assert.deepEqual(
      r.history.releases.map((t) => [t.version, t.kind, t.message, t.prints]),
      [
        ['0.1.1', 'patch', 'Wider', []],
        ['0.1.0', 'first', 'First tray', []],
      ],
    );
    assert.equal(r.history.unreleased, null);
    assert.deepEqual(
      { tag: r.project.releases[0].tag, objects: r.project.releases[0].objects, tagged: r.project.releases[0].tagged },
      { tag: 'home@0.1.0', objects: { tray: '0.1.1' }, tagged: true },
    );
    assert.deepEqual(
      r.projectHistory.releases.map((t) => t.tag),
      ['home@0.1.0'],
    );
    assert.match(git('tag', '-l'), /home\/tray@0\.1\.1/);
  } finally {
    done();
  }
});

// A link to a folder: a junction on Windows (no extra rights needed), a symbolic link elsewhere
const linkDir = (to, at) => fs.symlinkSync(to, at, WINDOWS ? 'junction' : 'dir');

test('the edits never write through a link a workspace holds, on Node’s file system or through a workspace in memory', () => {
  const { ws, cad, done } = workspace({});
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-'));
  try {
    cad('new', 'home/tray');
    // Links planted: the project's assemblies/ and a second project's folder lead outside, exports/ too
    linkDir(outside, path.join(ws, 'projects', 'home', 'assemblies'));
    fs.mkdirSync(path.join(ws, 'projects', 'shed'), { recursive: true });
    linkDir(outside, path.join(ws, 'projects', 'shed', 'objects'));
    linkDir(outside, path.join(ws, 'exports'));
    const tries = (width, material) => `
const edit = await import(LIB('edit.mjs'));
result.assembly = await tried(() => edit.newAssembly('home/pair'));
result.object = await tried(() => edit.newObject('shed/box'));
result.set = await tried(() => edit.setVariables('home/tray', { width: { value: ${width} } }));
result.project = await tried(() => edit.setProject('home', { material: '${material}' }));
`;
    // Through Node's host: the two edits through a link are refused by name, the others write the workspace's own files
    const node = program('the edits through Node’s host, with links planted', ws, tries(45, 'PETG'));
    assert.equal(node.assembly.code, 'design.link', JSON.stringify(node.assembly));
    assert.match(node.assembly.message, /projects[\\/]home[\\/]assemblies is a link/);
    assert.equal(node.object.code, 'design.link', JSON.stringify(node.object));
    assert.match(node.object.message, /projects[\\/]shed[\\/]objects is a link/);
    assert.ok(node.set.ok?.written, JSON.stringify(node.set));
    assert.ok(node.project.ok?.written, JSON.stringify(node.project));
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing was written outside the workspace');
    // Through a workspace in memory rooted at the same folder: every edit writes in memory only, nothing on disk
    const before = fs.readFileSync(path.join(ws, 'projects', 'home', 'objects', 'tray.json'), 'utf8');
    const memory = program(
      'the edits through a workspace in memory, at a folder with links planted',
      ws,
      tries(50, 'PLA'),
      {
        memory: {
          'cad.config.json': '{}',
          'projects/home/project.json': fs.readFileSync(path.join(ws, 'projects', 'home', 'project.json'), 'utf8'),
          'projects/home/objects/tray.json': before,
          'projects/home/objects/tray.js': fs.readFileSync(
            path.join(ws, 'projects', 'home', 'objects', 'tray.js'),
            'utf8',
          ),
        },
      },
    );
    for (const k of ['assembly', 'object', 'set', 'project'])
      assert.ok(memory[k].ok?.written, `${k}: ${JSON.stringify(memory[k])}`);
    assert.ok(memory.memory.includes('projects/home/assemblies/pair.json'));
    assert.ok(memory.memory.includes('projects/shed/objects/box.json'));
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing was written outside the workspace');
    assert.equal(
      fs.readFileSync(path.join(ws, 'projects', 'home', 'objects', 'tray.json'), 'utf8'),
      before,
      'nothing was written to the workspace on disk',
    );
  } finally {
    done();
    remove(outside);
  }
});

// A host is let off the guard against links only where it writes to memory alone (host.mjs writesInMemory), never by
// its name: a host over Node's file system that calls itself 'memory', a workspace in memory that saves each file to
// disk as well (as an editor might), and a disk host of another name each have every write and removal held to it, the
// rule set a design uses (copied into rules/ on first use) included.
test('a host that writes to disk is held to the guard against links whatever it is called', () => {
  const { ws, cad, done } = workspace({});
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-'));
  try {
    cad('new', 'home/tray');
    remove(path.join(ws, 'rules'));
    fs.mkdirSync(path.join(outside, 'rules'));
    fs.writeFileSync(path.join(outside, 'keep.json'), 'kept');
    fs.mkdirSync(path.join(ws, 'projects', 'shed'), { recursive: true });
    linkDir(outside, path.join(ws, 'projects', 'shed', 'objects'));
    linkDir(path.join(outside, 'rules'), path.join(ws, 'rules'));
    const hosts = {
      named: `useHost({ name: 'memory' });`,
      saving: `{
  const { nodeHost } = await import(LIB('host-node.mjs'));
  const fs = await import('node:fs'), path = await import('node:path');
  const m = memoryHost({}, { root: process.env.CAD_WORKSPACE });
  useHost({ ...m, exists: nodeHost.exists, readText: nodeHost.readText, readBytes: nodeHost.readBytes, list: nodeHost.list,
    writeText: (f, t) => { m.writeText(f, t); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); },
    remove: (f) => { m.remove(f); fs.rmSync(f, { force: true }); } });
}`,
      editor: `{
  const { nodeHost } = await import(LIB('host-node.mjs'));
  useHost({ name: 'editor', writeText: nodeHost.writeText.bind(null) });
}`,
    };
    for (const [kind, use] of Object.entries(hosts)) {
      const r = program(
        `edits through a ${kind} host, with links planted`,
        ws,
        `${use}
const edit = await import(LIB('edit.mjs'));
const { removeDesign } = await import(LIB('own-files.mjs'));
result.object = await tried(() => edit.newObject('shed/box'));
result.set = await tried(() => edit.setVariables('home/tray', { width: { value: 44 } }));
result.removed = await tried(() => removeDesign(process.env.CAD_WORKSPACE + '/projects/shed/objects/keep.json'));
`,
      );
      for (const k of ['object', 'set', 'removed'])
        assert.equal(r[k].code, 'design.link', `${kind} ${k}: ${JSON.stringify(r[k])}`);
      assert.deepEqual(
        fs.readdirSync(outside).sort(),
        ['keep.json', 'rules'],
        `${kind}: nothing written or removed outside`,
      );
      assert.deepEqual(fs.readdirSync(path.join(outside, 'rules')), [], `${kind}: no rule set copied outside`);
    }
  } finally {
    done();
    remove(outside);
  }
});

// A workspace on another host than Node's file system keeps no git (versions.mjs keepsGit). Rooted at a folder on disk
// that is a git repository, a release through it would check the design it holds, then have git commit and tag the
// file on disk instead (one that was never checked), and run the repository's hooks; a diff would write a release's
// copy to disk. Through a workspace in memory, one that only calls itself 'node', and a disk host of an editor's own,
// a release is refused (code release.host) with nothing committed, tagged or run, and a diff finds no release.
test('a release is never made through a host that keeps no git, and a diff writes nothing to disk there', () => {
  const { ws, cad, done } = workspace({});
  try {
    const git = repo(ws);
    cad('new', 'home/tray');
    cad('new', 'home/lid');
    git('add', '-A');
    git('commit', '-q', '-m', 'A tray and a lid');
    cad('release', 'home/tray', '-m', 'First tray');
    const head = git('rev-parse', 'HEAD');
    const lid = path.join(ws, 'projects', 'home', 'objects', 'lid.json');
    const held = fs.readFileSync(lid, 'utf8');
    fs.writeFileSync(lid, held.replace(/"value": 40/, '"value": 42')); // (on disk: a width the release never checks)
    const hook = path.join(ws, '.git', 'hooks', 'pre-commit'),
      ran = path.join(ws, 'hook-ran');
    fs.writeFileSync(hook, `#!/bin/sh\necho ran > "${ran.split(path.sep).join('/')}"\n`, { mode: 0o755 });
    const files = {
      'cad.config.json': '{}',
      'projects/home/project.json': fs.readFileSync(path.join(ws, 'projects', 'home', 'project.json'), 'utf8'),
      'projects/home/objects/lid.json': held.replace(/"value": 40/, '"value": 41'),
      'projects/home/objects/lid.js': fs.readFileSync(path.join(ws, 'projects', 'home', 'objects', 'lid.js'), 'utf8'),
      'projects/home/objects/tray.json': fs.readFileSync(
        path.join(ws, 'projects', 'home', 'objects', 'tray.json'),
        'utf8',
      ),
      'projects/home/objects/tray.js': fs.readFileSync(path.join(ws, 'projects', 'home', 'objects', 'tray.js'), 'utf8'),
    };
    const r = program(
      'releases through hosts that keep no git, at a git repository on disk',
      ws,
      `
const { nodeHost } = await import(LIB('host-node.mjs'));
const { release } = await import(LIB('releases.mjs'));
const { diff } = await import(LIB('status.mjs'));
const { locate } = await import(LIB('design.mjs'));
const held = ${JSON.stringify(files)};
const tries = async () => ({
  lid: await tried(() => release('home/lid', { message: 'First lid' })),
  all: await tried(() => release('home', { message: 'First set', all: true })),
  dry: await tried(() => release('home', { message: 'First set', all: true, dryRun: true })),
  diff: await tried(() => diff(locate('home/tray'), '0.1.0')),
});
let undo = useHost(memoryHost(held, { root: process.env.CAD_WORKSPACE }));
result.memory = await tries();
undo();
undo = useHost({ ...memoryHost(held, { root: process.env.CAD_WORKSPACE }), name: 'node' });
result.named = await tries();
undo();
undo = useHost({ name: 'editor', writeText: nodeHost.writeText.bind(null) });
result.editor = await tries();
undo();
`,
    );
    for (const kind of ['memory', 'named', 'editor']) {
      const k = r[kind];
      assert.equal(k.lid.code, 'release.host', `${kind} lid: ${JSON.stringify(k.lid)}`);
      assert.equal(k.all.code, 'release.host', `${kind} all: ${JSON.stringify(k.all)}`);
      assert.ok(
        k.dry.ok?.releases.every((x) => x.tagged === false && x.kind === 'first'),
        `${kind} dry: ${JSON.stringify(k.dry)}`,
      );
      assert.match(k.diff.message, /no release home\/tray@0\.1\.0 \(releases: none\)/, `${kind} diff`);
    }
    assert.equal(git('rev-parse', 'HEAD'), head, 'nothing committed');
    assert.deepEqual(git('tag', '-l').trim().split('\n'), ['home/tray@0.1.0'], 'nothing tagged');
    assert.ok(!fs.existsSync(ran), "the repository's hook never ran");
    assert.ok(!fs.existsSync(path.join(ws, '.versions')), 'no release copied to disk');
  } finally {
    done();
  }
});

// The links a command keeps (lib/links.mjs keepLinks, now a library call) are cache files, written only where the
// workspace's own .cache/ is plain folders (cache-file.mjs ownCacheFile): that too lets a host off only where it writes
// to memory alone, never by its name. A host over Node's file system that calls itself 'memory', and a workspace in
// memory that saves each file to disk as well, keep nothing through a link planted at .cache/links.
test('the links kept in the cache are never written through a link, whatever the host is called', () => {
  const { ws, done } = workspace({});
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-'));
  try {
    fs.mkdirSync(path.join(ws, '.cache'));
    linkDir(outside, path.join(ws, '.cache', 'links'));
    const r = program(
      'links kept through hosts that write to disk',
      ws,
      `
const { nodeHost } = await import(LIB('host-node.mjs'));
const { keepLinks } = await import(LIB('links.mjs'));
const fs = await import('node:fs'), path = await import('node:path');
const m = memoryHost({}, { root: process.env.CAD_WORKSPACE });
const hosts = {
  named: { name: 'memory', writeText: (f, t) => nodeHost.writeText(f, t) },
  saving: { ...m, exists: nodeHost.exists, readText: nodeHost.readText, list: nodeHost.list,
    writeText: (f, t) => { m.writeText(f, t); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } },
  node: {},
};
for (const [kind, h] of Object.entries(hosts)) {
  const undo = useHost(h);
  result[kind] = keepLinks({ src: 'home/tray', view: 'https://example.com/#m=a', stl: 's', '3mf': 't' });
  undo();
}
`,
      { env: { CAD_NO_CACHE: '' } },
    );
    assert.deepEqual([r.named, r.saving, r.node], [null, null, null], JSON.stringify(r));
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing was written outside the workspace');
  } finally {
    done();
    remove(outside);
  }
});
