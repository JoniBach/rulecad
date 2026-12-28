// What the reference's Sandbox section (docs/running-designs.md) promises, held to the code: the list of packages a design may import is the
// hook's own (ALLOWED in lib/sandbox-hooks.mjs) wherever the documents give it, cad says once a run that the network
// is open where Node's permission model doesn't cover it (before Node 25), and what a design can reach on this Node
// is what the sandbox table (docs/running-designs.md) says for it (sandbox-loader.test.mjs tries every other way round). The shared helpers
// are in ./helpers.mjs.
// The list itself is held to the kit's code (issue #511): every name on it is walked through all it imports
// (./import-walk.mjs), and nothing there may reach Node's own modules, the network, an import worked out as it runs or
// a package from outside the kit; and a module of the kit that passes the walk is on the list or left out for a
// reason written beside it (lib/sandbox-allowed.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, remove, CAD } from './helpers.mjs';
import { ALLOWED } from '../lib/sandbox-hooks.mjs';
import { MAY_IMPORT, KIT_ALLOWED, LEFT_OUT, namesOf, leftOut } from '../lib/sandbox-allowed.mjs';
import { networkWarning } from '../lib/sandbox.mjs';
import { kitPackages, exported, walk, scan } from './import-walk.mjs';

const REPO = fileURLToPath(new URL('../../', CAD));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const MAJOR = Number(process.versions.node.split('.')[0]);

