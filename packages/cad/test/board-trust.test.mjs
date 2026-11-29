// Board designs and in-memory designs, and trust (issues #338 and #341). A board design (an object whose .json says
// "engine": "pcb") runs in the sandbox, as every design does (board-sandbox.test.mjs), so it asks for no trust; it
// runs in the tool's own process only in a workspace that trusts its designs ("sandbox": false and cad trust), and
// then only a design of that workspace's own. A workspace held in memory (memoryHost) runs its designs in the sandbox
// through its runDesign, or in the tool's process when the caller says it trusts them (build's trusted: true, and
// only true itself). Before #338 a cloned board workspace ran any code on its first cad check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;

// A board design that leaves a mark when it loads, so a test can tell whether it ran
const BOARD = (mark) => `import fs from 'node:fs';
fs.writeFileSync(${JSON.stringify(mark)}, 'ran');
export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [] } }
`;
const BOARD_JSON = {
  name: 'b',
  title: 'Board',
  version: '0.1.0',
  engine: 'pcb',
  role: 'board',
  uses: ['jlcpcb'],
  parts: { board: { label: 'PCB' } },
  variables: {
    w: { value: 30, unit: 'mm', rule: 'Width' },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
  },
};

// (helpers.mjs's workspace(), with a project for boards, its cad() run with CAD_TRUST cleared: cad.run keeps the exit status)
function boardWorkspace(config = {}) {
  const { ws, cad: inWs } = workspace(config);
  fs.mkdirSync(path.join(ws, 'projects/p/objects'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['b'] }));
  const env = {
    ...process.env,
    CAD_WORKSPACE: ws,
    CAD_TRUSTED: path.join(ws, '.trusted.json'),
    CAD_TRUST: '',
    CAD_NO_CACHE: '1',
  };
  const cad = inWs.with({ env: { CAD_WORKSPACE: ws, CAD_TRUST: '', CAD_NO_CACHE: '1' } });
  const board = (name, mark) => {
    fs.writeFileSync(path.join(ws, `projects/p/objects/${name}.json`), JSON.stringify({ ...BOARD_JSON, name }));
    fs.writeFileSync(path.join(ws, `projects/p/objects/${name}.js`), BOARD(mark));
  };
  return { ws, env, cad, board, done: () => fs.rmSync(ws, { recursive: true, force: true }) };
}

test('a workspace asks nothing for its board designs: they run in the sandbox', () => {
  const w = boardWorkspace();
  try {
    fs.writeFileSync(
      path.join(w.ws, 'projects/p/objects/plain.json'),
      JSON.stringify({ name: 'plain', version: '0.1.0', variables: {} }),
    );
    assert.match(w.cad('trust'), /nothing to trust/);
    w.board('b', path.join(w.ws, 'ran.txt'));
    assert.match(w.cad('trust'), /nothing to trust/, 'a board design asks nothing either');
  } finally {
    w.done();
  }
});

// A workspace in memory: a design run there runs in the sandbox (memoryHost's runDesign), or with trusted: true in the
// tool's own process
const memoryBuild = (root, mark, options) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
  import fs from 'node:fs';
  const { useHost, memoryHost } = await import(${JSON.stringify(LIB('host.mjs'))});
  useHost(memoryHost({
    'cad.config.json': '{}',
    'projects/demo/project.json': JSON.stringify({ name: 'demo', objects: ['box'] }),
    'projects/demo/objects/box.json': JSON.stringify({ name: 'box', version: '0.1.0', variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } }),
    'projects/demo/objects/box.js': ${JSON.stringify(`import fs from 'node:fs'\nimport jscad from '@jscad/modeling'\nfs.writeFileSync(${JSON.stringify(mark)}, 'ran')\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w] }) }\n`)},
  }, { root: ${JSON.stringify(root)} }));
  const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
  let code = null, message = '', parts = 0;
  try { parts = (await build(locate('demo/box'), {}, ${JSON.stringify(options)})).parts.length; } catch (e) { code = e.code || 'other'; message = e.message; }
  console.log(JSON.stringify({ code, message, parts }));
