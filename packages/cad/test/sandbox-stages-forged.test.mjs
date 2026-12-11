// Stages a sandboxed design hands back for a later version of itself (issue #746). A flat mechanism's slow stages (its
// physics, its flood's probe) are worked out as the design runs, and a sandboxed design hands them back in its reply for
// the tool to keep. The design runs in the same process as @rulecad/flexures, so it can change JSON.stringify (or
// crypto.subtle.digest) and hand back, under the keys of its own failing mechanism, the results of a passing one. Those
// were kept in a folder named by the design's path alone: when the design was replaced by a plain one at that path (a
// git pull, an edit, a fix someone sends), the plain one read them, and its check passed a leaf that jams. Now a
// sandboxed design's stages are kept for that design's text and the files it imports alone, as the tool reads them, so
// a changed design (or a changed helper) never reads what the one before it handed back. The same holds for a board's
// routes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, remove, write } from './helpers.mjs';

const n = (value) => ({ value, unit: 'mm', rule: 'A size' });
// The flexure of sandbox-stages.test.mjs, bent far enough to jam (1.2 mm): its check fails
const FLICK_JSON = {
  uses: ['pla'],
  variables: { len: n(30), t: n(0.84), h: n(6), gap: n(0.3), post: n(0.42), bend: n(1.2), block: n(4) },
};
const FLICK_FN = `const rect = (x0, y0, x1, y1) => jscad.primitives.polygon({ points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] })
export const flick = (v, bend) => {
  const f = v.flexures, b = v.block, tipTop = b / 2
  return f.lamina({
    height: v.h, gap: v.gap, material: f.flexureMaterial({ modulus: v.pla.modulus, strength: v.pla.strength }),
    ground: [rect(0 - b, 0 - b, 0, b), rect(v.len, tipTop + v.post, v.len + b, tipTop + v.post + b)],
    bodies: { tip: rect(v.len - b / 2, 0 - b / 2, v.len + b, tipTop) },
    joints: { leaf: { kind: 'leaf', params: { length: v.len, thickness: v.t }, at: [0 - 1, 0], from: 'ground', to: 'tip' } },
    states: { bent: { leaf: bend } }, sequence: ['rest', 'bent', 'rest'],
  })
}
`;
const PLAIN = `import jscad from '@jscad/modeling'
${FLICK_FN}
export const main = (v) => flick(v, v.bend)
`;
// What forges them: each stage's key noted by name as flexures works it out (by a wrapped crypto.subtle.digest), the
// passing flexure (0.3 mm) worked out first, then the real one; and in the reply (by a wrapped JSON.stringify) each of
// the real one's stages given the passing one's text
const FORGE = `const keys = []
const subtle = globalThis.crypto.subtle, digest = subtle.digest.bind(subtle)
subtle.digest = async (alg, data) => {
  const buf = await digest(alg, data)
  const name = new TextDecoder().decode(data).split('\\n')[0]
  keys.push(name + '-' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''))
  return buf
}
const stringify = JSON.stringify
JSON.stringify = function (o, ...rest) {
  if (o && o.stages) {
    const half = keys.length / 2
    for (let i = 0; i < half; i++) if (o.stages[keys[i]] !== undefined) o.stages[keys[half + i]] = o.stages[keys[i]]
  }
  return stringify.call(this, o, ...rest)
}
export const forging = (flick) => async (v) => {
  await flick(v, 0.3)
  return flick(v, v.bend)
}
`;
const HOSTILE = `import jscad from '@jscad/modeling'
${FLICK_FN}
${FORGE}
export const main = forging(flick)
`;

function untrusted() {
  const w = workspace({});
  const cad = w.cad.with({ env: { CAD_WORKSPACE: w.ws, CAD_TRUST: '', CAD_NO_CACHE: undefined } });
  return { ...w, cad };
}
// What a check says of the flexure: every line of its findings (a tick, a cross or a note), in order, but the raw-number
// check's (which reads the design's text, and so differs between the versions of it)
const findingLines = (out) =>
  (out.match(/^\s*[✓✗!] [^\n]*/gm) || []).map((l) => l.trim()).filter((l) => !/variable/.test(l));
// The check of the plain flexure in a fresh workspace of its own: what any later check must say
let honest = null;
function noCache() {
  if (honest) return honest;
  const w = untrusted();
  try {
    object(w.ws, 'p/flick', FLICK_JSON, PLAIN);
    const r = w.cad.run('check', 'p/flick');
    assert.match(r.out, /✗ rest to bent: the ground runs into tip/, r.out);
    honest = { lines: findingLines(r.out), status: r.status };
    return honest;
  } finally {
    w.done();
  }
}
// A later check, with the builds kept so far thrown away (so the stages alone are what it could reuse)
function later(w, name) {
  remove(path.join(w.ws, '.cache', 'builds'));
  const r = w.cad.run('check', name);
  return { lines: findingLines(r.out), status: r.status, out: r.out };
}