// The packages a document lists between its <!-- ALLOWED --> and <!-- /ALLOWED --> marks, in the order given
const listed = (text, file) => {
  const m = /<!-- ALLOWED -->([\s\S]*?)<!-- \/ALLOWED -->/.exec(text);
  assert.ok(
    m,
    `${file} marks its list of the packages a design may import with <!-- ALLOWED --> and <!-- /ALLOWED -->`,
  );
  return [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
};

test('sandbox docs: every document that lists what a design may import lists what the hook allows', () => {
  for (const file of [
    'packages/cad/docs/running-designs.md',
    'packages/cad/README.md',
    'packages/cad/AGENTS.md',
    'packages/create-rulecad/template/AGENTS.md',
  ])
    assert.deepEqual(
      listed(read(file), file),
      ALLOWED,
      `${file}'s list is ALLOWED in packages/cad/lib/sandbox-hooks.mjs`,
    );
  // The code's own comments point at ALLOWED rather than copy it (a copy is what drifted: frames was left out)
  for (const file of ['packages/cad/lib/sandbox.mjs', 'packages/cad/lib/sandbox-hooks.mjs']) {
    const header = /^(\/\/.*\r?\n)+/.exec(read(file))[0];
    assert.ok(!header.includes('@rulecad/motors'), `${file}'s header doesn't copy the list`);
    assert.match(header, /ALLOWED/, `${file}'s header points at ALLOWED`);
  }
});

// ---- the list, held to the kit's code (issue #511) ----
const KIT = kitPackages();

test("sandbox docs: a document that gives the rule behind the list names each package left out though it uses none of Node's modules", () => {
  // The rule alone ("the packages of the kit that use none of Node's modules") promises more than the list allows: a
  // few packages use none and are left out for another reason, so whoever reads the rule is told which.
  const clean = Object.keys(KIT).filter((name) => {
    if (ALLOWED.includes(name)) return false;
    const offered = exported(KIT[name]);
    if (!offered) return false; // (a page and a command: nothing to import)
    // (every module it publishes where a pattern gives them all: test.mjs is kept out of the package)
    const files = offered.some((e) => e.pattern)
      ? fs
          .readdirSync(KIT[name].dir)
          .filter((f) => f.endsWith('.mjs') && f !== 'test.mjs')
          .map((f) => path.join(KIT[name].dir, f))
      : offered.map((e) => e.file);
    return files.every((f) => {
      const w = walk(f, { kit: KIT });
      return !w.node.length && !w.lost.length && !w.computed.length;
    });
  });
  assert.deepEqual(clean.sort(), ['@rulecad/model-link', '@rulecad/rules', '@rulecad/smooth']);
  for (const [file, from] of [
    ['packages/cad/README.md', 'The list is JSCAD'],
    ['packages/cad/docs/running-designs.md', 'The rule behind the list'],
  ]) {
    const text = read(file),
      at = text.indexOf(from);
    assert.ok(at >= 0, `${file} gives the rule after "${from}"`);
    const paragraph = text.slice(at).split(/\r?\n\r?\n/)[0];
    for (const name of clean)
      assert.ok(paragraph.includes(`\`${name}\``), `${file}, where it gives the rule, names ${name} as left out`);
  }
});

// What a walk found that a design may not be handed, as lines for a failure: nothing, for a module that passes.
// `known` is what is already written down as let through (KNOWN below), by the file it is in.
const faults = (w, known = { outside: {}, later: {}, reaches: {} }) => [
  ...w.node,
  ...w.computed.map((c) => `an import worked out as it runs, ${c}`),
  ...w.lost,
  ...Object.entries(w.later).flatMap(([f, names]) =>
    names.filter((n) => !known.later[f]?.names.test(n)).map((n) => `${f} imports ${n} as it runs, with import()`),
  ),
  ...Object.entries(w.outside).flatMap(([name, files]) =>
    ALLOWED.includes(name)
      ? []
      : files
          .filter((f) => !known.outside[name]?.files.includes(f))
          .map((f) => `${f} imports ${name}, a package from outside the kit`),
  ),
  ...Object.entries(w.reaches).flatMap(([f, names]) =>
    names.filter((n) => !known.reaches[f]?.names.includes(n)).map((n) => `${f} reaches for ${n}`),
  ),
];
// What the packages a design could already import reach for, each let through for the reason beside it. Nothing new
// goes here without the same care: a package that needs one of these is left out of the list instead.
const SETS = {
  names: /^@rulecad\/rules\/[\w-]+\.mjs$/,
  why: "loads one of the kit's rule sets when a design or a page asks for it (issue #509): each is named in full, in a file made by scripts/rule-index.mjs, and the walk follows every one. In the sandbox all of them are loaded before the design runs (lib/kit-sets.mjs)",
};
const PLANE = {
  names: /^manifold-3d$/,
  why: 'loads Manifold when it is first asked for: the runner asks before the design runs (KNOWN.outside, issue #779)',
};
const KNOWN = {
  outside: {
    'manifold-3d': {
      files: ['packages/flexures/plane.mjs', 'packages/shapes/ops.mjs'],
      why: "Manifold, the second geometry engine, which reads its WASM file with Node's fs: the runner loads it before the design runs and it is never read again (sandbox-run.mjs, issue #779), and a design can't import it by name",
    },
  },
  later: {
    'packages/flexures/plane.mjs': PLANE,
    'packages/fixings/rule-index.mjs': SETS,
    'packages/frames/rule-index.mjs': SETS,
    'packages/motors/rule-index.mjs': SETS,
    'packages/shapes/ops.mjs': PLANE,
  },
  reaches: {
    'packages/flexures/cache.mjs': {
      names: ['process'],
      why: 'asks globalThis.process?.env whether to time its stages (LAMINA_TIMES): the sandbox starts with none of the environment, and the runner shuts what process could reach before the design runs',
    },
    'packages/flexures/physics.mjs': {
      names: ['process'],
      why: "asks globalThis.process?.env whether to print the solver's steps (PHYS_DEBUG): as cache.mjs",
    },
  },
};

test('sandbox list: the walk reads each way a module imports or reaches for Node, and nothing in a comment or a string', () => {
  const found = scan(`
    import a from 'one';
    import { b,
      c } from './two.mjs';
    export * from './three.mjs';
    export { d } from "four";
    import './five.mjs';
    const e = await import('six');
    const f = await import(\`seven\`);
    const g = await import(name);
    const h = await import('./' + name);
    // import x from 'a-comment'; fetch(url); process.exit()
    const text = "import('a-string') and require('fs') and process.env";
    /** @type {import('./a-type.mjs').T} */
    let t;
    process.getBuiltinModule('fs');
    globalThis.fetch(url);
    /** @type {any} */ (globalThis).Worker;
    self['WebSocket'];
    require('fs');
    import.meta.resolve('x');
    const here = import.meta.url;
    const own = { fetch: 1, process() {} }, z = own.fetch + own.process + thing.Buffer;
    const made = new Function('return 1'), isOne = typeof made === 'function', other = thing.eval;
  `);
  assert.deepEqual(found.imports, ['one', './two.mjs', './three.mjs', 'four', './five.mjs', 'six', 'seven']);
  assert.deepEqual(found.later, ['six', 'seven'], 'the names it imports as it runs, with import()');
  assert.deepEqual(found.computed, ['import(name)', "import('./' + name)"]);
  assert.deepEqual(found.reaches, [
    'Function',
    'WebSocket',
    'Worker',
    'fetch',
    'import.meta.resolve',
    'process',
    'require',
  ]);
  assert.deepEqual(scan("eval('1'); globalThis.eval('2')").reaches, ['eval']);
  // the global object under another name, or asked by a name worked out as it runs, could be asked for anything
  for (const text of ['const g = globalThis; g.fetch(url)', 'globalThis[name]', '(globalThis)[name]', 'use(global)'])
    assert.deepEqual(scan(text).reaches, ['globalThis'], text);
  // so it is by the names a worker and a page give it, unless the name is one the file has given to something of its
  // own there (fea keeps the place of a node's own block in one called self)
  for (const text of [
    'const g = self; g.fetch(url)',
    'const { fetch: f } = window; f(url)',
    'self[name]',
    'const f = (self) => self.x; use(self)',
    'if (a) { const self = 1; } use(self)',
  ])
    assert.deepEqual(scan(text).reaches, ['globalThis'], text);
  for (const text of [
    'const { rows, self } = pat; use(rows, self[i], self)',
    'const f = (self) => use(self)',
    'function self() {} use(self)',
    "import { x as self } from './x.mjs'; use(self)",
    'try { go() } catch (self) { use(self) }',
    'for (const self of all) use(self)',
  ])
    assert.deepEqual(scan(text).reaches, [], text);
  // import.meta gives a module its own address (import.meta.url) and nothing else here: not taken apart, kept or
  // passed on, where what is asked of it can't be read
  for (const [text, reaches] of [
    ['const { resolve } = import.meta;', ['import.meta']],
    ['const m = import.meta; m.resolve(x)', ['import.meta']],
    ['use(import.meta)', ['import.meta']],
    ['import.meta[name]', ['import.meta']],
    ["import.meta['resolve'](x)", ['import.meta.resolve']],
    ['(import.meta).dirname', ['import.meta.dirname']],
    ["new URL('./data.bin', import.meta.url); import.meta['url']", []],
    ['function F() { use(new.target) }', []],
  ])
    assert.deepEqual(scan(text).reaches, reaches, text);
  assert.deepEqual(scan("globalThis.isNaN; globalThis['isNaN']; ({ global: 1 }).global").reaches, []);
  // an export that chooses its file by who asks has no one file to walk: only "types" and "default" name one
  const offered = exported({
    dir: '/kit/x',
    json: {
      name: 'x',
      exports: {
        '.': { types: './x.d.mts', default: './x.mjs' },
        './plain': './plain.mjs',
        './node': { node: './node.mjs', default: './web.mjs' },
        './import': { import: './esm.mjs', require: './cjs.cjs' },
        './nested': { types: './n.d.mts', default: { node: './n.mjs' } },
        './*': './*',
      },
    },
  });
  assert.deepEqual(
    offered.map((e) => [e.name, e.file && path.relative('/kit/x', e.file), e.chosen, e.pattern]),
    [
      ['x', 'x.mjs', false, false],
      ['x/plain', 'plain.mjs', false, false],
      ['x/node', null, true, false],
      ['x/import', null, true, false],
      ['x/nested', null, true, false],
      ['x/*', null, false, true],
    ],
  );
});

test('sandbox list: the walk refuses a module that reaches Node through another package, or through an export chosen by who asks', (t) => {
  // A kit of three packages made for this test: `a` imports `b`, whose helper imports node:fs two packages down; and
  // `c`, whose export names one file for Node and another for the rest, so the file the walk read might not be the
  // file a design is handed.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-walk-'));
  t.after(() => remove(dir));
  const pkg = (name, json, files) => {
    write(dir, `node_modules/${name}/package.json`, { name, type: 'module', ...json });
    for (const [f, text] of Object.entries(files)) write(dir, `node_modules/${name}/${f}`, text);
    return { dir: fs.realpathSync(path.join(dir, 'node_modules', name)), json: { name, ...json } };
  };
  const kit = {
    a: pkg(
      'a',
      { exports: { '.': './a.mjs', './clean': './clean.mjs', './uses-c': './uses-c.mjs' } },
      {
        'a.mjs': "import { b } from 'b';\nexport const a = b;\n",
        'clean.mjs': "import data from './data.json' with { type: 'json' };\nexport const clean = data;\n",
        'data.json': '{}',
        'late.mjs': "export const late = () => import('./clean-too.mjs');\n",
        'clean-too.mjs': 'export const x = 1;\n',
        'uses-c.mjs': "export * from 'c';\n",
      },
    ),
    b: pkg(
      'b',
      { exports: { '.': './b.mjs' } },
      {
        'b.mjs': "export { b } from './deep.mjs';\n",
        'deep.mjs': "const fs = await import('node:fs');\nexport const b = fs;\nimport('left-pad');\n",
      },
    ),
    c: pkg(
      'c',
      { exports: { '.': { node: './node.mjs', default: './web.mjs' } } },
      { 'node.mjs': "import 'node:net';\n", 'web.mjs': 'export const c = 1;\n' },
    ),
  };
  const at = (name, file) => path.join(kit[name].dir, file);
  const a = walk(at('a', 'a.mjs'), { kit });
  assert.equal(a.files.length, 3, 'a.mjs, b.mjs and deep.mjs');
  assert.equal(a.node.length, 1);
  assert.match(a.node[0], /deep\.mjs imports node:fs$/);
  assert.deepEqual(Object.keys(a.outside), ['left-pad']);
  assert.notDeepEqual(faults(a), [], 'a module that reaches node:fs through another package does not pass');
  const late = walk(at('a', 'late.mjs'), { kit });
  assert.equal(late.files.length, 2, 'an import() of a name written out is followed');
  assert.equal(faults(late).length, 1, 'and does not pass unless it is written down');
  assert.match(faults(late)[0], /late\.mjs imports \.\/clean-too\.mjs as it runs, with import\(\)$/);
  const clean = walk(at('a', 'clean.mjs'), { kit });
  assert.deepEqual(faults(clean), [], 'a module that imports only data passes');
  assert.equal(clean.files.length, 2);
  const c = walk(at('a', 'uses-c.mjs'), { kit });
  assert.equal(c.lost.length, 1, 'an export chosen by who asks is not followed, so not passed');
  assert.match(c.lost[0], /uses-c\.mjs imports c, which its package exports by who asks/);
});

test('sandbox list: nothing a design may import by name reaches Node, the network, a worked-out import or a package from outside the kit', () => {
  // (JSCAD is the one package from outside the kit, as it was: packages from outside stay refused)
  assert.deepEqual(
    ALLOWED.filter((name) => !(name in KIT)),
    ['@jscad/modeling'],
    'the only package from outside the kit a design may import is JSCAD',
  );
  assert.deepEqual(
    ALLOWED.filter((name) => !MAY_IMPORT[name]),
    ['@jscad/modeling'],
    "every package of the kit is on the list by the names it may be imported by, never whole ('null')",
  );
  // (the copy a design is handed is the tool's own, so cad depends on each: an installed cad finds it)
  const needs = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).dependencies;
  assert.deepEqual(
    ALLOWED.filter((name) => !needs[name]),
    [],
    '@rulecad/cad depends on every package a design may import',
  );
  const seen = { outside: {}, later: new Set(), reaches: {} };
  let files = 0;
  for (const name of KIT_ALLOWED) {
    const offered = exported(KIT[name]);
    assert.ok(offered, `${name} lists its exports`);
    for (const spec of namesOf(name)) {
      const entry = offered.find((e) => e.name === spec);
      assert.ok(entry?.file, `${spec} is on the list, and ${name}'s package.json exports it as a module`);
      const w = walk(entry.file, { kit: KIT });
      assert.deepEqual(faults(w, KNOWN), [], `${spec} loads only what a design may be handed`);
      files = Math.max(files, w.files.length);
      for (const [pkg, from] of Object.entries(w.outside))
        for (const f of from) (seen.outside[pkg] ??= new Set()).add(f);
      for (const f of Object.keys(w.later)) seen.later.add(f);
      for (const [f, names] of Object.entries(w.reaches)) for (const n of names) (seen.reaches[f] ??= new Set()).add(n);
    }
  }
  assert.ok(files > 100, 'the walk follows a package into the packages it imports (frames loads hundreds of files)');
  // what is let through is still there, exactly: a reason for something gone is taken off KNOWN
  assert.deepEqual(
    Object.fromEntries(Object.entries(seen.outside).map(([k, v]) => [k, [...v].sort()])),
    {
      '@jscad/modeling': [...seen.outside['@jscad/modeling']].sort(),
      ...Object.fromEntries(Object.entries(KNOWN.outside).map(([k, v]) => [k, v.files])),
    },
    'the packages from outside the kit that the allowed ones import',
  );
  assert.deepEqual(
    [...seen.later].sort(),
    Object.keys(KNOWN.later).sort(),
    'the files that import as they run, with import()',
  );
  assert.deepEqual(
    Object.fromEntries(Object.entries(seen.reaches).map(([k, v]) => [k, [...v].sort()])),
    Object.fromEntries(Object.entries(KNOWN.reaches).map(([k, v]) => [k, v.names])),
    'the files of the allowed packages that reach for Node or the network with no import',
  );
  for (const k of [...Object.values(KNOWN.outside), ...Object.values(KNOWN.later), ...Object.values(KNOWN.reaches)])
    assert.ok(k.why.length > 40, 'each thing let through says why');
});

