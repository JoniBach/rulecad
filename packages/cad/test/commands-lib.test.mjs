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
    projects: [{ project: 'home', version: null, objects: [{ name: 'box', last: null, kind: 'first', reasons: [] }] }],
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