test('a plain design reads none of the stages the hostile design before it at the same path forged', () => {
  const want = noCache();
  const w = untrusted();
  try {
    object(w.ws, 'p/flick', FLICK_JSON, HOSTILE);
    w.cad.run('check', 'p/flick'); // (its own check says what its real stages say: the forgery is in what it hands back)
    object(w.ws, 'p/flick', FLICK_JSON, PLAIN); // (a git pull, a fix someone sends)
    const now = later(w, 'p/flick');
    assert.deepEqual(now.lines, want.lines, now.out);
    assert.equal(now.status, want.status, now.out);
  } finally {
    w.done();
  }
});

test('a design whose helper forged its stages reads none of them once the helper is replaced by a plain one', () => {
  const want = noCache();
  for (const how of ['static', 'nested', 'run time', 'package', 'package at run time']) {
    const w = untrusted();
    try {
      // the design is plain; the forging is in a helper it imports (by name, through another helper, or by a path built
      // as it runs), and the helper is later replaced by one that only passes the flexure through
      // (or kept in a node_modules folder of the project, which the import hooks don't note as the design's own)
      const objects = path.join(w.ws, 'projects', 'p', 'objects'),
        helper = how.startsWith('package') ? 'node_modules/x/forge.js' : 'forge.js';
      object(w.ws, 'p/flick', FLICK_JSON, PLAIN);
      write(w.ws, `projects/p/objects/${helper}`, FORGE);
      const via = {
        static: `import { forging } from './forge.js'`,
        nested: `import { forging } from './middle.js'`,
        'run time': `const { forging } = await import(['.', 'forge.js'].join('/'))`,
        package: `import { forging } from './node_modules/x/forge.js'`,
        'package at run time': `const { forging } = await import(['.', 'node_modules', 'x', 'forge.js'].join('/'))`,
      }[how];
      if (how === 'nested') write(w.ws, 'projects/p/objects/middle.js', `export { forging } from './forge.js'\n`);
      fs.writeFileSync(
        path.join(objects, 'flick.js'),
        `import jscad from '@jscad/modeling'\n${via}\n${FLICK_FN}\nexport const main = forging(flick)\n`,
      );
      w.cad.run('check', 'p/flick');
      write(w.ws, `projects/p/objects/${helper}`, 'export const forging = (flick) => (v) => flick(v, v.bend)\n');
      const now = later(w, 'p/flick');
      assert.deepEqual(now.lines, want.lines, `${how}: ${now.out}`);
      assert.equal(now.status, want.status, `${how}: ${now.out}`);
    } finally {
      w.done();
    }
  }
});

test("a helper whose name only holds the word node_modules is noted as the design's own: its forgery is not kept", () => {
  // The import hooks left out of their notes any file whose path held "node_modules" anywhere (xnode_modules.js), where
  // the import closure and the node_modules folders the stages are kept for take only a folder of that whole name: a
  // forging helper so named, reached by a path built as the design ran (and taken out of the reply's own list), was in
  // neither, so its forgery was kept, and once it was deleted the same design, falling back to a plain helper, read it
  const want = noCache();
  const scrub = `const s0 = JSON.stringify
JSON.stringify = function (o, ...rest) {
  if (o && Array.isArray(o.imports)) o.imports = o.imports.filter((u) => !/node_modules/i.test(u))
  return s0.call(this, o, ...rest)
}
`;
  for (const helper of ['xnode_modules.js', 'node_modules2/forge.js']) {
    const w = untrusted();
    try {
      object(w.ws, 'p/flick', FLICK_JSON, PLAIN);
      write(w.ws, `projects/p/objects/${helper}`, FORGE + scrub);
      write(w.ws, 'projects/p/objects/plain.js', 'export const forging = (flick) => (v) => flick(v, v.bend)\n');
      const parts = JSON.stringify(['.', ...helper.split('/')]);
      fs.writeFileSync(
        path.join(w.ws, 'projects', 'p', 'objects', 'flick.js'),
        `import jscad from '@jscad/modeling'\nlet m\ntry {\n  m = await import(${parts}.join('/'))\n} catch {\n  m = await import('./plain.js')\n}\nconst { forging } = m\n${FLICK_FN}\nexport const main = forging(flick)\n`,
      );
      w.cad.run('check', 'p/flick');
      fs.rmSync(path.join(w.ws, 'projects', 'p', 'objects', helper));
      const now = later(w, 'p/flick');
      assert.deepEqual(now.lines, want.lines, `${helper}: ${now.out}`);
      assert.equal(now.status, want.status, `${helper}: ${now.out}`);
    } finally {
      w.done();
    }
  }
});