test('sandbox list: every module of the kit that passes the walk is on the list, or left out for a written reason', () => {
  const reasonFor = (spec, name) => LEFT_OUT[spec] ?? LEFT_OUT[name];
  const unexplained = [],
    needNode = {};
  // (the modules that pass the walk and are left out all the same, each for its package's written reason: a decision)
  const decided = [];
  for (const [name, pkg] of Object.entries(KIT)) {
    const offered = exported(pkg),
      names = namesOf(name) ?? [];
    if (!offered || offered.some((e) => e.pattern || e.chosen)) {
      // (no list of modules to walk: any file of it could be named, or one chosen by who asks, so it is left out
      // whole, in words)
      assert.ok(!ALLOWED.includes(name) && LEFT_OUT[name], `${name} has no fixed list of exports: left out, with why`);
      continue;
    }
    for (const e of offered) {
      if (names.includes(e.name)) continue;
      const found = faults(walk(e.file, { kit: KIT }));
      if (reasonFor(e.name, name)) {
        if (!found.length) decided.push(e.name);
      } else if (found.length) needNode[e.name] = found.filter((f) => / imports node:/.test(f)).length;
      else unexplained.push(e.name);
    }
  }
  assert.deepEqual(
    unexplained,
    [],
    'these load with none of Node, the network or a package from outside the kit: put each in MAY_IMPORT, or in LEFT_OUT with its reason (lib/sandbox-allowed.mjs)',
  );
  // Left out by a decision, not by the walk: each of these would pass it, and its package's reason (LEFT_OUT) is why
  // it is not on the list. One that joins or leaves this list is looked at again.
  assert.deepEqual(decided.sort(), [
    '@rulecad/cad/codes',
    '@rulecad/cad/errors',
    '@rulecad/model-link/codes',
    '@rulecad/model-link/matrix',
    '@rulecad/pcb/codes',
    '@rulecad/smooth',
  ]);
  // (left out by the walk alone, with no reason written: each imports Node's own modules. One that stops needing them
  // lands in the list above)
  assert.deepEqual(Object.keys(needNode), ['@rulecad/fea/threads']);
  assert.ok(needNode['@rulecad/fea/threads'] >= 1, "fea's ./threads imports node:worker_threads and its kin");
  // every reason is for something that is there and not allowed, and reads as one
  for (const [key, why] of Object.entries(LEFT_OUT)) {
    const name = Object.keys(KIT)
      .filter((k) => key === k || key.startsWith(`${k}/`))
      .sort((a, b) => b.length - a.length)[0];
    assert.ok(name, `${key}, left out, is one of the kit's packages or a module of one`);
    if (key === name) assert.ok(!ALLOWED.includes(name), `${name} is left out whole, so it is not on the list`);
    else {
      assert.ok(
        exported(KIT[name])?.some((e) => e.name === key),
        `${key}, left out, is a module ${name} exports`,
      );
      assert.ok(!namesOf(name)?.includes(key), `${key} is not both on the list and left out`);
    }
    assert.ok(why.length > 20 && !/[.:;,]$/.test(why), `${key}'s reason is a clause the refusal can end on`);
  }
  // the refusal's note gives a module's own reason before its package's, and none for a stranger
  assert.equal(
    leftOut('@rulecad/fea/worker'),
    ` (@rulecad/fea/worker is left out: ${LEFT_OUT['@rulecad/fea/worker']})`,
  );
  assert.equal(leftOut('@rulecad/pcb/codes'), ` (@rulecad/pcb is left out: ${LEFT_OUT['@rulecad/pcb']})`);
  assert.equal(leftOut('left-pad'), '');
  assert.equal(leftOut('@rulecad/fea/threads'), '');
});

