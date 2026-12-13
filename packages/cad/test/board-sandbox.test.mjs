// Board designs in the sandbox (issue #341). A board design (an object whose .json says "engine": "pcb") runs in the
// design sandbox, as a JSCAD design does, with the board engine allowed there: it can't write files, start programs or
// import Node's modules, it hands back its circuit as data, and the tool makes the board's solid and keeps its routes.
// So a board workspace from elsewhere asks for no trust, and a workspace held in memory runs its designs in the same
// sandbox through its host's runDesign. Before, a board design ran in the tool's own process once the workspace was
// trusted, so trusting a keyboard workspace meant trusting all of its code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, CAD, remove, runNode } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;
const EXAMPLE = fileURLToPath(new URL('../../../examples/thin-picro/', import.meta.url));
const node22 = Number(process.versions.node.split('.')[0]) >= 22;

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
const BARE =
  "export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [v.pcb.mount('M2', 0, 0)] } }\n";

// (helpers.mjs's workspace(), with a project for boards; its cad() run with CAD_TRUST cleared, so nothing is trusted)
function boardWorkspace() {
  const { ws, cad: inWs } = workspace({});
  fs.mkdirSync(path.join(ws, 'projects/p/objects'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['b'] }));
  const cad = inWs.with({ env: { CAD_WORKSPACE: ws, CAD_TRUST: '' } });
  const board = (name, js, json = {}) => {
    fs.writeFileSync(
      path.join(ws, `projects/p/objects/${name}.json`),
      JSON.stringify({ ...BOARD_JSON, name, ...json }),
    );
    fs.writeFileSync(path.join(ws, `projects/p/objects/${name}.js`), js);
  };
  return { ws, cad, board, done: () => remove(ws) };
}