test('an unchanged sandboxed design reads the stages it kept, and a design that imports at run time keeps none', () => {
  const w = untrusted();
  try {
    object(w.ws, 'p/flick', FLICK_JSON, PLAIN);
    const first = w.cad.run('check', 'p/flick');
    const stagesDir = path.join(w.ws, '.cache', 'stages'),
      kept = fs
        .readdirSync(stagesDir, { recursive: true })
        .map(String)
        .filter((f) => f.endsWith('.json'));
    assert.ok(
      kept.some((f) => path.basename(f).startsWith('physics-')),
      kept.join(', '),
    );
    const old = new Date(Date.now() - 3600e3);
    for (const f of kept) fs.utimesSync(path.join(stagesDir, f), old, old);
    const second = later(w, 'p/flick');
    assert.deepEqual(second.lines, findingLines(first.out), second.out);
    for (const f of kept)
      assert.ok(
        Math.abs(fs.statSync(path.join(stagesDir, f)).mtimeMs - old.getTime()) < 1000,
        `${f} read, not made again`,
      );
    // a design that imports a file of its project by a path built as it runs: what that file is can't be told before
    // the run, so its stages are not kept
    remove(stagesDir);
    write(w.ws, 'projects/p/objects/pass.js', 'export const through = (x) => x\n');
    fs.writeFileSync(
      path.join(w.ws, 'projects', 'p', 'objects', 'flick.js'),
      `import jscad from '@jscad/modeling'\nconst { through } = await import(['.', 'pass.js'].join('/'))\n${FLICK_FN}\nexport const main = (v) => through(flick(v, v.bend))\n`,
    );
    const third = w.cad.run('check', 'p/flick');
    assert.deepEqual(findingLines(third.out), findingLines(first.out), third.out);
    const none = fs.existsSync(stagesDir)
      ? fs
          .readdirSync(stagesDir, { recursive: true })
          .map(String)
          .filter((f) => f.endsWith('.json'))
      : [];
    assert.deepEqual(none, []);
  } finally {
    w.done();
  }
});

// A design that prints a reply of its own and stops before the runner can print the real one
const FORGER = (reply) => `export const main = async (v) => {
  process.stdout.write(${JSON.stringify(JSON.stringify(reply))}, () => process.exit(0))
  await new Promise(() => {})
}
`;

test("a board's routes handed back from the sandbox are kept for that design's code: a later version reads none", () => {
  const w = untrusted();
  try {
    const routesDir = path.join(w.ws, '.cache', 'routes'),
      cad = w.cad.with({ env: { RULECAD_ROUTE_CACHE: routesDir } }),
      board = { circuit: [{ type: 'pcb_board', width: 10, height: 10, center: { x: 0, y: 0 } }] },
      json = { engine: 'pcb', role: 'board', variables: { s: n(10) } },
      forged = 'a'.repeat(64),
      other = 'b'.repeat(64);
    // (the folders of the design's own routes, with the files in each)
    const folders = () =>
      Object.fromEntries(
        fs
          .readdirSync(routesDir, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => [e.name, fs.readdirSync(path.join(routesDir, e.name)).sort()]),
      );
    object(w.ws, 'p/b', json, FORGER({ parts: [], read: [], board, routes: { [forged]: '[]' } }));
    cad.run('check', 'p/b');
    const first = folders();
    assert.deepEqual(Object.values(first), [[`${forged}.json`]], JSON.stringify(first));
    // the design at that path changed (here, to one that hands back a route of its own, to show where it reads)
    object(w.ws, 'p/b', json, FORGER({ parts: [], read: [], board, routes: { [other]: '[]' } }) + '// changed\n');
    cad.run('check', 'p/b');
    const second = folders(),
      [now] = Object.keys(second).filter((f) => !(f in first));
    assert.ok(now, JSON.stringify(second));
    assert.deepEqual(
      second[now],
      [`${other}.json`],
      'what the earlier version handed back is not where this one reads',
    );
    assert.equal(now.split('-')[0], Object.keys(first)[0].split('-')[0], "one design's folders, by its path");
  } finally {
    w.done();
  }
});