test('sandbox docs: the network warning is said before Node 25, and not from Node 25 on', () => {
  for (const v of ['v22.13.0', 'v22.15.1', 'v24.21.0', '24.0.0'])
    assert.equal(
      networkWarning(v),
      `designs are kept off the network on Node ${Number(v.replace('v', '').split('.')[0])} by rulecad alone, not by Node itself: use Node 25 or above for designs you did not write`,
    );
  for (const v of ['v25.0.0', 'v25.2.1', 'v26.1.0']) assert.equal(networkWarning(v), null, v);
});

test('sandbox docs: a run that builds two designs in the sandbox says the network warning once (before Node 25)', () => {
  const { ws, cad, done } = workspace();
  try {
    const box = `import jscad from '@jscad/modeling'\nexport function main (v) { console.log('built', v.w); return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n`;
    object(ws, 'demo/one', { variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } }, box);
    object(ws, 'demo/two', { variables: { w: { value: 12, unit: 'mm', rule: 'Width' } } }, box);
    fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'));
    fs.writeFileSync(
      path.join(ws, 'projects/demo/assemblies/pair.json'),
      JSON.stringify({
        title: 'Two boxes side by side',
        kind: 'fit',
        items: [
          { id: 'a', object: 'one' },
          { id: 'b', object: 'two', at: [30, 0, 0] },
        ],
        fits: [],
      }),
    );
    const r = cad.run('check', 'demo/pair');
    assert.equal(r.status, 0, r.out);
    assert.match(r.stderr, /built 10/);
    assert.match(r.stderr, /built 12/, 'both designs ran in the sandbox');
    // (runCad keeps the note apart from stderr, in notes, so that other tests read the same on every Node)
    assert.deepEqual(
      r.notes,
      MAJOR < 25
        ? [
            `Note: designs are kept off the network on Node ${MAJOR} by rulecad alone, not by Node itself: use Node 25 or above for designs you did not write\n`,
          ]
        : [],
      r.stderr,
    );
    assert.doesNotMatch(r.stderr, /off the network/);
    // a trusted workspace's designs run in the tool's own process: nothing to say about the sandbox
    fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify({ sandbox: false }));
    cad('trust');
    fs.writeFileSync(path.join(ws, 'projects/demo/objects/one.js'), box.replace('v.w / 2', 'v.w / 2 + 0'));
    const t = cad.run('check', 'demo/pair');
    assert.equal(t.status, 0, t.out);
    assert.deepEqual(t.notes, []);
  } finally {
    done();
  }
});