test('a board design that imports node:fs is refused by the sandbox, as a JSCAD design is, and writes nothing', () => {
  const w = boardWorkspace();
  try {
    const mark = path.join(w.ws, 'ran.txt');
    w.board('b', `import fs from 'node:fs'\nfs.writeFileSync(${JSON.stringify(mark)}, 'ran')\n${BARE}`);
    w.cad.refused(/designs can't import "node:fs"/, 'check', 'p/b');
    assert.ok(!fs.existsSync(mark), 'the board design wrote nothing');
    // and one that reaches Node another way is stopped by the sandbox's own limits
    w.board(
      'c',
      `${BARE.replace('return', "process.getBuiltinModule('node:fs').writeFileSync(" + JSON.stringify(mark) + ", 'ran'); return")}`,
    );
    w.cad.refused(/getBuiltinModule is not a function/, 'check', 'p/c');
    assert.ok(!fs.existsSync(mark));
  } finally {
    w.done();
  }
});

test('an untrusted board workspace builds its board in the sandbox, and cad trust has nothing to ask for it', () => {
  const w = boardWorkspace();
  try {
    w.board('b', BARE);
    assert.match(w.cad('check', 'p/b'), /Board 0\.1\.0[^]*✓ 1 holes/, 'it builds and is checked with nothing trusted');
    assert.match(w.cad('trust'), /nothing to trust/, 'cad trust no longer asks about board designs');
    assert.ok(!fs.existsSync(path.join(w.ws, '.trusted.json')), 'and records nothing');
    // its mounting hole is the thread's clearance hole, read from the workspace's own thread set (handed in as data)
    const m2 = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../rules/m2.json', CAD)), 'utf8'));
    fs.mkdirSync(path.join(w.ws, 'rules'), { recursive: true });
    fs.writeFileSync(
      path.join(w.ws, 'rules/m2.json'),
      JSON.stringify({ ...m2, rules: { ...m2.rules, clearance: { ...m2.rules.clearance, value: 2.7 } } }),
    );
    const hole = (b) => b.circuit.find((e) => e.type === 'pcb_hole').hole_diameter;
    assert.equal(
      hole(
        JSON.parse(
          runNode(
            "the board built with the workspace's own M2 set",
            [
              '--input-type=module',
              '-e',
              `
      const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
      console.log(JSON.stringify(await build(locate('p/b'))));
    `,
            ],
            {
              cwd: w.ws,
              encoding: 'utf8',
              maxBuffer: 1 << 28,
              env: {
                ...process.env,
                CAD_WORKSPACE: w.ws,
                CAD_TRUSTED: path.join(w.ws, '.trusted.json'),
                CAD_TRUST: '',
              },
            },
          ),
        ),
      ),
      2.7,
      "a workspace's own M2 set moves the board's hole, sandboxed too",
    );
  } finally {
    w.done();
  }
});

test(
  "a route the autorouter finds in the sandbox is kept by the tool, in the design's own folder of the route cache, and the user's own is read",
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const w = boardWorkspace();
    try {
      w.board(
        'r',
        "export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, autoroute: true, track: v.track, parts: [v.pcb.part('R1', '0603', 0 - v.apart, 0), v.pcb.part('R2', '0603', v.apart, 0)], nets: { A: ['R1.1', 'R2.1'], B: ['R1.2', 'R2.2'] } } }\n",
        {
          variables: {
            ...BOARD_JSON.variables,
            track: { value: 0.3, unit: 'mm', rule: 'Track width' },
            apart: { value: 6, unit: 'mm', rule: 'Each resistor from the middle' },
          },
        },
      );
      const cad = w.cad.with({ env: { CAD_NO_CACHE: undefined, RULECAD_ROUTE_CACHE: undefined } });
      cad('check', 'p/r');
      // (in the design's own folder of the route cache, .cache/routes/<design>/: a route a sandboxed board hands back
      // is read by that board alone, issue #581)
      const routes = path.join(w.ws, '.cache/routes'),
        folders = fs.readdirSync(routes);
      assert.ok(
        folders.length === 1 && fs.statSync(path.join(routes, folders[0])).isDirectory(),
        `one folder, the design's: ${folders}`,
      );
      const dir = path.join(routes, folders[0]),
        kept = fs.readdirSync(dir);
      assert.ok(
        kept.length >= 1 && kept.every((f) => /^[0-9a-f]{64}\.json$/.test(f)),
        `the route was written by the tool: ${kept}`,
      );
      // (what each holds past the line that vouches for it as the user's own, under its path in the workspace:
      // lib/cache-file.mjs)
      const { openKept, sealKept } = await import(LIB('cache-file.mjs'));
      const own = (f) => openKept(`.cache/routes/${folders[0]}/${f}`, fs.readFileSync(path.join(dir, f), 'utf8'));
      const traces = JSON.parse(own(kept[0]));
      assert.ok(Array.isArray(traces) && traces.length, 'as the router handed it back');
      const old = new Date(Date.now() - 3600e3);
      for (const f of kept) fs.utimesSync(path.join(dir, f), old, old);
      remove(path.join(w.ws, '.cache/builds'));
      cad('check', 'p/r'); // (built again, its route read from the cache in the sandbox)
      assert.deepEqual(fs.readdirSync(dir).sort(), kept.sort(), 'no new route');
      for (const f of kept)
        assert.ok(
          Math.abs(fs.statSync(path.join(dir, f)).mtimeMs - old.getTime()) < 1000,
          'and the kept one was read, not routed and written again',
        );
      // a route cache the user put outside the workspace (RULECAD_ROUTE_CACHE), which the tool's own process writes, is
      // read by the sandbox there too, and never written from it
      const away = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-routes-'));
      try {
        const mine = w.cad.with({ env: { CAD_NO_CACHE: undefined, RULECAD_ROUTE_CACHE: away } });
        // (as the tool's own process keeps a route there: under the route's own name, wherever the folder is)
        for (const f of kept) {
          fs.writeFileSync(path.join(away, f), sealKept(`.cache/routes/${f}`, own(f)));
          fs.utimesSync(path.join(away, f), old, old);
          fs.rmSync(path.join(dir, f));
        }
        remove(path.join(w.ws, '.cache/builds'));
        mine('check', 'p/r');
        assert.deepEqual(fs.readdirSync(dir), [], "read from the user's folder in the sandbox, not routed again");
        assert.deepEqual(fs.readdirSync(away).sort(), kept.sort(), "and nothing new written in the user's folder");
        for (const f of kept)
          assert.ok(
            Math.abs(fs.statSync(path.join(away, f)).mtimeMs - old.getTime()) < 1000,
            "the user's route as it was",
          );
      } finally {
        remove(away);
      }
    } finally {
      w.done();
    }
  },
);