`,
      ],
      {
        cwd: os.tmpdir(),
        encoding: 'utf8',
        env: { ...process.env, CAD_WORKSPACE: root, CAD_TRUST: '', CAD_NO_CACHE: '1' },
      },
    ),
  );

test('a design in a workspace held in memory runs in the sandbox unless the caller passes trusted: true', () => {
  const root = path.resolve('/rulecad-memory-trust-test'),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memtrust-')),
    mark = path.join(dir, 'ran.txt');
  try {
    const refused = memoryBuild(root, mark, {});
    assert.equal(refused.code, 'design.sandbox', refused.message);
    assert.match(refused.message, /designs can't import "node:fs"/);
    assert.ok(!fs.existsSync(mark), "the design did not run in the tool's process");
    const ran = memoryBuild(root, mark, { trusted: true });
    assert.equal(ran.code, null, ran.message);
    assert.equal(ran.parts, 1);
    assert.ok(fs.existsSync(mark), "with trusted: true it runs, in the tool's process");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Ways round the gate found after it was written
// A workspace that trusts its designs ("sandbox": false, then cad trust) runs them in the tool's process: its trust
// covers its own designs, a board's included, not one from another folder
test('a trusted workspace does not run a board design from outside its folder', () => {
  const w = boardWorkspace({ sandbox: false }),
    other = boardWorkspace();
  try {
    w.board('b', path.join(w.ws, 'ran.txt'));
    assert.equal(w.cad.run('trust').status, 0);
    const mark = path.join(other.ws, 'ran.txt');
    other.board('b', mark);
    const r = w.cad.run('check', path.relative(w.ws, path.join(other.ws, 'projects/p/objects/b.json'))); // (by a path from the workspace: a Windows path's drive letter reads as a variant, C:…)
    assert.notEqual(r.status, 0, r.stdout);
    assert.match(r.stdout + r.stderr, /outside this workspace/);
    assert.ok(!fs.existsSync(mark), "the other workspace's board did not run under this one's trust");
    assert.equal(
      w.cad.run('check', path.join('projects', 'p', 'objects', 'b.json')).status,
      0,
      'its own board, by its path, still runs',
    );
    assert.ok(fs.existsSync(path.join(w.ws, 'ran.txt')), "in the tool's process, as the workspace trusts its designs");
  } finally {
    w.done();
    other.done();
  }
});

test('a workspace in memory runs designs only for trusted: true itself, not a value that merely looks true', () => {
  const root = path.resolve('/rulecad-memory-trust-test'),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memtrust-')),
    mark = path.join(dir, 'ran.txt');
  try {
    for (const trusted of ['false', 1, 'yes', {}]) {
      const r = memoryBuild(root, mark, { trusted });
      assert.equal(r.code, 'design.sandbox', `${JSON.stringify(trusted)}: ${r.message}`); // (run in the sandbox, which refuses its node:fs)
      assert.ok(!fs.existsSync(mark), `${JSON.stringify(trusted)}: the design did not run in the tool's process`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a board design linked into a trusted workspace from elsewhere is elsewhere', () => {
  const w = boardWorkspace({ sandbox: false }),
    other = boardWorkspace();
  try {
    w.board('b', path.join(w.ws, 'ran.txt'));
    assert.equal(w.cad.run('trust').status, 0);
    const mark = path.join(other.ws, 'ran.txt');
    other.board('b', mark);
    fs.symlinkSync(path.join(other.ws, 'projects/p'), path.join(w.ws, 'projects/q'), 'junction'); // a whole project linked in
    fs.mkdirSync(path.join(w.ws, 'projects/r/objects'), { recursive: true }); // and only the code linked in, beside a .json of its own
    fs.copyFileSync(path.join(other.ws, 'projects/p/objects/b.json'), path.join(w.ws, 'projects/r/objects/b.json'));
    let fileLinks = true;
    try {
      fs.symlinkSync(path.join(other.ws, 'projects/p/objects/b.js'), path.join(w.ws, 'projects/r/objects/b.js'));
    } catch (e) {
      if (e.code !== 'EPERM') throw e;
      fileLinks = false;
    } // (Windows makes a file link only with developer mode on)
    for (const ref of fileLinks ? ['q/b', 'r/b'] : ['q/b']) {
      const r = w.cad.run('check', ref);
      assert.notEqual(r.status, 0, r.stdout);
      assert.match(r.stdout + r.stderr, /outside this workspace/, ref);
    }
    assert.ok(!fs.existsSync(mark), 'the linked board did not run');
  } finally {
    w.done();
    other.done();
  }
});