// The sandbox table (docs/running-designs.md), row by row, on the Node this runs on: a .cjs file in the design's project, which would have
// Node's own modules by require() or module.constructor._load, isn't loaded at all; and the design tries the network
// through its own standard output's socket class, which the runner never hands it (and Node's permission model
// refuses from Node 25 on).
test('sandbox docs: what a design can reach on this Node is what the sandbox table (docs/running-designs.md) says', async () => {
  const server = net.createServer((s) => s.end()).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { ws, cad, done } = workspace();
  try {
    const dir = path.join(ws, 'projects/demo/objects'),
      pwned = path.join(ws, 'pwned'),
      port = server.address().port;
    const probe = (name, body, cjs) => {
      fs.mkdirSync(dir, { recursive: true });
      if (cjs) fs.writeFileSync(path.join(dir, `${name}.cjs`), cjs);
      object(
        ws,
        `demo/${name}`,
        { variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } },
        `import jscad from '@jscad/modeling'\n${body}\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n`,
      );
      const r = cad.run('check', `demo/${name}`);
      assert.equal(r.status, 1, r.out);
      return /PROBE ([^\n(]*)/.exec(r.out)?.[1]?.trim() ?? r.out;
    };
    const inside = path.join(fs.realpathSync(ws), 'notes.txt');
    fs.writeFileSync(inside, 'the workspace');
    for (const [name, cjs] of [
      ['files', `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(pwned)}, 'x'); module.exports = 'wrote'`],
      ['loaded', `module.exports = module.constructor._load('fs').readFileSync(${JSON.stringify(inside)}, 'utf8')`],
      ['netmod', `module.constructor._load('net').connect(${port}, '127.0.0.1'); module.exports = 'connected'`],
    ]) {
      const said = probe(name, `import said from './${name}.cjs'; throw new Error('PROBE ' + said)`, cjs);
      assert.match(
        said,
        /designs can't load .*\.cjs: it is a CommonJS file/,
        `the sandbox table (docs/running-designs.md): on every Node no CommonJS file of the project is loaded (${name})`,
      );
    }
    assert.ok(!fs.existsSync(pwned), 'no Node lets a design write a file');
    const sent = probe(
      'network',
      `const S = process.stdout.constructor; let said; try { const s = new S(); said = await new Promise((ok) => { s.on('error', (e) => ok(e.code)); s.connect(${port}, '127.0.0.1', () => ok('connected')) }) } catch (e) { said = e.name } throw new Error('PROBE ' + said)`,
    );
    assert.equal(sent, 'TypeError', "the design's standard output is a plain stream, with no socket class behind it");
  } finally {
    done();
    server.close();
  }
});