test(
  "the thin-picro macropad builds in the sandbox, untrusted, with the same circuit as in the tool's process",
  { skip: !node22 && 'the macropad routes its remaining connections, which needs Node 22' },
  () => {
    const { ws, done } = workspace(null);
    try {
      for (const f of ['cad.config.json', 'projects', 'rules', 'models'])
        fs.cpSync(path.join(EXAMPLE, f), path.join(ws, f), { recursive: true });
      const out = runNode(
        "the thin-picro macropad built in the sandbox, then in the tool's process",
        [
          '--input-type=module',
          '-e',
          `
      const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
      const { sandboxed } = await import(${JSON.stringify(LIB('sandbox.mjs'))});
      const one = async () => { const b = await build(locate('thin-picro/macropad')); return { sandboxed: sandboxed(), circuit: JSON.stringify(b.circuit), matrix: JSON.stringify(b.matrix), values: JSON.stringify(b.values), triangles: b.triangles.length, hash: b.hash }; };
      const inSandbox = await one();
      process.env.CAD_TRUST = '1';
      const here = await one();
      console.log(JSON.stringify({ inSandbox, here }));
    `,
        ],
        {
          cwd: ws,
          encoding: 'utf8',
          maxBuffer: 1 << 28,
          env: {
            ...process.env,
            CAD_WORKSPACE: ws,
            CAD_TRUSTED: path.join(ws, '.trusted.json'),
            CAD_TRUST: '',
            CAD_NO_CACHE: '1',
          },
        },
      );
      const { inSandbox, here } = JSON.parse(out);
      assert.equal(inSandbox.sandboxed, true, 'the first build ran in the sandbox');
      assert.equal(here.sandboxed, false, "the second in the tool's process");
      assert.ok(JSON.parse(inSandbox.circuit).length > 100, 'a whole board');
      assert.equal(inSandbox.circuit, here.circuit, 'the same Circuit JSON');
      assert.equal(inSandbox.matrix, here.matrix, 'the same matrix');
      assert.equal(inSandbox.values, here.values, 'the same values told the parts around it');
      assert.equal(inSandbox.triangles, here.triangles, 'the same solid');
      // (not known by the same hash: a sandboxed build is known by every file of its project too, since the tool can't
      // take the design's word for which of them it imported, issue #745)
      assert.notEqual(inSandbox.hash, here.hash);
      assert.ok(!fs.existsSync(path.join(ws, '.trusted.json')), 'nothing was trusted');
    } finally {
      done();
    }
  },
);

// A workspace in memory: its designs run in the sandbox through memoryHost's runDesign, from a copy in a temporary
// folder that is removed after; only trusted: true runs one in the tool's own process
const memoryBuild = (root, tmp, js, options) =>
  JSON.parse(
    runNode(
      'the design of a workspace in memory built',
      [
        '--input-type=module',
        '-e',
        `
  const { useHost, memoryHost } = await import(${JSON.stringify(LIB('host.mjs'))});
  useHost(memoryHost({
    'cad.config.json': '{}',
    'projects/demo/project.json': JSON.stringify({ name: 'demo', objects: ['box'] }),
    'projects/demo/objects/box.json': JSON.stringify({ name: 'box', version: '0.1.0', variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } }),
    'projects/demo/objects/box.js': ${JSON.stringify(js)},
    'projects/demo/objects/size.mjs': 'export const twice = (x) => x * 2\\n',
  }, { root: ${JSON.stringify(root)} }));
  const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
  let code = null, message = '', parts = 0, size = null;
  try { const b = await build(locate('demo/box'), {}, ${JSON.stringify(options)}); parts = b.parts.length; size = b.triangles.length; } catch (e) { code = e.code || 'other'; message = e.message; }
  console.log(JSON.stringify({ code, message, parts, size }));
`,
      ],
      {
        cwd: os.tmpdir(),
        encoding: 'utf8',
        env: {
          ...process.env,
          CAD_WORKSPACE: root,
          CAD_TRUST: '',
          CAD_NO_CACHE: '1',
          TMPDIR: tmp,
          TMP: tmp,
          TEMP: tmp,
        },
      },
    ),
  );

test("a workspace in memory runs its designs in the sandbox through the host's runDesign, and leaves no copy behind", () => {
  const root = path.resolve('/rulecad-memory-sandbox-test'),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memsandbox-')),
    tmp = path.join(dir, 'tmp'),
    mark = path.join(dir, 'ran.txt');
  fs.mkdirSync(tmp);
  try {
    const shape =
      "import jscad from '@jscad/modeling'\nimport { twice } from './size.mjs'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, twice(v.w), v.w] }) }\n";
    const built = memoryBuild(root, tmp, shape, {});
    assert.equal(built.code, null, built.message);
    assert.equal(
      built.parts,
      1,
      'a design that only makes shapes builds without trusted: true, its own module imported beside it',
    );
    const refused = memoryBuild(
      root,
      tmp,
      `import fs from 'node:fs'\nfs.writeFileSync(${JSON.stringify(mark)}, 'ran')\n${shape}`,
      {},
    );
    assert.equal(refused.code, 'design.sandbox', refused.message);
    assert.match(refused.message, /designs can't import "node:fs"/);
    assert.ok(!fs.existsSync(mark), 'it ran in the sandbox, which refused it');
    assert.deepEqual(fs.readdirSync(tmp), [], 'the copy of the project made for the sandbox was removed');
    const plain =
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w] }) }\n"; // (in the tool's process a design in memory imports packages only)
    const ran = memoryBuild(
      root,
      tmp,
      `import fs from 'node:fs'\nfs.writeFileSync(${JSON.stringify(mark)}, 'ran')\n${plain}`,
      { trusted: true },
    );
    assert.equal(ran.code, null, ran.message);
    assert.ok(fs.existsSync(mark), "trusted: true runs it in the tool's own process");
  } finally {
    remove(dir);
  }
});

// A board design's reply is as untrusted as any design's: it shares the runner's process and can print a reply of its
// own. Its circuit is checked before it is used, its routes are written only under the route cache's own names, and a
// part's 3D model named in it is read only from a plain path inside the workspace.
test("checkReply takes a board's reply as the runner makes it, and refuses a forged one", async () => {
  const { checkReply } = await import(LIB('sandbox.mjs'));
  const hex = 'b'.repeat(64),
    circuit = [
      { type: 'pcb_board', width: 30 },
      { type: 'pcb_hole', x: 0, y: 0, hole_diameter: 2.4 },
    ];
  assert.equal(checkReply({ parts: [], read: ['w'], board: { circuit } }), null);
  assert.equal(
    checkReply({
      parts: [],
      read: [],
      board: { circuit, matrix: { rows: [] }, source: { circuit } },
      mounted: true,
      routes: { [hex]: '[]' },
    }),
    null,
  );
  for (const bad of [
    { parts: [], read: [], board: [] },
    { parts: [], read: [], board: { circuit: [] } },
    { parts: [], read: [], board: { circuit: [{ type: 3 }] } },
    { parts: [], read: [], board: { circuit, extra: 1 } },
    { parts: [], read: [], board: { circuit, matrix: 'm' } },
    { parts: [], read: [], board: { circuit, source: [] } },
    {
      parts: [],
      read: [],
      board: JSON.parse(`{ "circuit": [{ "type": "pcb_board", "__proto__": { "polluted": true } }] }`),
    },
    { parts: [], read: [], board: { circuit }, mounted: 'yes' },
    { parts: [], read: [], board: { circuit }, routes: { '../../trusted': '{}' } },
    { parts: [], read: [], board: { circuit }, routes: { [hex]: {} } },
    { parts: [], read: [], routes: { [hex]: '[]' } },
    { parts: [{ name: 'board', solid: [], polygons: [], triangles: [] }], read: [], board: { circuit } },
  ]) {
    assert.equal(typeof checkReply(bad), 'string', JSON.stringify(bad));
  }
});

test('a forged board reply: routes named to climb out of the cache are refused, and a 3D model outside the workspace is not read', () => {
  const w = boardWorkspace();
  try {
    const build = (env = {}) =>
      JSON.parse(
        runNode(
          'the board built from its reply',
          [
            '--input-type=module',
            '-e',
            `
      const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
      let b; try { b = await build(locate('p/b')); } catch (e) { console.log(JSON.stringify({ error: e.message, code: e.code })); process.exit(0); }
      console.log(JSON.stringify({ circuit: b.circuit, triangles: b.triangles.length }));
    `,
          ],
          {
            cwd: w.ws,
            encoding: 'utf8',
            maxBuffer: 1 << 28,
            env: {
              ...process.env,
              CAD_WORKSPACE: w.ws,
              CAD_TRUSTED: path.join(w.ws, '.trusted.json'),
              CAD_TRUST: '',
              CAD_NO_CACHE: '1',
              ...env,
            },
          },
        ),
      );
    w.board('b', BARE);
    const real = build();
    assert.ok(real.circuit, JSON.stringify(real));
    const forger = (reply) =>
      `export const main = async (v) => {\n  process.stdout.write(${JSON.stringify(JSON.stringify(reply))}, () => process.exit(0))\n  await new Promise(() => {})\n}\n`;
    // routes under names that climb out of .cache/routes: refused whole, nothing written
    const trust = path.join(w.ws, 'trusted');
    w.board(
      'b',
      forger({
        parts: [],
        read: [],
        board: { circuit: real.circuit },
        routes: { [path.relative(path.join(w.ws, '.cache/routes'), trust).split(path.sep).join('/')]: '{}' },
      }),
    );
    assert.match(
      build().error,
      /the design's reply was not one rulecad makes \(a route's key is not one the route cache makes\)/,
    );
    assert.ok(!fs.existsSync(`${trust}.json`), 'nothing was written');
    // a part's model: one in the workspace's models/ is drawn; the same mesh named by a path out of the workspace is not read
    const mesh = JSON.stringify({
      triangles: [
        [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
        [
          [0, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
      ],
    });
    fs.mkdirSync(path.join(w.ws, 'models'), { recursive: true });
    fs.writeFileSync(path.join(w.ws, 'models/part.json'), mesh);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-'));
    try {
      fs.writeFileSync(path.join(outside, 'secret.json'), mesh);
      const withModel = (f) => [
        ...real.circuit,
        {
          type: 'cad_component',
          cad_component_id: 'cad_x',
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          layer: 'top',
          rulecad_model: { mesh: f, x: 0, y: 0, rotation: 0, layer: 'top' },
        },
      ];
      w.board('b', forger({ parts: [], read: [], board: { circuit: withModel('models/part.json') } }));
      const inside = build();
      assert.ok(
        inside.triangles > real.triangles,
        `the workspace's own model is drawn (${inside.triangles} triangles, ${real.triangles} bare)`,
      );
      for (const f of [
        path.relative(w.ws, path.join(outside, 'secret.json')).split(path.sep).join('/'),
        path.join(outside, 'secret.json'),
      ]) {
        w.board('b', forger({ parts: [], read: [], board: { circuit: withModel(f) } }));
        assert.equal(build().triangles, real.triangles, `${f}: not read`);
      }
    } finally {
      remove(outside);
    }
  } finally {
    w.done();
  }
});

// Ways round the above (the attack on #341). The sandbox reads the board engine's packages, found by walking its
// dependencies: that walk starts at the engine the runner loads, the tool's own, so a workspace's node_modules (the
// workspace's to write) can't name "dependencies" that lead the sandbox's reads out of it. And a part's model read by
// the tool is one really inside the workspace, not a link in models/ to a file elsewhere.
test("a workspace's own @rulecad/pcb package.json does not widen what a board design may read", () => {
  const w = boardWorkspace(),
    away = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-away-')));
  try {
    fs.writeFileSync(path.join(away, 'package.json'), JSON.stringify({ name: 'away', version: '1.0.0' }));
    fs.writeFileSync(path.join(away, 'secret.env'), 'SECRET=hunter2\n');
    fs.rmSync(path.join(w.ws, 'node_modules'));
    const fake = path.join(w.ws, 'node_modules/@rulecad/pcb');
    fs.mkdirSync(fake, { recursive: true });
    fs.writeFileSync(path.join(fake, 'index.js'), 'export {}\n');
    fs.symlinkSync(away, path.join(w.ws, 'node_modules/away'), 'junction');
    const steal = `export function main (v) { process.loadEnvFile(${JSON.stringify(path.join(away, 'secret.env'))}); throw new Error('read ' + process.env.SECRET) }\n`;
    for (const dependencies of [{ away: '*' }, { [path.join(away, 'secret.env')]: '*' }, { '../../../away': '*' }]) {
      fs.writeFileSync(
        path.join(fake, 'package.json'),
        JSON.stringify({ name: '@rulecad/pcb', version: '9.0.0', main: 'index.js', dependencies }),
      );
      w.board('b', steal);
      // (the runner takes process.loadEnvFile away as well: sandbox-loader.test.mjs. Where it is still there, the
      // permission model refuses the read)
      const out = w.cad.refused(/design's sandbox was refused|process\.loadEnvFile is not a function/, 'check', 'p/b');
      assert.doesNotMatch(String(out), /hunter2/, JSON.stringify(dependencies));
    }
  } finally {
    w.done();
    remove(away);
  }
});

test("a part's model that is a link in the workspace to a file elsewhere is not read by the tool", () => {
  const w = boardWorkspace(),
    away = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-away-'));
  try {
    w.board('b', BARE);
    const run = () =>
      JSON.parse(
        runNode(
          'the board built with its linked model',
          [
            '--input-type=module',
            '-e',
            `
      const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
      const b = await build(locate('p/b')); console.log(JSON.stringify({ circuit: b.circuit, triangles: b.triangles.length }));
    `,
          ],
          {
            cwd: w.ws,
            encoding: 'utf8',
            maxBuffer: 1 << 28,
            env: {
              ...process.env,
              CAD_WORKSPACE: w.ws,
              CAD_TRUSTED: path.join(w.ws, '.trusted.json'),
              CAD_TRUST: '',
              CAD_NO_CACHE: '1',
            },
          },
        ),
      );
    const real = run();
    fs.writeFileSync(
      path.join(away, 'secret.json'),
      JSON.stringify({
        triangles: [
          [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
          ],
          [
            [0, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ],
        ],
      }),
    );
    fs.mkdirSync(path.join(w.ws, 'models'), { recursive: true });
    fs.symlinkSync(path.join(away, 'secret.json'), path.join(w.ws, 'models/part.json'));
    const circuit = [
      ...real.circuit,
      {
        type: 'cad_component',
        cad_component_id: 'cad_x',
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        layer: 'top',
        rulecad_model: { mesh: 'models/part.json', x: 0, y: 0, rotation: 0, layer: 'top' },
      },
    ];
    w.board(
      'b',
      `export const main = async (v) => {\n  process.stdout.write(${JSON.stringify(JSON.stringify({ parts: [], read: [], board: { circuit } }))}, () => process.exit(0))\n  await new Promise(() => {})\n}\n`,
    );
    assert.equal(run().triangles, real.triangles, 'the linked model was not read');
  } finally {
    w.done();
    remove(away);
  }
});
